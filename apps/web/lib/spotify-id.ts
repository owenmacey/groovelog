/** Albums and songs added from MusicBrainz, the backup, have its longer ids and no page or preview on Spotify. */
export const isSpotifyId = (id: string) => /^[0-9A-Za-z]{22}$/.test(id);
