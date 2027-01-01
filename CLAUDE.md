# Groovelog: agent handbook

Groovelog is "Letterboxd for music". People log albums, give each album an overall rating and rate every track on it, write reviews, and follow other listeners. It is live at **https://groovelog.live** (hosted on Vercel, project `groovelog-web`) with a Neon Postgres database. `groovelog.vercel.app` is someone else's site; don't use it. The community is tiny (mostly the owner plus a few people), so **never invent users, reviews, counts or activity** anywhere in the UI or in copy.

Read `PRODUCT.md` before any design or copy work. It holds the owner's product brief, brand rules and the first-run flow. This file covers how the code works, how to run it, and the redesign plan.

---

## Stack and layout

pnpm 9 monorepo with Turborepo. Node 20+.

| Path | What it is |
|---|---|
| `apps/web` | Next.js 14 App Router site. Tailwind. tRPC client. |
| `packages/api` | tRPC v11 routers (`src/routers/*.ts`), Better Auth setup (`src/lib/auth.ts`), Spotify client (`src/lib/spotify.ts`), Redis (`src/lib/redis.ts`), moderation word filter. |
| `packages/db` | Drizzle ORM schema (`src/schema.ts`), seed, one-off migration script. |
| `packages/validators` | Zod schemas shared by API and web. |
| `PRODUCT.md` | Product brief and brand rules (owner-approved). |
| `DESIGN.md` | How the site looks and why: colours, fonts, layout, components, the owner's likes and dislikes. Read it before any visual work, and update it when the look changes. |
| `groovelog-phase1-prompt.md` | The original MVP build prompt. Historical only; its design section is superseded. |
| `.claude/skills/impeccable/` (untracked) | The Impeccable design skill used for the redesign. |

### Web app routes (`apps/web/app`)
- `/`: landing page (`page.tsx`, data from `lib/landing.ts`). For logged-out visitors only: `middleware.ts` sends members to `/feed`, and the logo goes there too.
- `(auth)/login`, `(auth)/register`: auth pages with a shared split layout (cover wall + form).
- `(app)/feed`, `following`, `drafts`, `settings`, `activity`: members only (see middleware). `(app)/reports` is the owner's only.
- `(app)/search` is the **Browse** page: a wall of covers until something is typed.
- `(app)/user/[username]`, `entry/[id]`, `album/[id]`, `track/[id]`, `artist/[id]`, `search`: **public**, readable logged out.
- `api/auth/[...all]` (Better Auth), `api/trpc/[trpc]`, `api/upload` (Vercel Blob avatars).

`apps/web/middleware.ts` only checks for the Better Auth session cookie (`better-auth.session_token`, or `__Secure-` prefixed in production). It redirects logged-out visitors away from members-only routes and logged-in visitors away from `/login` and `/register`.

### Data model (`packages/db/src/schema.ts`)
`users`, `sessions`, `accounts`, `verifications` (Better Auth), `follows`, `artists`, `albums`, `tracks`, `album_entries`, `ratings`, `entry_likes`, `entry_comments`, `comment_likes`, `comment_reports`, `user_reports`, `user_top_tracks`, `listen_later`, `feed_events`.

