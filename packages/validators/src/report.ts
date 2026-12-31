import { z } from "zod";

/** Why someone is reporting an account, in the order they're offered. */
export const REPORT_REASONS = {
  fake: "Pretending to be someone else",
  offensive: "Offensive name, photo or bio",
  abuse: "Being abusive or harassing people",
  spam: "Spam",
  other: "Something else",
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

export const REPORT_NOTE_MAX = 500;

export const reportUserSchema = z
  .object({
    userId: z.string().min(1),
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
    note: z.string().trim().max(REPORT_NOTE_MAX, `Keep it to ${REPORT_NOTE_MAX} characters`).optional(),
  })
  .refine((r) => r.reason !== "other" || !!r.note, { message: "Say what’s wrong", path: ["note"] });

export const resolveUserReportSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["dismiss", "ban"]),
  /** When the newest report on screen was sent, so one that arrives later isn't cleared unread. */
  seenUpTo: z.date(),
});

/** The username is sent as well as the id, so the account deleted is certainly the one named on screen. */
export const adminDeleteAccountSchema = z.object({ userId: z.string().min(1), username: z.string().min(1).max(30) });
