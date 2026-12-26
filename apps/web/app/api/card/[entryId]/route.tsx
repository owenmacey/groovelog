import { readFile } from "node:fs/promises";
import { join } from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { getCardData } from "@/lib/card";
import type { CardData, CardTrack } from "@/lib/card";

/**
 * Share card for a published entry: a 1080×1350 PNG (4:5, the shape Instagram,
 * TikTok and phone camera rolls all handle well). Everything on it is real:
 * the member's overall rating, every track's rating, and our name.
 * Add ?download=1 to get it as a file.
 *
 * Drawn with satori (layout → SVG) and resvg (SVG → PNG) directly: next/og wraps the
 * same two, but its Node build can't find its own files on Windows.
 */
export const runtime = "nodejs";

const W = 1080;
const H = 1350;
const C = {
  bg: "#0D0C0A",
  surface: "#161512",
  line: "#25231F",
  text: "#F5EFE0",
  muted: "#9E9680",
  dim: "#7D7763",
  gold: "#D6A040",
};

const assets = join(process.cwd(), "assets", "fonts");
let fontCache: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 700 | 800; style: "normal" }[]> | null = null;
function loadFonts() {
  fontCache ??= Promise.all([
    readFile(join(assets, "BricolageGrotesque-ExtraBold.ttf")).then((data) => ({ name: "Bricolage", data, weight: 800 as const, style: "normal" as const })),
    readFile(join(assets, "BricolageGrotesque-Bold.ttf")).then((data) => ({ name: "Bricolage", data, weight: 700 as const, style: "normal" as const })),
    readFile(join(assets, "SchibstedGrotesk-Regular.ttf")).then((data) => ({ name: "Schibsted", data, weight: 400 as const, style: "normal" as const })),
    readFile(join(assets, "SchibstedGrotesk-SemiBold.ttf")).then((data) => ({ name: "Schibsted", data, weight: 600 as const, style: "normal" as const })),
    readFile(join(assets, "FragmentMono-Regular.ttf")).then((data) => ({ name: "Fragment", data, weight: 400 as const, style: "normal" as const })),
  ]);
  return fontCache;
}

