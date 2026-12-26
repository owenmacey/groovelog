import type { Redis } from "ioredis";

/**
 * Counts a try and says whether there have been too many. Lets people through when Redis doesn't answer:
 * it waits forever rather than failing when it's down, and this is only a second lock behind a slow password check.
 */
export async function tooManyTries(redis: Redis, name: string, max: number, seconds: number): Promise<boolean> {
  const count = redis
    .multi()
    .incr(`tries:${name}`)
    .expire(`tries:${name}`, seconds, "NX")
    .exec()
    .then((r) => Number(r?.[0]?.[1] ?? 0));
  const giveUp = new Promise<number>((resolve) => setTimeout(() => resolve(0), 1500));
  return (await Promise.race([count.catch(() => 0), giveUp])) > max;
}
