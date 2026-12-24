/**
 * Whether a search is probably for an artist: their name brings back mostly their own albums. Not
 * when the top album is what was typed, since "Abbey Road" also brings back mostly Beatles albums.
 */
export function looksLikeArtist(
  query: string,
  albums: { album: { title: string }; artist: { spotifyId: string } }[],
  artists: { spotifyId: string; name: string }[]
): boolean {
  const artist = artists[0];
  if (!artist) return false;
  const typed = query.toLowerCase();
  if (artist.name.toLowerCase() === typed) return true;
  if (albums[0]?.album.title.toLowerCase().startsWith(typed)) return false;
  return albums.filter((a) => a.artist.spotifyId === artist.spotifyId).length >= 4;
}
