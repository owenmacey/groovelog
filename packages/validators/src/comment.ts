import { z } from "zod";

export const COMMENT_MAX = 500;

export const listCommentsSchema = z.object({
  entryId: z.string().min(1),
  /** How many of the newest threads to skip. */
  cursor: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(100).default(30),
});

const commentBody = z
  .string()
  // Hidden characters that can flip or disguise text, and long runs of blank lines.
  .transform((s) => s.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s*\n\s*\n\s*/g, "\n\n").trim())
  .pipe(z.string().min(1, "Write something first").max(COMMENT_MAX, `Keep it to ${COMMENT_MAX} characters`));

export const createCommentSchema = z.object({
  entryId: z.string().min(1),
  body: commentBody,
  /** The comment being answered. */
  replyTo: z.string().min(1).optional(),
});

export const editCommentSchema = z.object({ commentId: z.string().min(1), body: commentBody });

export const likeCommentSchema = z.object({ commentId: z.string().min(1), liked: z.boolean() });

export const deleteCommentSchema = z.object({ commentId: z.string().min(1) });

export const reportCommentSchema = z.object({ commentId: z.string().min(1) });

export const resolveReportSchema = z.object({ commentId: z.string().min(1), action: z.enum(["keep", "delete", "ban"]) });

export const unbanSchema = z.object({ userId: z.string().min(1) });
