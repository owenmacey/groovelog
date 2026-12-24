import { sql } from "drizzle-orm";
import { users } from "@groovelog/db";

/**
 * Exact, case-insensitive username match. Not `ilike`: usernames may contain "_", which ilike
 * reads as "any character", so looking up a_b could return axb.
 */
export function usernameIs(username: string) {
  return sql`lower(${users.username}) = ${username.toLowerCase()}`;
}