- An **album entry** (`album_entries`) is one user's log of one album: `status` draft|published, `overallRating`, `reviewBody`, `listenedAt`, `publishedAt`. One per user per album.
- **Ratings** (`ratings`) have `targetType` track|album and an optional `albumEntryId`.
- **Ratings are stored as integers 1–10 and shown as 0.5–5 stars** (value / 2). In `components/rating`, `HalfStarRating` shows a rating and `RatingInput` takes one.
- **The overall album rating is its own number, never just the average of the track ratings.** UI may show the track average beside it, labelled as such. The owner confirmed this.
- **Albums are what people rate; songs are rated only as part of logging their album** (owner's decision, Dec 2026). There is no way to rate a song on its own, and publishing needs an overall album rating (track ratings stay optional). A few old loose track ratings (`albumEntryId` null) remain in production: they don't count on profiles, and `getOrCreateDraft` folds them in when that album is logged.
- Catalog rows (albums, tracks, artists) are cached copies of Spotify data, keyed by `spotifyId`.

### API (`packages/api/src/routers`)
`auth` (register, login, logout, me, …), `catalog` (search, getAlbum, getTrack, getArtist, getArtistAlbums, searchAll, getRecentlyLogged, getTrending, all public), `entry` (drafts, rateTrack, publish, getEntry, listUserEntries, like, …), `feed` (`list`, scope following or everyone), `rating`, `user` (getProfile, follow, updateProfile, changeUsername with a 90-day cooldown, search). Registration goes through `auth.register` (tRPC, stores username), then the client signs in through Better Auth's `/api/auth/sign-in/email`.

---

## Running it locally

`.env.local` lives at the repo root (gitignored). It points to local Docker Postgres (`localhost:5432`, user/pass/db `groovelog`) and Redis (`localhost:6379`). Required vars: `DATABASE_URL`, `REDIS_URL`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` (`BLOB_READ_WRITE_TOKEN` for avatar uploads).

```sh
docker compose up -d          # Postgres + Redis (Docker Desktop must be open)
pnpm dev                      # http://localhost:3000
```

First run on a new machine also needs the tables:
```sh
pnpm --filter "@groovelog/db" exec drizzle-kit push --force
```
(`pnpm db:push` stops at an interactive prompt that fails in non-interactive shells; `--force` skips it.)

The local database is **separate from production**. The owner's real account and entries only exist on Neon. To test with real data, point `DATABASE_URL` at a Neon dev branch (never at production for writes).

### Gotchas learned the hard way
- **Docker on Windows:** Docker Desktop installs per-user to `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin`. Terminals opened before install can't find `docker` until VS Code is fully restarted. Quick fix in a terminal: `$env:Path += ";$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin"`.
- **If Postgres or Redis is down, things fail confusingly.** Login returns HTTP 500. Redis is created with `maxRetriesPerRequest: null`, so anything that touches it **hangs** instead of erroring. The landing page loader deliberately avoids the Redis-backed Spotify client and uses direct fetch + Next `unstable_cache` with timeouts.
- **Spotify API limits:** client-credentials works for search, `/albums/{id}` and `/albums?ids=` (batch of 20). `/browse/new-releases` returns **403** for this app, so don't build features on it. Spotify user OAuth is stuck in development mode (5 allow-listed users); extended quota needs a registered organisation with 250k+ MAU. Treat "connect your Spotify" as not available.
- **Spotify search has a hard rate limit, shared by local dev and the live site.** On 2026-12-24 a burst of local testing got search blocked for about 10 hours, on groovelog.live too (album pages kept working). Never fire off many searches at once, and don't loop over searches in tests; use cached queries. After a 429, `lib/spotify.ts` stores `spotify:blocked:search` (or `:other`) in Redis for the `Retry-After` time and doesn't ask again until then. Search falls back to `lib/local-search.ts` (our catalog plus the hand-picked list) and returns `limited: true`, which the page mentions.
- **Production build check before pushing:** stop the dev server first (both use `apps/web/.next`), load `.env.local` into the shell, then `pnpm build` in `apps/web` (about 75 seconds). A push to `main` takes about two minutes to go live.
- **Going live, once the owner says yes:** stop the dev server and tell them localhost is off; build; test the built site with `node node_modules/next/dist/bin/next start -p 3000` in `apps/web`; commit; `git push origin HEAD:main`; wait for the deployment to succeed (`https://api.github.com/repos/owenmacey/groovelog/deployments?sha=<commit>&environment=Production`, then its `statuses_url`); check pages on https://www.groovelog.live; start the dev server again. The built site can't send email locally, and sign-up there needs `TURNSTILE_SECRET_KEY` set to Cloudflare's always-pass test key.
- **Testing emails locally:** with no `RESEND_API_KEY`, the dev server prints the whole email, link included, in its terminal.
- **Logged-in screenshots:** sign in with a POST to `/api/auth/sign-in/email`, then set the returned cookies in headless Chrome over raw CDP (Node's built-in `WebSocket` is enough; no puppeteer needed).
- **Typecheck:** run from `apps/web`: `node node_modules/typescript/bin/tsc --noEmit -p .` (`npx tsc` fails with a module path error here). `pnpm typecheck` runs it across packages via turbo.
- **Dev server errors like `Cannot read properties of undefined (reading 'call')`**, or a 500 on every page about exporting `metadata` from a client file, after many edits are a stale webpack cache: stop the server, delete `apps/web/.next`, restart.
- **Git:** this shell has no git identity configured. Commit with `git -c user.name="Owen Macey" -c user.email="118318904+JustDiggs@users.noreply.github.com" commit …` (the identity on existing commits) rather than changing config. Commit and push only when the owner asks. Never commit `.env*` or `.claude/skills/`.
- The `server-only` package isn't installed; don't import it.

---

## Design direction (decided with the owner, Dec 2026)

The full rules are in `PRODUCT.md` (what we say) and `DESIGN.md` (how it looks). The essentials, plus feedback the owner gave during Phase 1:

- **Look: "the usual".** A dark, warm, confident music-site look at the craft level of Letterboxd, AOTY or Musicboard, with the existing palette (near-black `--bg-base #0D0C0A`, warm off-white text, gold accent `accent-gold`). Keep the owner's logo `apps/web/public/logo.png`.
- **Fonts:** Bricolage Grotesque (`font-display`), Schibsted Grotesk (`font-body`, the default) and Fragment Mono (`font-mono`, data only), on every page. Loaded once in `apps/web/lib/fonts.ts` and put on `<html>`, **self-hosted** with `next/font/local` from `apps/web/assets/fonts/web/` (variable woff2, latin subset). Don't go back to `next/font/google` or a Google Fonts `@import`: a bad Google Fonts response failed a Vercel build (Dec 2026), and the Privacy Policy doesn't list Google.
- **Personality comes from real people and their real opinions**, plus real album art. Not from slogans, effects or illustrations.
- **The owner dislikes:** slogan or tagline copy; slick startup polish (gradients, glows, everything rounded, default startup fonts); handwritten or scrapbook styling; loud abstract poster styling; anything that "looks AI-made".
- **Wording:** never say "diary" to visitors. Say **"log"** ("Start your log", "A log, not a feed."). Plain, human sentences.
- **How to work with the owner on visuals:** make focused, incremental changes they can react to. They rejected a sweeping rework of the landing page (giant full-width statement headline, rearranged sections) and asked for the previous version back; small targeted tweaks landed well. Show screenshots at desktop (1440×900) and phone (390×844) before calling something done. When copy is a judgment call, offer two or three options rather than committing to one.
- The Impeccable skill (`/impeccable`) is available for design work; its `shot` script takes screenshots: `.claude/skills/impeccable/scripts/impeccable shot http://localhost:3000/<path> --viewport 1440x900,390x844 --out <dir>`.

---

## Redesign plan and status

**Everything described below is finished and live** (last checked 30 Dec 2026): all five phases, comments, reports, bans, Activity, favourite songs, top five tracks, forgot password, song snippets, the scrolling feed with commenting in place, and confirming an email. Nothing is half-built. Start new work on a new branch off an up-to-date `main`. Pushing to `main` deploys to production, so always ask first. What's still open is under "Known issues and loose ends".

### Phase 1: landing page and public pages (DONE)
Commits `80a802c` and `166aab9`.
- **Landing (`app/page.tsx`):**
  - **Hero:** a full-bleed wall of real album covers (`components/landing/CoverWall.tsx`). Albums people have logged come first, then 65 curated acclaimed albums (`CURATED_COVERS` in `lib/landing.ts`, stored title/artist/cover so the wall never depends on a live Spotify call; it used to come back half empty on Vercel). The wall is always exactly 72 covers, repeating if needed. On the landing page its 9 rows of 12 drift slowly (about 9px a second, with gaps between rows) in alternating directions (`moving` prop, `.wall-track` in `globals.css`), never pause on hover (the owner had that removed, 31 Dec 2026; the images are plain `<img>` with three sizes, not `next/image`, which more than doubled the time to first text on phones) and stand still under `prefers-reduced-motion` (Windows "Animation effects" off counts as reduced motion, which is why it can look still on the owner's PC). Headline "Rate every album you've ever had an opinion about.", with "Start your log" and "Log in" buttons. The headline sits a little above the vertical middle.
  - **"Rate the album. Then rate every track on it.":** shows the best real published entry (overall rating plus at least 3 track ratings, preferring one with a review), or a local-only "have a go" sheet on Blonde when none exists (`components/landing/EntrySheet.tsx`).
  - **Then:** "A log, not a feed." (that member's 6 latest entries, shown when there are at least 3), "Lately on Groovelog" (up to 3 reviews from other members, shown when there are at least 2), the closing call to action, and a footer crediting Spotify.
- **Public pages:** profiles, entries, albums, tracks, artists and search are open to logged-out visitors. Album pages show "Log in to log this album" to visitors.
- **Navbar:** solid background, album search box on wide screens (a search icon on narrow ones; hidden on `/search`). Members-only links only show when logged in.
- **Auth:**
  - **Layout and form:** split layout with the cover wall, and the landing fonts. Sign-up asks for email, username and password only; display name is set later in settings.
  - **After login, sign-up or logout:** a full page load (`window.location.assign`), so the session shows without a refresh. New accounts are signed in automatically.
  - **Safety and errors:** `?from=` is validated by `lib/redirect.ts` (same-site paths only). Errors come from `lib/sign-in.ts`; a server failure is no longer shown as "wrong password".

### Phase 2: onboarding, invites and share card (DONE, live)
The first-run flow from `PRODUCT.md`: **create account → music preferences → wall of albums → click one you've heard and rate it track by track → it becomes your first log entry.**
- **Route:** `app/welcome/page.tsx` (members only, added to `middleware.ts`). Sign-up now redirects there (`RegisterForm.tsx`). Three steps with a gold progress line in the header and a sticky bottom bar (`StepFooter`) showing picks, Back, Skip and Continue. Components in `components/onboarding/`: `WelcomeFlow` (state for all steps), `ArtistStep`, `GenreStep`, `WallStep`, `AlbumSheet`.
- **Step 1, artists:** a wall of 48 hand-picked well-known artists (photo plus name; tap to pick, gold frame and check) plus a search box whose results appear as tiles above the wall. Artists picked from search go to the front of the wall. The list is in `apps/web/lib/onboarding.ts`, resolved by **plain-name** Spotify artist search (the `artist:"…"` filter surfaces same-name lookalike profiles with no photo) and cached a day.
- **Step 2, genres:** 24 genre tiles, each shown with one reference album's cover (`ONBOARDING_GENRES` in `packages/validators/src/onboarding.ts`, shared with the API), plus a text box for your own genres. Max 12.
- **API:** `packages/api/src/routers/onboarding.ts`: `status`, `savePreferences` (artists, genres, or both; nothing = skipped), `getWall` (Redis-cached 1h per user + prefs version; key is versioned, bump it when the wall logic changes), `complete`. 
- **Table:** `user_music_preferences` (source artists|skipped, artist Spotify IDs, genres, `completedAt`). Pushed locally, and created on Neon production on 2026-12-23.
- **Wall:** picked artists' albums, from Spotify **album search `artist:"Name"`** (popularity-ranked; the artist-albums endpoint is newest-first, `/artists/{id}/top-tracks` returns 403, `limit` above 10 returns 400), woven two-to-one with genre albums. Genre albums = the tile's reference album, then `genre:` artist search (now empty for most genres), then plain-text album search with playlist-style uploads filtered out. Live/remix/compilation/disc-N releases are dropped. Apostrophes break fielded searches, so they're stripped. A short wall is topped up with the curated list, and the page says what it was built from.
- **Sheet:** opens over the wall; tracklist with `HalfStarRating` per track and a separate overall rating, optional review. Ratings stay local until "Save to my log" (`getOrCreateDraft` → `rateTrack` ×N → `updateDraft` → `publish`), so opening an album never leaves a stray draft. `getWall` also returns what they've already logged, so the wall marks those and opening one doesn't offer a blank form over the old entry. "Save as draft" does the same without publishing; albums with a draft say so on the wall and reopen with what was saved. `TrackRows`/`ScoreBlock`/`average` are exported from `components/landing/EntrySheet.tsx` for this.
- **Invites and finding friends** (same branch):
  - `/join/<username>` (`app/(auth)/join/[username]`, public) shows who invited you and their latest four entries. "Start your log" goes to `/register?invite=<username>`. `auth.register` takes `invitedBy` and creates follows in both directions; a failure there is logged and doesn't block sign-up.
  - `/invite` (members only, "Invite" in the navbar) has your link (Copy, Share) and a people search built on `user.search` with `FollowButton`.
  - Onboarding has a fourth step, `InviteStep`: your link, Share, and a preview of the message (`INVITE_MESSAGE` in `InviteLinkBox.tsx`, also used as the share-sheet text). Every way out of steps 1–3 ("Skip for now", "Done", "Next: invite friends") leads there, and its Back returns to the step you came from.
  - Phone-contacts import was discussed and deliberately skipped.
- **Existing members** (Dec 2026): `/feed` sends anyone with no `user_music_preferences` row to `/welcome?returning`, which ends back at the feed. "Skip for now" saves a row straight away, so they aren't asked again. `/welcome?restart` reopens the flow with saved picks filled in, and skipping a step keeps them; it's linked from Settings and Browse.
- **Share card:** `app/api/card/[entryId]/route.tsx` draws a 1080×1350 PNG of a published entry (cover, overall rating, track average, every track on the album, "Logged by", profile URL). The tracklist adapts to length: up to 10 tracks get a row each with stars, 11–20 go in two columns with number scores, more become one bar per track with the favourites named. The cover shrinks (520 down to 360) to make room. Unrated tracks show a dash or an empty slot; gold marks the top-rated tracks only when three or fewer share the top score. `?download=1` makes the browser download it. It is drawn with `satori` + `@resvg/resvg-js`, not `next/og`, whose ImageResponse breaks on Windows in the Node runtime. Fonts are TTFs in `apps/web/assets/fonts`, shipped via `outputFileTracingIncludes` in `next.config.js`. `components/share/ShareCardDialog.tsx` previews the card with Share (Web Share with files, where supported), Download and Copy link. It appears on the entry page and after saving in onboarding. The URL on the card uses the `NEXT_PUBLIC_APP_URL` host. Not yet checked on Vercel. On iPhones Download goes to Files; a "Save to Photos" button that opened the share sheet was tried and the owner asked for Download back.
- **Local testing:** demo account `demo@groovelog.local` / `demopass123` (local DB only). `/welcome?restart` reopens onboarding for an account that already finished it.
- Tested end to end locally: artist wall + search, genres + custom genre, skip both steps, save → published entry + feed event, desktop and phone.
- **Last.fm import: removed** (Dec 2026, the owner decided against it because the API isn't free for this use). The `lastfm_username`/`lastfm_period` columns are still in `user_music_preferences` (always null) so the live table needed no migration. Don't re-add Last.fm without asking.
- **Sign-up checks:** the register form has a Cloudflare Turnstile robot check (`components/auth/Turnstile.tsx`, verified server-side in `packages/api/src/lib/turnstile.ts` from `auth.register`) and a required "I agree to the Terms of Service and Privacy Policy" checkbox (`acceptTerms: true` in `registerSchema`). Env: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. Without them, local dev uses Cloudflare's always-pass test keys; in production sign-up refuses to run. Better Auth's own `/api/auth/sign-up/email` and Spotify sign-up are disabled (`disableSignUp`) so nothing can skip these checks; accounts are only created by `auth.register`.
- **Legal pages:** `/terms` and `/privacy` (`app/(app)/terms`, `app/(app)/privacy`, shared `components/legal/LegalPage.tsx`). Plain-language drafts written from what the app really does; the owner should review them. Contact address and "last updated" date live in `apps/web/lib/legal.ts`. Update the pages when data handling changes (new processors, analytics, emails).
- **Testing tip:** `impeccable shot` can't log in. Driving headless Chrome with `puppeteer-core` works, but use raw CDP `Runtime.evaluate` rather than puppeteer's `page.evaluate`/`::-p-text`, which stall against the installed Chrome.

### Phase 3: log, profile and entry pages (DONE)
- **Entry page** (`app/(app)/entry/[id]`): large cover (sticky on desktop), overall rating beside the track average, review, and every track on the album including "Not rated" ones (`entry.getEntry` returns `tracks`). The owner wants the "← Back" link kept.
- **Track graph** (`components/entry/TrackBars.tsx`): one upright bar per track in album order. Hidden until at least 3 tracks and half the album are rated (`hasShape`). Bright gold marks favourites only when three or fewer tracks share the top score (`favouriteScore`). Always label it "Rating for each track"; the owner wants graphs to be clear to a first-time visitor.
- **Profile** (`app/(app)/user/[username]`, `components/profile/`), one thing at a time because the owner found side-by-side sections overwhelming: header, four big top-rated covers (needs 5+ rated albums), then top-rated tracks (10+ ratings) beside "How X rates tracks" (20+ ratings; sideways bars, so it isn't confused with the track graph), then the log grouped by month.
- **Data:** `entry.listUserEntries` is the log (ordered by `listenedAt`, else `publishedAt`; offset cursor); `entry.getTopRated` returns top albums, top tracks and the rating spread.
- **Top five tracks** (`user_top_tracks`, `TopTracksPicker`): members can pick the five songs on their profile, from songs they've rated in a published entry. Highest-rated songs fill empty spots, and with no picks the list is automatic. Picks are sage green with "Top 5" on the entry page.
- **Favourite song** (`album_entries.favourite_track_id`, `FavouriteSelect`): one optional pick per entry, any song on the album, rated or not. It takes the gold title on the entry page and share card and replaces "Top track" in the feed. With no pick, the top-rated tracks are used as before.
- **Rules to keep:** anything returning someone's user row must use `publicUserColumns` (`packages/api/src/lib/public-user.ts`), because the full row holds their email. Look usernames up with `usernameIs` (`lib/username.ts`), not `ilike`, which treats `_` as a wildcard. Format every date with `formatDay` (`apps/web/lib/utils.ts`), passing the zone from `useTimeZone` for moments such as `publishedAt`; otherwise `listenedAt` shows a day early in the Americas, or the server and browser disagree.
- The local demo account has made-up entries (ids `demo_*`) for testing.

### Phase 4: album, song, artist pages, browse and the feed (DONE, live)
- **Ratings:** averages come from published entries only (`packages/api/src/lib/community.ts`): album scores from `album_entries.overall_rating`, song scores from `ratings` attached to a published entry.
- **Album page** (`app/(app)/album/[id]`): community rating beside yours, members' ratings and reviews with Like buttons (reviews first, then most liked), tracklist with averages. `/album/<id>?log=1` opens the editor straight away. The editor (`components/entry/EntryEditor.tsx`) saves as you go, one save at a time, and deletes a draft that was opened and left empty. Publishing needs an overall rating.
- **Song and artist pages:** songs show who rated them and link to the album for rating. Artist pages split albums from singles and EPs.
- **Browse** (`app/(app)/search`): the owner finds an empty search box makes people go blank, so the page opens on a full-width wall of covers: For you, A bit of everything, Logged by members (12+ albums), and 24 genres, with Shuffle. All choices live in the URL so Back restores them. Typing shows albums, artists, songs and people together from one Spotify request (`catalog.searchAll`).
- **The hand-picked list** is `packages/validators/src/discover-data.json` (562 albums, 48 artists), read through `@groovelog/validators/discover`. It isn't in the package's main export, so it stays out of pages that don't need it.
- **Personal walls** (`onboarding.getMyWall` and `getWall`): one search per artist, cached for a month and shared between members, at most 10 new lookups per wall. Genres come from the hand-picked list.
- **Navbar search** (`components/layout/NavSearch.tsx`): shows eight covers on click and matches while typing, with arrow keys, Enter and Escape.
- **Feed** (`feed.list`, `components/feed/`): reads entries directly, not `feed_events` (still written, no longer read). One centred column on every screen, made to scroll like Instagram (owner's request, 30 Dec 2026); the shared pieces are in `PostParts.tsx`. The owner disliked mixed cover sizes ("not cohesive"). Tap a cover to open the entry, double-tap to like it (never unlikes). Three or more albums rated without a review, with no break over six hours, share one post (`FeedGroup`), best first, up to 12: a full-size swipe-through with small covers underneath, where like, comment and share act on the album showing. The comment button opens the comments under the post (`components/entry/Comments.tsx` with `inFeed`, the same component as the entry page); the cursor goes straight into the box (it must happen during the tap, or iPhones show no keyboard), while "Read all comments" opens them without it; swiping to another album closes them. While they're closed, a post shows one comment (`topComment`): the most liked, or the newest on a tie, never a reply. The owner's rule: an album mustn't get less interaction because it was logged with others. Following leaves out your own entries, and carries on into "More from everyone" when it runs out.
- **Likes** (`components/entry/LikeButton.tsx`, logic in `useLike.ts`) should be easy to find anywhere a review is shown.

### Comments, reports, bans and Activity (DONE, live)
- **Comments** (`routers/comment.ts`, `lib/comments.ts`, `components/entry/Comments.tsx`): on published entries, one level of replies (answering a reply joins the same thread). 500 characters, no links, word filter, 5 in 10 minutes and 50 a day. Authors edit and delete their own; entry owners delete any on their entry. A deleted comment with replies keeps its place with its words erased.
- **Anything that counts or lists comments must skip `hidden_at` and `deleted_at` rows.**
- **Reports:** one report hides a comment (10 reports a day each) until the owner decides on `/reports` (Keep, Delete, Delete and ban). A kept comment can't be hidden again unless it's edited. A reported comment its author deletes stays on `/reports` until cleared.
- **Account reports** (`user_reports`, `user.report`, `ReportAccount.tsx`): a reason and an optional note, 10 accounts a day. Nothing is hidden and the person isn't told; the owner clears or bans on `/reports`. A ban leaves their name, photo and bio up.
- **Deleting someone else's account** (`moderation.deleteAccount`, `DeleteAccountAsOwner.tsx`): the owner sees "Delete account" beside "Report" on profiles (Report is still how they reach Ban), and has to type the username. It uses the same `lib/delete-account.ts` as Settings.
- **The owner** is `users.is_admin`, set by hand in the database for `maceyballer`. Never decide it from the username, which can change hands.
- **Bans** are `users.banned_at`. Anything that creates or changes public content must use `postingProcedure` (`trpc.ts`), not `protectedProcedure`; deleting your own things stays allowed.
- **Activity** (`routers/activity.ts`, `/activity`, the bell in the navbar): read straight from likes, comments and follows, so nothing is stored twice. `users.activity_seen_at` decides what is new. The dots are red (owner's choice).
- **Rating stars:** `RatingInput` is for choosing a rating (whole strip is one slider, tap or slide), `HalfStarRating` only shows one.
- **Changing the live database:** the comment tables, the new `users` columns and the owner's `is_admin` were added to Neon on 2026-12-25. For later schema changes, update Neon before deploying (with the owner's yes): full-row `users` queries, including login, fail if a column is missing.
- The Terms and Privacy pages describe all of this; keep them in step.

### Phase 5: settings, auth polish and the design system (DONE, live)
- **Settings** (`app/(app)/settings`) is the one place to edit a profile; "Edit profile" links to it.
- **Deleting an account** (`auth.deleteAccount`, `lib/delete-account.ts`): asks for the password, five tries per 15 minutes, open to banned members, refused for `is_admin`. Foreign keys cascade from `users`; the code covers the rest (photo file, names in others' `followed` feed events, empty comment placeholders). **A new table holding member data needs a cascading `user_id`, or a line there.**
- **Forgot password** (`lib/password-reset.ts`, `lib/email.ts`, `/forgot-password`, `/reset-password`): our own, not Better Auth's. Links are stored hashed in `verifications`, last an hour, work once, and using one logs the member out everywhere. Email goes through Resend (`RESEND_API_KEY`; sends from mail.groovelog.live, whose DNS records are at Namecheap). Without the key, local dev prints the email in the terminal and production says it didn't send. The owner reset their own password on the live site with it. The domain's Mail Settings at Namecheap must stay on "Custom MX" (the `send.mail` record); Namecheap's email forwarding is off, and nobody used it.
- **Confirming an email** (`lib/confirm-email.ts`, `/confirm-email`, `ConfirmEmailNote.tsx` in the feed): sign-up sends one link, which lasts a week and belongs to that one address. Nothing is locked until it's pressed; the feed shows one line (the owner wants it no taller) with "Resend", "Fix address" (password needed, only while unconfirmed) and an X that closes it until the site is next opened. Our emails land in junk for now: the SPF, DKIM and DMARC records are right (checked 30 Dec 2026), the domain is just new to sending, so on-screen messages mention the junk folder. Members from before this see the note but were never emailed. The page waits for a button press because mail scanners open links. Resetting a password by email also confirms the address. Five of these emails per account a day; Resend's free plan allows 100 a day for the whole site, and sign-up still works when an email can't be sent.
- **Profile photos** must be our own uploads (`isUploadedAvatar`). The old file is deleted when a photo is changed or removed. No Blob token locally, so test photos on the live site.
- `/login?expired=1` is reachable with a session cookie, for cookies whose session no longer exists.

- **Drafts** and the followers pop-up are redesigned; the old fonts, the `.landing` class and the per-page font wrappers are gone.
- `DESIGN.md` was written from the code. Keep the two in step.

---

### Song snippets (DONE, live)
- In the album editor and the welcome flow's album sheet, each song has a play button (`components/entry/SongButton.tsx`, the icon and the title together, so it's easy to tap) that opens one Spotify embedded player in the bottom bar (`components/entry/SnippetPlayer.tsx`, `lib/spotify-player.ts`). Nothing loads from Spotify until someone presses play; the Privacy page says so, so keep it that way.
- The player's look, and its "Get Spotify" message after a preview, are Spotify's and can't be restyled.

### Listen later (built 31 Dec 2026)
- A private list of albums to hear (`listen_later`, `routers/listen-later.ts`, `/listen-later`, `components/catalog/ListenLaterButton.tsx`). **The owner wants it private:** never show or count it for anyone else.
- `entry.publish` takes the album off. Albums already in someone's log can't be saved.
- `lib/ensure-album.ts` loads an album and its songs into our database when we don't have it; starting a draft uses it too.

### Visitor counts (31 Dec 2026)
- Vercel Web Analytics, no cookies (`components/layout/VisitorCounts.tsx`, in the root layout). It has to be switched on in the Vercel dashboard, and needs a deployment after that. The free plan covers 50,000 events a month and shows the last month.
- **Everything after the "?" is removed before sending**, except `ref` and `utm_*`, because it can hold password-reset codes, invite names or search words. A new page with something private in its path needs a line there too. Nothing is sent from localhost, previews or `/reports`.
- For social posts, add `?ref=reddit` or similar to the link. The Privacy page describes all this.

### Being found by search engines and AI
- **Album, entry and profile pages load their data on the server** (`lib/server-trpc.tsx`), so the words are in the HTML; AI crawlers don't run JavaScript and used to see only the menu. It waits 3 seconds at most, then leaves the rest to the browser. Song, artist and Browse pages still load in the browser. Never prefetch `auth.me`: it holds the member's email.
- **The address is www.groovelog.live** (the bare one forwards to it). Use `SITE_URL` (`lib/site.ts`) for canonical links and the sitemap.
- `app/sitemap.ts` lists published entries, their albums and members, rebuilt hourly. `public/llms.txt` describes the site for AI tools; keep it true. It's a nice-to-have: 2026 studies found AI crawlers rarely read it.

### The MusicBrainz backup (built 31 Dec 2026, switched off)
The owner chose to stay on Spotify for now, with a way out ready in case Spotify cuts the site off.
- **The switch** is `NEXT_PUBLIC_MUSIC_SOURCE=musicbrainz` (set it, then redeploy). Without it everything uses Spotify as before. Always get the client from `getMusicClient` (`packages/api/src/lib/music-source.ts`), never `getSpotifyClient`.
- **`lib/musicbrainz.ts`** answers in Spotify's shape. An album we already have keeps its id, so its address, ratings and reviews carry on; new ones get MusicBrainz's longer id in the `spotifyId` column, and have no Spotify link or song previews (`isSpotifyId`). Covers come from the Cover Art Archive, and search is ordered by ListenBrainz play counts. There are no artist photos.
- **Matching our albums:** `pnpm --filter @groovelog/api match-musicbrainz` only looks; `--write` fills the `mbid` columns, which members never see; `--replace` also swaps Spotify's titles, covers and photos, and is only for the day we leave. It uses `DATABASE_URL`, so check the host it prints. The hand-picked 562 already have their ids in `discover-data.json`.
- **On the day:** run `--write` then `--replace` on the live database (owner's yes first), set the switch, redeploy, then change the footer credit, `llms.txt` and the Privacy page. Albums the script couldn't match keep Spotify's details and need doing by hand, as do the artist photos in the hand-picked list and the `getSpotifyToken` loader in `lib/landing.ts`.
- **Known weakness:** MusicBrainz allows one request a second and its search was refusing most requests for minutes at a time on 31 Dec 2026. Search then falls back to albums we already have. If we ever switch for good, keep our own copy of their album list to search instead.

### Decided against
- **Private or followers-only posts** (29 Dec 2026): built, then the owner changed their mind before it went live. Don't add them without asking.

## Known issues and loose ends
- **Spotify's new terms apply from 7 January 2027** (checked 29 Dec 2026). The app is on their free "Personal" tier: non-commercial, up to five Spotify users. "Business" needs a registered business and approval, with no minimum size any more. Their rules also want a link back beside covers and details (`SpotifyLink`, on album, song, artist and entry pages) and limit storing their data permanently, which our catalog tables do. Storing their data for good is banned on Business too. The owner knows the risk and decided (31 Dec 2026) to stay on Spotify with the MusicBrainz backup ready. Settle this before any app store work, ads or charging money. Their API no longer returns song previews (`preview_url` is always empty); their embedded player still plays them.
- **Vercel settings:** both Turnstile keys and `RESEND_API_KEY` are set for Production, and `BLOB_READ_WRITE_TOKEN` is no longer there (Blob uses OIDC). Not confirmed: an avatar upload on the live site since then, and the owner's review of the Terms and Privacy pages.
- The share card and invite flow haven't been checked on the live site yet.
- **Our emails land in junk** (30 Dec 2026). Both kinds arrive and work on the live site. The owner is marking them Not Junk, adding noreply@mail.groovelog.live to contacts and may ask friends to do the same. If it's still happening in mid-January 2027, ask which email service it is and look deeper. Don't switch domain or send bursts of test emails.
- **Slow first load after a quiet spell:** the live feed once took about 2.4 seconds after six idle minutes, then under 0.2. Cause not confirmed; the likely ones are the Neon database going to sleep or Vercel starting cold. Measure it again after a real idle spell before paying for anything. Keeping Neon awake was estimated at about US$19 a month on its Launch plan; the owner's plan is unknown.
- **On a real iPhone:** the comment button bringing up the keyboard is confirmed. Swiping, double-tap to like and song snippets haven't been confirmed there.
- Vercel build logs warn that `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` aren't in `turbo.json` `globalEnv`. Harmless at runtime; add them to silence it.
- The landing page's real-entry, log and reviews sections have only been seen with an empty local database. Check them against production data on a Vercel preview of the branch.
- Git shows LF/CRLF warnings on some files. Harmless.
