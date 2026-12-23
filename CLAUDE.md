# Groovelog: agent handbook

Groovelog is "Letterboxd for music". People log albums, give each album an overall rating and rate every track on it, write reviews, and follow other listeners. It is live on Vercel at https://groovelog.vercel.app with a Neon Postgres database. The community is tiny (mostly the owner plus a few people), so **never invent users, reviews, counts or activity** anywhere in the UI or in copy.

Read `PRODUCT.md` before any design or copy work. It holds the owner's product brief, brand rules and the first-run flow. This file covers how the code works, how to run it, and the redesign plan.

---

## Stack and layout

pnpm 9 monorepo with Turborepo. Node 20+.

| Path | What it is |
|---|---|
| `apps/web` | Next.js 14 App Router site. Tailwind. tRPC client. |
| `packages/api` | tRPC v11 routers (`src/routers/*.ts`), Better Auth setup (`src/lib/auth.ts`), Spotify client (`src/lib/spotify.ts`), Redis (`src/lib/redis.ts`), moderation word filter. |
| `packages/db` | Drizzle ORM schema (`src/schema.ts`), seed, one-off migration script. |
| `packages/validators` | Zod schemas shared by API and web. |
| `PRODUCT.md` | Product brief and brand rules (owner-approved). |
| `design.md` (untracked) | **Outdated** original design spec. Don't follow it; Phase 5 replaces it with a new `DESIGN.md`. |
| `groovelog-phase1-prompt.md` | The original MVP build prompt. Historical only; its design section is superseded. |
| `.claude/skills/impeccable/` (untracked) | The Impeccable design skill used for the redesign. |

### Web app routes (`apps/web/app`)
- `/`: landing page (`page.tsx`, data from `lib/landing.ts`).
- `(auth)/login`, `(auth)/register`: auth pages with a shared split layout (cover wall + form).
- `(app)/feed`, `following`, `drafts`, `settings`: members only (see middleware).
- `(app)/user/[username]`, `entry/[id]`, `album/[id]`, `track/[id]`, `artist/[id]`, `search`: **public**, readable logged out.
- `api/auth/[...all]` (Better Auth), `api/trpc/[trpc]`, `api/upload` (Vercel Blob avatars).

`apps/web/middleware.ts` only checks for the Better Auth session cookie (`better-auth.session_token`, or `__Secure-` prefixed in production). It redirects logged-out visitors away from members-only routes and logged-in visitors away from `/login` and `/register`.

### Data model (`packages/db/src/schema.ts`)
`users`, `sessions`, `accounts`, `verifications` (Better Auth), `follows`, `artists`, `albums`, `tracks`, `album_entries`, `ratings`, `entry_likes`, `feed_events`.

- An **album entry** (`album_entries`) is one user's log of one album: `status` draft|published, `overallRating`, `reviewBody`, `listenedAt`, `publishedAt`. One per user per album.
- **Ratings** (`ratings`) have `targetType` track|album and an optional `albumEntryId`.
- **Ratings are stored as integers 1–10 and shown as 0.5–5 stars** (value / 2). `HalfStarRating` in `components/rating` handles display and input.
- **The overall album rating is its own number, never just the average of the track ratings.** UI may show the track average beside it, labelled as such. The owner confirmed this.
- Catalog rows (albums, tracks, artists) are cached copies of Spotify data, keyed by `spotifyId`.

### API (`packages/api/src/routers`)
`auth` (register, login, logout, me, …), `catalog` (search, getAlbum, getTrack, getArtist, getArtistAlbums, getTrending, all public), `entry` (drafts, rateTrack, publish, getEntry, listUserEntries, like, …), `feed` (getFollowingFeed protected, getGlobalFeed public), `rating`, `user` (getProfile, follow, updateProfile, changeUsername with a 90-day cooldown, search). Registration goes through `auth.register` (tRPC, stores username), then the client signs in through Better Auth's `/api/auth/sign-in/email`.

---

## Running it locally

