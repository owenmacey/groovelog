"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/** The only parts of a page's address, after the "?", that are ever sent: where a visitor came from. */
const KEEP = ["ref", "utm_source", "utm_medium", "utm_campaign"];

/**
 * Drops everything else after the "?" before a visit is counted. Those parts can hold the secret code in a
 * password or confirm-email link, the member who sent an invite, or what someone typed into search.
 */
function clean(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url);
  // Only the real site: not localhost, nor Vercel's preview copies.
  if (!/(^|\.)groovelog\.live$/.test(url.hostname)) return null;
  // The owner's own page.
  if (url.pathname.startsWith("/reports")) return null;
  // Invite links have the inviter's name in the address itself.
  if (url.pathname.startsWith("/join/")) url.pathname = "/join";
  const kept = new URLSearchParams();
  for (const key of KEEP) {
    const value = url.searchParams.get(key);
    if (value) kept.set(key, value);
  }
  url.search = kept.toString();
  url.hash = "";
  return { ...event, url: url.toString() };
}

/** Counts visits with Vercel Web Analytics: no cookies. The Privacy page describes it, so keep the two in step. */
export function VisitorCounts() {
  return process.env.NODE_ENV === "production" ? <Analytics beforeSend={clean} /> : null;
}
