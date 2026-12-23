# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: newcomers arriving from social.** Logged-out music fans who land on groovelog.live from a Reddit thread (r/indieheads, r/albumoftheday) or a TikTok video. They already care a lot about albums, probably already rank and argue about them, and may have tried RateYourMusic, AOTY, Musicboard or Letterboxd. They give the site a few seconds to show it's worth signing up for, then a first session to prove it's worth coming back to.

**Secondary: existing loggers.** People already logging albums, who come back to log, rate, review, read their feed and tend their profile. The overhaul must not break their loop, but the first-visit experience is the priority.

They want to:
- Keep a personal record of albums they've heard and what they thought
- See what people with great taste are listening to
- Build a public profile that reflects their musical identity
- Rate with nuance (half-star ratings, not just thumbs)

## Product Purpose

Groovelog is a music rating and social platform ("Letterboxd for music"). Users log albums, write reviews, track their listening in a diary, and follow listeners whose taste they trust.

The overhaul exists because the current experience feels stale and reads as AI-generated. The landing page shows only the name, a tagline and log-in buttons. Success means a newcomer from social understands within seconds what makes Groovelog different, wants to sign up, and logs their first album in the first session.

Live at **groovelog.live**.

## Positioning

**Lead claim: your diary is a portrait of you as a listener.** Every album you log, rate and review builds a public musical identity: the diary, the profile, the stats.

**Wording (owner, Dec 2026):** never say "diary" in anything a visitor sees; say "log" ("Start your log", "A log, not a feed."). "Diary" in this file is internal shorthand only.

**Second claim: track-by-track ratings.** Rate every song on an album, not just the album as a whole. Groovelog's entry model supports per-track ratings (see `apps/web/components/entry/TrackRatingsList.tsx`), and this is a concrete mechanism to show off.

Open: how strongly the social "follow taste you trust" angle should feature next to these two.

## Operating Context

- Growth runs through social: a 90-day content plan targeting r/indieheads and r/albumoftheday, plus a TikTok format that rates a notable album released on that calendar date in history. Landing visitors are mostly cold traffic from those posts.
- Album metadata (cover art, artist, release info, track listing) comes from the Spotify Web API, so real album artwork is available on every album, entry and feed surface.

## Capabilities and Constraints

**Core features (confirmed, in the codebase):**
- **Album entries:** one draft/publish model. Log an album, optionally write a review, give it an overall half-star rating, rate individual tracks (the overall rating is the listener's own verdict and stays separate from the track ratings, never just their average; the track average can be shown beside it), publish to your profile and the feed. Drafts auto-save.
- **Listening diary:** a chronological, browsable, filterable log of everything a user has listened to and rated.
- **Social feed:** entries from people you follow, with album covers, ratings and short reviews. Likes on entries.
- **Followers / following:** follow users whose taste you trust.
- **Albums discovery page (`/search`):** Popular on Groovelog (most-logged albums), Recently Logged (live strip with cover, artist, rating and the logger's handle), and live search that replaces the discovery UI while typing. Browse by Decade is planned.
- **Album, artist and track pages**, backed by Spotify data.
- **Profile:** avatar (Vercel Blob), username (changeable every 90 days), display name, bio, stats. The first 100 members get a "First 100 members" (Day One) badge.
- **Landing page featured reviews:** the three most-liked published entries (`entry.getFeaturedEntries`).

**Stack (existing):** Next.js 14 App Router, tRPC v11, PostgreSQL on Neon with Drizzle, Better Auth, Upstash Redis, BullMQ, Vercel Blob, Spotify Web API, deployed on Vercel. pnpm and Turborepo monorepo; the web app is `apps/web` (Tailwind, lucide-react, sonner).

**Roadmap:** decade browsing and ratings in Recently Logged now. Phase 2: Crates (curated lists), taste compatibility scores, year-in-review stats. A Groovelog Pro subscription is being considered (undecided).

## Brand Commitments

- **Name:** Groovelog.
- **Logo (keep):** `apps/web/public/logo.png`, made by the owner. A white outlined speech bubble around a record with a gold centre label, above five gold stars. Gold is part of the mark.
- **Look (decided Dec 2026):** the familiar music-rating-site look, played straight and done at the craft level of Letterboxd, Album of the Year and Musicboard. Dark, album covers lead, gold accent from the logo. The owner looked at four rounds of alternatives (record sleeve, mixtape, record store, now-playing, taste card, wall of takes, and others) and chose convention. The onboarding "wall of covers you click to rate" is the signature moment.
- **Owner's dislikes (binding):** slogan-style copy ("Rate albums. Share your taste."); slick, generic startup polish (soft gradients, glows, everything rounded, default startup fonts); handwriting/scrapbook styling; loud, abstract poster styling. Copy should sound like a person who loves music, not a tagline.
- **Product character (from the existing product doc):** for people who take music seriously. Album artwork leads.

## Evidence on Hand

- **Community content is close to zero (confirmed Dec 2026):** the only active account is essentially the owner's. Surfaces must not depend on a supply of community reviews, diaries or activity, and must never fill that gap with fabricated users, takes or counts. Community-led sections (featured reviews, recently logged, popular) appear only when real activity exists, with a designed state for when it doesn't.
- The owner's own diary, plus a few other members' published ratings and reviews, may be featured on the landing page as real examples (approved by the owner, Dec 2026). Only use entries that are actually published; never pad them out.
- Real album artwork, metadata and tracklists via Spotify for any album: the one rich, unlimited, honest source of content.
- The First 100 members badge exists. Don't state a member count.
- No testimonials, press, user counts or usage statistics are on hand. Do not invent any.

## Product Principles

1. **Show, don't announce.** The product is the pitch. The first-run path (decided Dec 2026) is: landing page → create account → pick a few music preferences (artists/genres) → a wall of albums built from those preferences → click one you've heard and rate it track by track → it becomes your first diary entry. Public profiles, diaries, reviews, album and track pages are readable without logging in. Logging, rating, liking and following need an account.
2. **Your taste is the hero.** The diary and profile are a listener's identity. Every surface should make what you log feel like it adds up to something you'd want to show off.
3. **Nuance beats noise.** Half-stars, track-by-track ratings and written reviews are what set Groovelog apart from thumbs-up apps. Make them visible and satisfying to use, never buried.
4. **First session, first log.** The path from arriving to logging a first album should be short, obvious and rewarding.
5. **Artwork first.** Album covers carry the visual weight; the interface supports them and never competes with them.
