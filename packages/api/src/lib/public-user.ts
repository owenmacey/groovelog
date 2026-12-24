/**
 * The only user columns that may be sent to other people. Queries that return someone's user row
 * must pass this as `columns`; the full row holds their email address.
 */
export const publicUserColumns = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  isDayOne: true,
  createdAt: true,
} as const;
