/** One cover on the onboarding wall. Mirrors `WallAlbum` in packages/api/src/routers/onboarding.ts. */
export type WallAlbum = {
  spotifyId: string;
  title: string;
  artist: string;
  coverUrl: string;
  year: string | null;
  /** Last.fm play count, when the album came from the member's own scrobbles. */
  plays: number | null;
};