let logoCache: Promise<string> | null = null;
function loadLogo() {
  logoCache ??= readFile(join(process.cwd(), "public", "logo.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`);
  return logoCache;
}

async function toDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

function siteHost(): string {
  try {
    return new URL(process.env["NEXT_PUBLIC_APP_URL"] ?? "https://groovelog.live").host;
  } catch {
    return "groovelog.live";
  }
}

const STAR = "12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26";

/** Five stars for a 1–10 rating; half stars are drawn by clipping a gold star over an empty one. */
function Stars({ value, size, gap = 4 }: { value: number; size: number; gap?: number }) {
  return (
    <div style={{ display: "flex", gap }}>
      {[1, 2, 3, 4, 5].map((pos) => {
        const fill = value >= pos * 2 ? 1 : value >= pos * 2 - 1 ? 0.5 : 0;
        return (
          <div key={pos} style={{ display: "flex", position: "relative", width: size, height: size }}>
            <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", top: 0, left: 0 }}>
              <polygon points={STAR} fill="none" stroke={C.dim} strokeWidth={1.5} strokeLinejoin="round" />
            </svg>
            {fill > 0 && (
              <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: size * fill, height: size, overflow: "hidden" }}>
                <svg width={size} height={size} viewBox="0 0 24 24">
                  <polygon points={STAR} fill={C.gold} />
                </svg>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Content box inside the 64px padding.
const INNER_W = W - 128;
const INNER_H = H - 128;

type Layout = "rows" | "columns" | "strip";

/** Up to 10 tracks: a row each with stars. 11–20: two columns with number scores. More: one bar per track. */
function layoutFor(count: number): Layout {
  if (count <= 10) return "rows";
  if (count <= 20) return "columns";
  return "strip";
}

const score = (rating: number) => (rating / 2).toFixed(1);

function Card({ data, logo }: { data: CardData; logo: string }) {
  const { album, user, overallRating } = data;
  const all = data.tracks;
  const rated = all.filter((t): t is CardTrack & { rating: number } => t.rating !== null);
  const trackAvg = rated.length ? rated.reduce((s, t) => s + t.rating, 0) / rated.length : null;
  const top = rated.length ? Math.max(...rated.map((t) => t.rating)) : null;
  // Gold marks their favourites, but only when it picks a few out: not when half the album ties.
  const topCount = top === null ? 0 : rated.filter((t) => t.rating === top).length;
  const isTop = (t: CardTrack) => top !== null && topCount <= 3 && t.rating === top;
  // The song they picked takes the gold title. With no pick, it goes to the top rated.
  const picked = all.some((t) => t.isFavourite);
  const isGold = (t: CardTrack) => (picked ? t.isFavourite : isTop(t));
  const multiDisc = all.some((t) => t.discNumber > 1);
  const label = (t: CardTrack) => (multiDisc ? `${t.discNumber}.${String(t.trackNumber).padStart(2, "0")}` : String(t.trackNumber).padStart(2, "0"));

  const layout = layoutFor(all.length);
  const rowH = layout === "rows" ? (all.length <= 6 ? 58 : 48) : 46;
  const perColumn = layout === "columns" ? Math.ceil(all.length / 2) : all.length;
  const stripH = 200;
  const listH = layout === "strip" ? stripH + 36 + 24 + 36 : perColumn * rowH;

  // The title takes one or two lines; the cover gets whatever height is left, between 360 and 520.
  const titleSize = album.title.length > 34 ? 44 : album.title.length > 22 ? 54 : 64;
  const perLine = Math.floor(INNER_W / (titleSize * 0.52));
  const titleLines = album.title.length > perLine ? 2 : 1;
  const titleH = titleLines * titleSize * 1.04;
  // header 56 + 40 gap + 36 gap + 10 + artist 36 + 28 gap + list + 28 gap + footer 36
  const cover = Math.round(Math.max(360, Math.min(520, INNER_H - 270 - titleH - listH)));
  const big = cover >= 460;

  return (
    <div style={{ display: "flex", flexDirection: "column", width: W, height: H, background: C.bg, padding: 64, fontFamily: "Schibsted", color: C.text }}>
      {/* Header: our mark */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, height: 56 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} width={56} height={56} alt="" />
        <div style={{ display: "flex", fontFamily: "Bricolage", fontWeight: 700, fontSize: 40, letterSpacing: -0.8 }}>Groovelog</div>
      </div>

      {/* Cover and verdict */}
      <div style={{ display: "flex", marginTop: 40, gap: 48 }}>
        <div style={{ display: "flex", width: cover, height: cover, background: C.surface, flexShrink: 0 }}>
          {album.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={album.coverUrl} width={cover} height={cover} alt="" style={{ objectFit: "cover" }} />
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", flex: 1, paddingBottom: 8 }}>
          {overallRating !== null ? (
            // Not a fragment: satori lays fragments out as a row.
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 26, color: C.muted }}>Overall</div>
              <div
                style={{
                  display: "flex",
                  fontFamily: "Bricolage",
                  fontWeight: 800,
                  fontSize: big ? 176 : 128,
                  lineHeight: 1,
                  letterSpacing: big ? -6 : -4,
                  color: C.gold,
                  marginTop: 4,
                }}
              >
                {score(overallRating)}
              </div>
              <div style={{ display: "flex", marginTop: 16 }}>
                <Stars value={overallRating} size={big ? 52 : 40} gap={6} />
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", fontSize: 30, color: C.muted }}>Rated track by track</div>
          )}
          {trackAvg !== null && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: big ? 36 : 28, paddingTop: big ? 24 : 20, borderTop: `2px solid ${C.line}` }}>
              <div style={{ display: "flex", fontSize: 24, color: C.muted }}>Track average</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginTop: 4 }}>
                <div style={{ display: "flex", fontFamily: "Bricolage", fontWeight: 700, fontSize: big ? 56 : 48 }}>{score(trackAvg)}</div>
                <div style={{ display: "flex", fontSize: 24, color: C.muted }}>
                  {rated.length} of {all.length || album.totalTracks} rated
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Album */}
      <div style={{ display: "flex", marginTop: 36, fontFamily: "Bricolage", fontWeight: 800, fontSize: titleSize, lineHeight: 1.04, letterSpacing: -1.5, maxHeight: titleSize * 2.1, overflow: "hidden" }}>
        {album.title}
      </div>
      <div style={{ display: "flex", marginTop: 10, height: 36, fontSize: 30, color: C.muted }}>
        {album.artist}
        {album.year ? ` · ${album.year}` : ""}
      </div>

      {/* Every track */}
      <div style={{ display: "flex", marginTop: 28 }}>
        {layout === "rows" && <TrackRows tracks={all} rowH={rowH} label={label} isTop={isTop} isGold={isGold} />}
        {layout === "columns" && (
          <div style={{ display: "flex", gap: 48, width: INNER_W }}>
            <TrackColumn tracks={all.slice(0, perColumn)} rowH={rowH} label={label} isTop={isTop} isGold={isGold} />
            <TrackColumn tracks={all.slice(perColumn)} rowH={rowH} label={label} isTop={isTop} isGold={isGold} />
          </div>
        )}
        {layout === "strip" && <TrackStrip tracks={all} height={stripH} isTop={isTop} top={top} />}
      </div>

      {/* Footer: who, and where to find them */}
      <div style={{ display: "flex", marginTop: "auto", alignItems: "baseline", justifyContent: "space-between" }}>
        <div style={{ display: "flex", fontSize: 28, color: C.muted }}>
          Logged by&nbsp;
          <span style={{ color: C.text, fontWeight: 600 }}>
            {user.displayName.toLowerCase() === user.username.toLowerCase() ? `@${user.username}` : user.displayName}
          </span>
        </div>
        <div style={{ display: "flex", fontFamily: "Fragment", fontSize: 24, color: C.gold }}>
          {siteHost()}/user/{user.username}
        </div>
      </div>
    </div>
  );
}

type TrackListProps = { tracks: CardTrack[]; rowH: number; label: (t: CardTrack) => string; isTop: (t: CardTrack) => boolean; isGold: (t: CardTrack) => boolean };

/** One row per track with stars; unrated tracks show a dash. */
function TrackRows({ tracks, rowH, label, isGold }: TrackListProps) {
  const roomy = rowH >= 58;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: INNER_W, borderTop: `2px solid ${C.line}` }}>
      {tracks.map((t) => (
        <div key={`${t.discNumber}-${t.trackNumber}`} style={{ display: "flex", alignItems: "center", height: rowH, borderBottom: `2px solid ${C.line}` }}>
          <div style={{ display: "flex", width: 64, fontFamily: "Fragment", fontSize: 22, color: C.muted }}>{label(t)}</div>
          <TrackTitle track={t} top={isGold(t)} size={roomy ? 28 : 26} />
          {t.rating !== null ? <Stars value={t.rating} size={roomy ? 28 : 24} /> : <Unrated />}
        </div>
      ))}
    </div>
  );
}

