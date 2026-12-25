import { and, eq, sql } from "drizzle-orm";
import { commentLikes, commentReports, entryComments } from "@groovelog/db";
import type { DB } from "@groovelog/db";

export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

/** Holds a thread still until the transaction ends, so a reply can't arrive while its thread is being removed. */
export async function lockThread(tx: Tx, rootId: string) {
  const [root] = await tx.select({ id: entryComments.id }).from(entryComments).where(eq(entryComments.id, rootId)).for("update");
  return root !== undefined;
}

/** Deletes a comment for good. If it has replies, its place stays but its words, likes and reports go. */
export async function removeComment(tx: Tx, comment: { id: string; parentId: string | null }) {
  await lockThread(tx, comment.parentId ?? comment.id);
  const hasReplies = async (id: string) =>
    (await tx.select({ id: entryComments.id }).from(entryComments).where(eq(entryComments.parentId, id)).limit(1)).length > 0;

  if (await hasReplies(comment.id)) {
    await tx.delete(commentLikes).where(eq(commentLikes.commentId, comment.id));
    await tx.delete(commentReports).where(eq(commentReports.commentId, comment.id));
    await tx
      .update(entryComments)
      .set({ body: "", editedAt: null, hiddenAt: null, keptAt: null, deletedAt: sql`coalesce(${entryComments.deletedAt}, now())` })
      .where(eq(entryComments.id, comment.id));
    return;
  }

  await tx.delete(entryComments).where(eq(entryComments.id, comment.id));
  // That was the last reply under a comment that had already been deleted, so its place can go too.
  if (comment.parentId && !(await hasReplies(comment.parentId))) {
    await tx
      .delete(entryComments)
      .where(and(eq(entryComments.id, comment.parentId), sql`${entryComments.deletedAt} is not null and ${entryComments.hiddenAt} is null`));
  }
}
