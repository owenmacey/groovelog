import { createHash, randomBytes } from "crypto";
import { createId } from "@paralleldrive/cuid2";
import { and, eq, gt, like, lt, ne, sql } from "drizzle-orm";
import { users, verifications } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { linkEmail, sendEmail } from "./email";
import { resetLinksOf } from "./password-reset";

const LASTS_MS = 7 * 24 * 60 * 60 * 1000;
const PREFIX = "groovelog-confirm-email:";

/** Only a fingerprint of the link is stored, as with password resets. */
const identifierFor = (token: string) => PREFIX + createHash("sha256").update(token).digest("hex");

/** A link belongs to one address as well as one member, so a link sent to an old address can't confirm a new one. */
const valueFor = (userId: string, email: string) => `${userId}:${email}`;

/** Every confirmation link a member has been sent, to any address. Ids are only letters and numbers, so LIKE is safe. */
export const confirmLinksOf = (userId: string) => and(like(verifications.value, `${userId}:%`), like(verifications.identifier, `${PREFIX}%`));

export async function hasLiveLink(db: DB, userId: string, email: string): Promise<boolean> {
  const link = await db.query.verifications.findFirst({
    where: and(eq(verifications.value, valueFor(userId, email)), like(verifications.identifier, `${PREFIX}%`), gt(verifications.expiresAt, new Date())),
    columns: { id: true },
  });
  return !!link;
}

export async function sendConfirmLink(db: DB, user: { id: string; email: string }): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const identifier = identifierFor(token);
  const now = new Date();
  await db.delete(verifications).where(and(like(verifications.identifier, `${PREFIX}%`), lt(verifications.expiresAt, now)));
  await db.insert(verifications).values({
    id: createId(),
    identifier,
    value: valueFor(user.id, user.email),
    expiresAt: new Date(now.getTime() + LASTS_MS),
    createdAt: now,
    updatedAt: now,
  });

  const message = {
    to: user.email,
    subject: "Confirm your email for Groovelog",
    ...linkEmail({
      intro: "This address was used for an account on Groovelog. If that was you, confirm it’s yours, so you can get back in if you forget your password:",
      button: "Confirm your email",
      link: `${process.env["BETTER_AUTH_URL"] ?? "http://localhost:3000"}/confirm-email?token=${token}`,
      outro: "The link works for a week. If you don’t have a Groovelog account, ignore this email.",
    }),
  };
  try {
    await sendEmail(message, `confirm-email/${identifier.slice(PREFIX.length)}`);
  } catch (err) {
    // So the feed doesn't say a link was sent when it wasn't.
    await db.delete(verifications).where(eq(verifications.identifier, identifier));
    throw err;
  }
}

/** False if the link is no good. */
export async function confirmEmail(db: DB, token: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [used] = await tx
      .delete(verifications)
      .where(and(eq(verifications.identifier, identifierFor(token)), gt(verifications.expiresAt, new Date())))
      .returning({ value: verifications.value });
    if (!used) return false;
    const split = used.value.indexOf(":");
    const userId = used.value.slice(0, split);
    const confirmed = await tx
      .update(users)
      .set({ emailVerified: true, updatedAt: new Date() })
      .where(and(eq(users.id, userId), eq(users.email, used.value.slice(split + 1))))
      .returning({ id: users.id });
    if (confirmed.length === 0) return false;
    await tx.delete(verifications).where(confirmLinksOf(userId));
    return true;
  });
}

/** Swaps an address that hasn't been confirmed, and cancels every link sent to the old one. */
export async function changeEmail(db: DB, userId: string, email: string): Promise<"changed" | "taken" | "confirmed"> {
  const other = await db.query.users.findFirst({
    where: and(sql`lower(${users.email}) = ${email}`, ne(users.id, userId)),
    columns: { id: true },
  });
  if (other) return "taken";
  try {
    return await db.transaction(async (tx) => {
      const changed = await tx
        .update(users)
        .set({ email, updatedAt: new Date() })
        .where(and(eq(users.id, userId), eq(users.emailVerified, false)))
        .returning({ id: users.id });
      if (changed.length === 0) return "confirmed";
      await tx.delete(verifications).where(confirmLinksOf(userId));
      await tx.delete(verifications).where(resetLinksOf(userId));
      return "changed";
    });
  } catch (err) {
    // Someone took it in the moment between the check and the change.
    if ((err as { code?: string }).code === "23505") return "taken";
    throw err;
  }
}
