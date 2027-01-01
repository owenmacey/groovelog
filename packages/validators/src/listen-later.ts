import { z } from "zod";

/** The most albums one member can save. */
export const LISTEN_LATER_MAX = 1000;

export const setListenLaterSchema = z.object({
  albumSpotifyId: z.string().min(1).max(100),
  /** True saves the album, false takes it off. Not a switch, so a double tap can't undo itself. */
  saved: z.boolean(),
});
