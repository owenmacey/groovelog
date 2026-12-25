import { z } from "zod";

export const listActivitySchema = z.object({
  /** How many of the newest to skip. */
  cursor: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(50).default(30),
});

export const seenActivitySchema = z.object({ asOf: z.date() });
