import { del } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { users } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { isUploadedAvatar } from "@groovelog/validators";

/**
 * Removes a profile photo's file once nobody uses it. Call it after the account or its photo has changed.
 * Never throws: the change has already been made, so a file left behind is only logged.
 */
export async function deleteAvatarFile(db: DB, url: string | null | undefined) {
  if (!url || !isUploadedAvatar(url)) return;
  try {
    // A photo's address is public, so someone else's profile could point at the same file.
    const inUse = await db.query.users.findFirst({ where: eq(users.avatarUrl, url), columns: { id: true } });
    if (inUse) return;
    await del(url, { abortSignal: AbortSignal.timeout(5000) });
  } catch (err) {
    console.error("[avatar] file not deleted:", url, err);
  }
}
