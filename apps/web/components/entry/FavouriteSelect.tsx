/** Picking one song as your favourite on the album. A plain menu, so phones open their own list of songs. */
export function FavouriteSelect({
  tracks,
  value,
  onChange,
  className,
}: {
  tracks: { spotifyId: string; title: string }[];
  /** Spotify id, or null for none. */
  value: string | null;
  onChange: (spotifyId: string | null) => void;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-2 ${className ?? ""}`}>
      <span className="text-[15px] font-semibold text-text-primary">
        Your favourite song <span className="font-normal text-text-secondary">if you have one</span>
      </span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-11 w-full max-w-md truncate rounded-sm border border-border-default bg-bg-elevated px-3 text-[16px] text-text-primary transition-colors [color-scheme:dark] sm:text-[15px] hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
      >
        <option value="">No favourite</option>
        {tracks.map((t) => (
          <option key={t.spotifyId} value={t.spotifyId}>
            {t.title}
          </option>
        ))}
      </select>
    </label>
  );
}