`.env.local` lives at the repo root (gitignored). It points to local Docker Postgres (`localhost:5432`, user/pass/db `groovelog`) and Redis (`localhost:6379`). Required vars: `DATABASE_URL`, `REDIS_URL`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` (`BLOB_READ_WRITE_TOKEN` for avatar uploads).

```sh
docker compose up -d          # Postgres + Redis (Docker Desktop must be open)
pnpm dev                      # http://localhost:3000
```

First run on a new machine also needs the tables:
```sh
pnpm --filter "@groovelog/db" exec drizzle-kit push --force
```
(`pnpm db:push` stops at an interactive prompt that fails in non-interactive shells; `--force` skips it.)

The local database is **separate from production**. The owner's real account and entries only exist on Neon. To test with real data, point `DATABASE_URL` at a Neon dev branch (never at production for writes).

### Gotchas learned the hard way
- **Docker on Windows:** Docker Desktop installs per-user to `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin`. Terminals opened before install can't find `docker` until VS Code is fully restarted. Quick fix in a terminal: `$env:Path += ";$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin"`.
- **If Postgres or Redis is down, things fail confusingly.** Login returns HTTP 500. Redis is created with `maxRetriesPerRequest: null`, so anything that touches it **hangs** instead of erroring. The landing page loader deliberately avoids the Redis-backed Spotify client and uses direct fetch + Next `unstable_cache` with timeouts.
- **Spotify API limits:** client-credentials works for search, `/albums/{id}` and `/albums?ids=` (batch of 20). `/browse/new-releases` returns **403** for this app, so don't build features on it. Spotify user OAuth is stuck in development mode (5 allow-listed users); extended quota needs a registered organisation with 250k+ MAU. Treat "connect your Spotify" as not available.
- **Typecheck:** run from `apps/web`: `node node_modules/typescript/bin/tsc --noEmit -p .` (`npx tsc` fails with a module path error here). `pnpm typecheck` runs it across packages via turbo.
- **Dev server errors like `Cannot read properties of undefined (reading 'call')`** after many edits are a stale webpack cache: stop the server, delete `apps/web/.next`, restart.
- **Git:** this shell has no git identity configured. Commit with `git -c user.name="Owen Macey" -c user.email="118318904+JustDiggs@users.noreply.github.com" commit …` (the identity on existing commits) rather than changing config. Commit and push only when the owner asks. Never commit `.env*`, `.claude/skills/` or `design.md`.
- The `server-only` package isn't installed; don't import it.

---

## Design direction (decided with the owner, Dec 2026)

The full rules are in `PRODUCT.md`. The essentials, plus feedback the owner gave during Phase 1:

- **Look: "the usual".** A dark, warm, confident music-site look at the craft level of Letterboxd, AOTY or Musicboard, with the existing palette (near-black `--bg-base #0D0C0A`, warm off-white text, gold accent `accent-gold`). Keep the owner's logo `apps/web/public/logo.png`.
- **Fonts (redesigned surfaces):** Bricolage Grotesque (display), Schibsted Grotesk (body), Fragment Mono (data only). Loaded once in `apps/web/lib/fonts.ts` as `redesignFonts`. Apply `${redesignFonts} landing` on a wrapper; the `.landing` class in `globals.css` remaps `--font-display/body/mono`. As each phase redesigns a page, move it onto these fonts; eventually make them global.
- **Personality comes from real people and their real opinions**, plus real album art. Not from slogans, effects or illustrations.
- **The owner dislikes:** slogan or tagline copy; slick startup polish (gradients, glows, everything rounded, default startup fonts); handwritten or scrapbook styling; loud abstract poster styling; anything that "looks AI-made".
- **Wording:** never say "diary" to visitors. Say **"log"** ("Start your log", "A log, not a feed."). Plain, human sentences.
- **How to work with the owner on visuals:** make focused, incremental changes they can react to. They rejected a sweeping rework of the landing page (giant full-width statement headline, rearranged sections) and asked for the previous version back; small targeted tweaks landed well. Show screenshots at desktop (1440×900) and phone (390×844) before calling something done. When copy is a judgment call, offer two or three options rather than committing to one.
- The Impeccable skill (`/impeccable`) is available for design work; its `shot` script takes screenshots: `.claude/skills/impeccable/scripts/impeccable shot http://localhost:3000/<path> --viewport 1440x900,390x844 --out <dir>`.

---

## Redesign plan and status

Work happens on branch **`redesign/phase-1-landing`** (pushed; not merged to `main`). Start each later phase on its own branch off it (for example `redesign/phase-2-onboarding`) unless the owner says otherwise.

