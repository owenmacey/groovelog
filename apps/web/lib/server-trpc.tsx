import { cache } from "react";
import { headers } from "next/headers";
import { QueryClient } from "@tanstack/react-query";
import { createHydrationHelpers } from "@trpc/react-query/rsc";
import superjson from "superjson";
import { appRouter, type AppRouter } from "@groovelog/api";
import { createCallerFactory, createContext } from "@groovelog/api/trpc";

/** Long enough for our own database and cache; a page never waits longer than this on a slow service. */
const WAIT_MS = 3000;

const getQueryClient = cache(
  () =>
    new QueryClient({
      defaultOptions: {
        queries: { staleTime: 60_000, retry: false },
        dehydrate: { serializeData: superjson.serialize },
      },
    })
);

/**
 * Loads a page's data on the server, so the words are in the page itself. Search engines and AI
 * crawlers mostly don't run JavaScript, and used to find these pages blank. The data is fetched as the
 * visitor, so it's the same as the browser would get. Server components only.
 */
export async function serverData() {
  const ctx = await createContext({ req: new Request("http://internal", { headers: new Headers(headers()) }), resHeaders: new Headers() } as Parameters<typeof createContext>[0]);
  return createHydrationHelpers<AppRouter>(createCallerFactory(appRouter)(ctx), getQueryClient);
}

/** Waits for the data, within reason. Anything that failed or was too slow is left for the browser to fetch. */
export async function settle(...loads: Promise<unknown>[]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.allSettled(loads), new Promise((done) => (timer = setTimeout(done, WAIT_MS)))]);
  clearTimeout(timer);
}
