/**
 * Only same-site paths are allowed after login, so a crafted `?from=` link
 * can't bounce someone to another website.
 */
export function safeRedirect(from: string | null | undefined, fallback = "/feed"): string {
  if (!from || !from.startsWith("/") || from.startsWith("//") || from.startsWith("/\\")) return fallback;
  if (from === "/login" || from === "/register") return fallback;
  return from;
}
