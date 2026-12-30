import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { entryComments, feedEvents, users, verifications } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { deleteAvatarFile } from "./avatar";
import { confirmLinksOf } from "./confirm-email";
import { resetLinksOf } from "./password-reset";

/**
 * Deletes an account and everything tied to it. The database removes the entries, ratings, comments, likes,
 * follows, reports, picks and sessions along with the user row; this covers what it can't see.
 */
export async function deleteAccount(db: DB, userId: string) {
  const avatarUrl = await db.transaction(async (tx) => {
    const answered = await tx
      .selectDistinct({ id: entryComments.parentId })
      .from(entryComments)
      .where(and(eq(entryComments.userId, userId), isNotNull(entryComments.parentId)));
    const threads = answered.flatMap((r) => (r.id ? [r.id] : [])).sort();
    // Held still, so a new reply can't arrive while an empty thread is being cleared.
    if (threads.length > 0) {
      await tx.select({ id: entryComments.id }).from(entryComments).where(inArray(entryComments.id, threads)).orderBy(entryComments.id).for("update");
    }

    // Other people's "followed" records hold a copy of this person's name.
    await tx.delete(feedEvents).where(and(eq(feedEvents.type, "followed"), sql`${feedEvents.payload}->>'targetUserId' = ${userId}`));

    await tx.delete(verifications).where(resetLinksOf(userId));
    await tx.delete(verifications).where(confirmLinksOf(userId));

    const [gone] = await tx.delete(users).where(eq(users.id, userId)).returning({ avatarUrl: users.avatarUrl });

    // Deleted comments that were only keeping their place for this person's replies.
    if (threads.length > 0) {
      await tx.delete(entryComments).where(
        and(
          inArray(entryComments.id, threads),
          isNotNull(entryComments.deletedAt),
          isNull(entryComments.hiddenAt),
          sql`not exists (select 1 from entry_comments r where r.parent_id = ${entryComments}.id)`
        )
      );
    }
    return gone?.avatarUrl;
  });

  await deleteAvatarFile(db, avatarUrl);
}
