import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRating(rawRating: number): string {
  return (rawRating / 2).toFixed(1);
}

export function ratingToDisplay(rawRating: number): number {
  return rawRating / 2;
}

export function displayToRaw(displayRating: number): number {
  return Math.round(displayRating * 2);
}

export function formatCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return count.toString();
}

/**
 * "24 Dec 2026", or whatever parts are asked for. Date-only strings ("2026-12-24", how `listenedAt` is
 * stored) are that calendar day everywhere; anything else is a moment, shown in `timeZone` (see useTimeZone).
 */
export function formatDay(
  value: string | Date,
  timeZone?: "UTC",
  parts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }
): string {
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Date(value).toLocaleDateString("en-GB", { ...parts, timeZone: dateOnly ? "UTC" : timeZone });
}

export function formatDurationMs(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
