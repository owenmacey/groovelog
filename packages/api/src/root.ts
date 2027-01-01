import { router } from "./trpc";
import { activityRouter } from "./routers/activity";
import { authRouter } from "./routers/auth";
import { catalogRouter } from "./routers/catalog";
import { commentRouter } from "./routers/comment";
import { entryRouter } from "./routers/entry";
import { listenLaterRouter } from "./routers/listen-later";
import { moderationRouter } from "./routers/moderation";
import { ratingRouter } from "./routers/rating";
import { userRouter } from "./routers/user";
import { feedRouter } from "./routers/feed";
import { onboardingRouter } from "./routers/onboarding";

export const appRouter = router({
  activity: activityRouter,
  auth: authRouter,
  catalog: catalogRouter,
  comment: commentRouter,
  entry: entryRouter,
  listenLater: listenLaterRouter,
  moderation: moderationRouter,
  rating: ratingRouter,
  user: userRouter,
  feed: feedRouter,
  onboarding: onboardingRouter,
});

export type AppRouter = typeof appRouter;