/** Half the tracklist, with number scores instead of stars so titles keep their room. */
function TrackColumn({ tracks, rowH, label, isTop, isGold }: TrackListProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, borderTop: `2px solid ${C.line}` }}>
      {tracks.map((t) => (
        <div key={`${t.discNumber}-${t.trackNumber}`} style={{ display: "flex", alignItems: "center", height: rowH, borderBottom: `2px solid ${C.line}` }}>
          <div style={{ display: "flex", width: 54, fontFamily: "Fragment", fontSize: 20, color: C.muted }}>{label(t)}</div>
          <TrackTitle track={t} top={isGold(t)} size={24} />
          {t.rating !== null ? (
            <div style={{ display: "flex", fontFamily: "Fragment", fontSize: 24, color: isTop(t) ? C.gold : C.text }}>{score(t.rating)}</div>
          ) : (
            <Unrated />
          )}
        </div>
      ))}
    </div>
  );
}

function TrackTitle({ track, top, size }: { track: CardTrack; top: boolean; size: number }) {
  return (
    <div style={{ display: "flex", flex: 1, minWidth: 0, alignItems: "center", paddingRight: 20 }}>
      <div
        style={{
          display: "flex",
          minWidth: 0,
          fontSize: size,
          fontWeight: top ? 600 : 400,
          color: top ? C.gold : track.rating === null ? C.muted : C.text,
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}
      >
        {track.title}
      </div>
      {track.isFavourite && <div style={{ display: "flex", flexShrink: 0, marginLeft: 12, fontSize: 18, fontWeight: 600, color: C.gold }}>Favourite</div>}
    </div>
  );
}

function Unrated() {
  return <div style={{ display: "flex", fontFamily: "Fragment", fontSize: 22, color: C.dim }}>–</div>;
}

/** Long albums: one bar per track, as tall as its rating, and the favourite named underneath. */
function TrackStrip({
  tracks,
  height,
  isTop,
  top,
}: {
  tracks: CardTrack[];
  height: number;
  isTop: (t: CardTrack) => boolean;
  top: number | null;
}) {
  const n = tracks.length;
  const gap = n > 50 ? 2 : 4;
  const barW = (INNER_W - gap * (n - 1)) / n;
  const marks = tracks.map((_, i) => i).filter((i) => i === 0 || i === n - 1 || ((i + 1) % 5 === 0 && n - 1 - i >= 3));
  const picked = tracks.find((t) => t.isFavourite);
  const favourites = picked ? [picked] : top === null ? [] : tracks.filter((t) => t.rating === top);
  const named = favourites.slice(0, 3).map((t) => t.title);
  const rest = favourites.length - named.length;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: INNER_W }}>
      {/* Each track gets a full-height slot, so a bar's fill reads against five stars' worth of room. */}
      <div style={{ display: "flex", gap, height }}>
        {tracks.map((t) => (
          <div key={`${t.discNumber}-${t.trackNumber}`} style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", width: barW, height, background: C.surface }}>
            {t.rating !== null && (
              <div style={{ display: "flex", width: barW, height: (t.rating / 10) * height, background: isTop(t) ? C.gold : C.muted }} />
            )}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", position: "relative", height: 36 }}>
        {marks.map((i) => (
          <div
            key={i}
            style={{
              display: "flex",
              position: "absolute",
              top: 8,
              left: Math.min(INNER_W - 60, Math.max(0, i * (barW + gap) + barW / 2 - 15)),
              fontFamily: "Fragment",
              fontSize: 20,
              color: C.muted,
            }}
          >
            {String(i + 1)}
          </div>
        ))}
      </div>
      {favourites.length > 0 && (
        <div style={{ display: "flex", marginTop: 24, height: 36, fontSize: 28, color: C.muted, whiteSpace: "nowrap" }}>
          <div style={{ display: "flex", flexShrink: 0 }}>
            {picked || top === null ? "Favourite song" : `${favourites.length > 1 ? "Favourites" : "Favourite"}, ${score(top)}`}:&nbsp;
          </div>
          <div style={{ display: "flex", flex: 1, minWidth: 0, color: favourites.length <= 3 ? C.gold : C.text, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>
            {named.join(", ")}
            {rest > 0 ? ` and ${rest} more` : ""}
          </div>
        </div>
      )}
    </div>
  );
}

export async function GET(request: Request, { params }: { params: { entryId: string } }) {
  const data = await getCardData(params.entryId).catch(() => null);
  if (!data) return new Response("Not found", { status: 404 });

  const [fonts, logo] = await Promise.all([loadFonts(), loadLogo()]);
  let png: Uint8Array;
  try {
    const cover = data.album.coverUrl ? await toDataUri(data.album.coverUrl) : null;
    const svg = await satori(<Card data={{ ...data, album: { ...data.album, coverUrl: cover } }} logo={logo} />, { width: W, height: H, fonts });
    png = new Resvg(svg, { fitTo: { mode: "width", value: W } }).render().asPng();
  } catch (err) {
    console.error("[card] render failed for", params.entryId, err);
    const detail = process.env.NODE_ENV === "development" && err instanceof Error ? `\n${err.stack ?? err.message}` : "";
    return new Response(`Couldn’t draw this card.${detail}`, { status: 500 });
  }

  const headers = new Headers({ "Content-Type": "image/png" });
  headers.set("Cache-Control", "public, max-age=300, s-maxage=300");
  if (new URL(request.url).searchParams.has("download")) {
    const slug = `${data.album.artist}-${data.album.title}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    headers.set("Content-Disposition", `attachment; filename="groovelog-${slug || "entry"}.png"`);
  }
  const body = png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer;
  return new Response(body, { status: 200, headers });
}
