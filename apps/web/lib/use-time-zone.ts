import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * The zone to show dates in. The server doesn't know the visitor's, so both sides start with UTC and
 * the page switches to the visitor's own as soon as it's running. Undefined means their own.
 */
export function useTimeZone(): "UTC" | undefined {
  return useSyncExternalStore(never, () => undefined, () => "UTC" as const);
}