### Phase 1: landing page and public pages (DONE)
Commits `80a802c` and `166aab9`.
- **Landing (`app/page.tsx`):**
  - **Hero:** a full-bleed wall of real album covers (`components/landing/CoverWall.tsx`). Albums people have logged come first, then about 40 curated acclaimed albums from Spotify (`CURATED_ALBUM_IDS` in `lib/landing.ts`). Headline "Rate every album you've ever had an opinion about.", with "Start your log" and "Log in" buttons. The headline sits a little above the vertical middle.
  - **"Rate the album. Then rate every track on it.":** shows the best real published entry (overall rating plus at least 3 track ratings, preferring one with a review), or a local-only "have a go" sheet on Blonde when none exists (`components/landing/EntrySheet.tsx`).
  - **Then:** "A log, not a feed." (that member's 6 latest entries, shown when there are at least 3), "Lately on Groovelog" (up to 3 reviews from other members, shown when there are at least 2), the closing call to action, and a footer crediting Spotify.
- **Public pages:** profiles, entries, albums, tracks, artists and search are open to logged-out visitors. Album pages show "Log in to log this album" to visitors.
- **Navbar:** solid background, album search box on wide screens (a search icon on narrow ones; hidden on `/search`). Members-only links only show when logged in.
- **Auth:**
  - **Layout and form:** split layout with the cover wall, and the landing fonts. Sign-up asks for email, username and password only; display name is set later in settings.
  - **After login, sign-up or logout:** a full page load (`window.location.assign`), so the session shows without a refresh. New accounts are signed in automatically.
  - **Safety and errors:** `?from=` is validated by `lib/redirect.ts` (same-site paths only). Errors come from `lib/sign-in.ts`; a server failure is no longer shown as "wrong password".

### Phase 2: onboarding (NEXT)
The first-run flow from `PRODUCT.md`: **create account → music preferences → wall of albums → click one you've heard and rate it track by track → it becomes your first log entry.**
1. **After sign-up, go to a new onboarding route** (for example `/welcome`) instead of `/feed`. Change the redirect in `app/(auth)/register/RegisterForm.tsx`.
2. **Preferences step:**
   - **Last.fm (recommended main source):** the user types their Last.fm username, no OAuth needed. Call `user.getTopAlbums` with a period (7day | 1month | 3month | 6month | 12month | overall) to get their top 25–50 albums. This needs a free Last.fm API key; add `LASTFM_API_KEY` to the env schema (`apps/web/lib/env.ts`), `turbo.json` globalEnv and Vercel. Match Last.fm albums to Spotify via search to get covers and track lists.
   - **Manual fallback:** pick at least 3 artists (Spotify search). Genres are optional.
   - **Apple Music:** later. It needs the paid Apple Developer Program for MusicKit.
   - **Spotify connect:** not possible (see Gotchas).
   - **Storage:** a new table for preferences (for example `user_music_preferences`: user, source, lastfm username, chosen artist IDs, genres, created/updated). Add it to `packages/db/src/schema.ts` and push.
3. **"Pick from the wall":** 40–60 covers built from those preferences (their top albums, plus albums by chosen artists). Clicking a cover opens it in place, as a sheet or expanded panel, not a new page. Show the full track list with `HalfStarRating` for each track and a **separate overall rating**, and save it as their first entry (draft → publish through the existing `entry` router: `getOrCreateDraft`, `rateTrack`, `updateDraft`, `publish`). Reuse `CoverWall` and the `TrySheet` and `TrackRows` pieces in `EntrySheet.tsx` where it fits.
4. **Skippable at every step.** Land on their new profile or the feed afterwards with an honest empty state.

### Phase 3: log, profile and entry pages
The profile becomes the user's taste portrait: a dated log timeline (entries grouped by date), their ratings, their top-rated albums and tracks. Redesign `user/[username]` and `entry/[id]` in the new fonts and look. The entry page shows the overall rating, the separate track average, every track rating and the review.

### Phase 4: album, track, artist pages, discovery and the feed
Redesign `album/[id]`, `track/[id]` and `artist/[id]` in the new look: real member ratings and reviews, and honest empty states ("No one has logged this yet. Be the first."), never fake counts. Restyle search and the feed. The search page still has the old styling (old fonts, rounded cards).

### Phase 5: settings, auth polish and the design system
Restyle settings and drafts. Make the redesign fonts global and remove the old ones. Write a new `DESIGN.md` from the code (Impeccable `document` command) to replace the outdated root `design.md`.

---

## Known issues and loose ends
- **Logged-in visitors on `/` still see "Start your log" and "Log in".** The page is statically regenerated (`revalidate = 600`), so the fix is a small client component that reads `trpc.auth.me` and swaps in something like "Go to your feed". The owner was offered this but hasn't decided.
- The empty-star colour in `HalfStarRating` has low contrast against the dark background.
- Logged-out visitors opening the mobile menu still see Feed and People links (which go to login).
- The landing page's real-entry, log and reviews sections have only been seen with an empty local database. Check them against production data on a Vercel preview of the branch.
- Git shows LF/CRLF warnings on some files. Harmless.
