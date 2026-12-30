/**
 * The address people and search engines should use. groovelog.live forwards to www.groovelog.live, so
 * links that name the bare one (sitemap, canonical) would all point at a redirect.
 */
export const SITE_URL = (process.env["NEXT_PUBLIC_APP_URL"] ?? "http://localhost:3000")
  .replace(/\/$/, "")
  .replace("https://groovelog.live", "https://www.groovelog.live");
