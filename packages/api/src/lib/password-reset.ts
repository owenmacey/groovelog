import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { createId } from "@paralleldrive/cuid2";
import { and, eq, gt, like, lt, sql } from "drizzle-orm";
import { accounts, sessions, users, verifications } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { sendEmail } from "./email";

const LASTS_MS = 60 * 60 * 1000;
const PREFIX = "groovelog-password-reset:";

/** Only a fingerprint of the link is stored, so reading the database isn't enough to use one. */
const identifierFor = (token: string) => PREFIX + createHash("sha256").update(token).digest("hex");

/** Every link a member has been sent. These rows don't go on their own when an account is deleted. */
export const resetLinksOf = (userId: string) => and(eq(verifications.value, userId), like(verifications.identifier, `${PREFIX}%`));

/** Emails a link for choosing a new password, if the address has an account. Doesn't say whether it did. */
export async function sendResetLink(db: DB, email: string): Promise<void> {
  const user = await db.query.users.findFirst({
    where: sql`lower(${users.email}) = ${email.toLowerCase()}`,
    columns: { id: true, email: true, username: true },
  });
  if (!user) return;

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await db.delete(verifications).where(and(like(verifications.identifier, `${PREFIX}%`), lt(verifications.expiresAt, now)));
  await db.insert(verifications).values({
    id: createId(),
    identifier: identifierFor(token),
    value: user.id,
    expiresAt: new Date(now.getTime() + LASTS_MS),
    createdAt: now,
    updatedAt: now,
  });

  const link = `${process.env["BETTER_AUTH_URL"] ?? "http://localhost:3000"}/reset-password?token=${token}`;
  const intro = `Someone asked to reset the password for @${user.username} on Groovelog. If it was you, choose a new one here:`;
  const outro = "The link works once, for the next hour. If you didn’t ask for this, ignore this email and your password stays the same.";
  const message = {
    to: user.email,
    subject: "Reset your Groovelog password",
    text: `${intro}\n\n${link}\n\n${outro}`,
    // Usernames are only letters, numbers and underscores, so nothing here needs escaping.
    html: `<div style="max-width:480px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1e1c18">
<p>${intro}</p>
<p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:4px;background:#d6a040;color:#0d0c0a;font-weight:bold;text-decoration:none">Choose a new password</a></p>
<p>${outro}</p>
<p style="font-size:14px;color:#6b6656">If the button doesn’t work, copy this into your browser:<br><a href="${link}" style="color:#6b6656;word-break:break-all">${link}</a></p>
</div>`,
  };
  await sendEmail(message, `password-reset/${identifierFor(token).slice(PREFIX.length)}`);
}

/** Sets the new password, uses up every reset link they have, and logs them out everywhere. False if the link is no good. */
export async function resetPassword(db: DB, token: string, password: string): Promise<boolean> {
  const works = and(eq(verifications.identifier, identifierFor(token)), gt(verifications.expiresAt, new Date()));
  // Checked first because hashing is slow on purpose, and shouldn't be spent on made-up links.
  if (!(await db.query.verifications.findFirst({ where: works, columns: { id: true } }))) return false;
  const hash = await bcrypt.hash(password, 12);

  return db.transaction(async (tx) => {
    // Deleting it is what claims it: of two tries at once, only one gets a row back.
    const [used] = await tx.delete(verifications).where(works).returning({ userId: verifications.value });
    if (!used) return false;
    const user = await tx.query.users.findFirst({ where: eq(users.id, used.userId), columns: { id: true } });
    if (!user) return false;

    const now = new Date();
    const changed = await tx
      .update(accounts)
      .set({ password: hash, updatedAt: now })
      .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")))
      .returning({ id: accounts.id });
    if (changed.length === 0) {
      await tx.insert(accounts).values({ id: createId(), accountId: user.id, providerId: "credential", userId: user.id, password: hash, createdAt: now, updatedAt: now });
    }
    await tx.delete(verifications).where(resetLinksOf(user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return true;
  });
}
