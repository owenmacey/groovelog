---
name: Groovelog
description: Dark, warm and led by album covers. For people who take albums seriously.
colors:
  bg-base: "#0D0C0A"
  bg-surface: "#161512"
  bg-elevated: "#1E1C18"
  border-default: "rgba(255, 248, 230, 0.08)"
  border-strong: "rgba(255, 248, 230, 0.16)"
  text-primary: "#F5EFE0"
  text-secondary: "#9E9680"
  text-tertiary: "#7D7763"
  text-inverse: "#0D0C0A"
  accent-gold: "#D6A040"
  accent-gold-dim: "#9A7130"
  accent-amber: "#E8853A"
  accent-sage: "#6B8F71"
  error: "#C0442A"
  error-text: "#E8705A"
  new-dot: "#F0443A"
typography:
  hero:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 6.2vw, 5.25rem)"
    fontWeight: 800
    lineHeight: 0.94
    letterSpacing: "-0.035em"
  page-title:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  section-title:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Schibsted Grotesk, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
  data:
    fontFamily: "Fragment Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  none: "0"
  sm: "4px"
  full: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.accent-gold}"
    textColor: "{colors.text-inverse}"
    rounded: "{rounded.sm}"
    height: "2.75rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-amber}"
  button-secondary:
    backgroundColor: "{colors.bg-elevated}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    height: "2.75rem"
  button-danger:
    backgroundColor: "{colors.error}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    height: "2.75rem"
  filter-selected:
    backgroundColor: "{colors.text-primary}"
    textColor: "{colors.text-inverse}"
    rounded: "{rounded.sm}"
  input:
    backgroundColor: "{colors.bg-elevated}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    height: "2.75rem"
---

# Design System: Groovelog

Written from the live site on 25 December 2026. When this file and the code disagree, check the code: colours are in `apps/web/app/globals.css`, fonts in `apps/web/lib/fonts.ts`. `PRODUCT.md` says who the site is for and what it promises.

## Overview

Groovelog looks like a music-rating site, on purpose, made with the care of Letterboxd, Album of the Year or Musicboard. The owner compared many more unusual directions and chose the familiar one.

The page is near-black and warm, and album covers supply the colour. Personality comes from real people's opinions and real artwork, never from slogans, effects or illustrations.

**What leads:**
- **Finding music** (home page, Browse, welcome steps): a wall of covers.
- **Reading what people think** (feed, entries, reviews): the person's name, their rating and their words. The cover supports them.

**Key characteristics:**
- Flat and square-edged, with thin lines between things
- One accent colour, used sparingly
- Big, tight headings over quiet, plain text
- The same frame for every item in a list

## Colors

Warm neutrals and one gold. There is no light theme.

### Primary
- **Gold** (`accent-gold`): the main button on a page, rating stars, favourite songs, your own picks, the focus ring. It comes from the logo.
- **Dim gold** (`accent-gold-dim`): ordinary bars in the track graph, so favourites stand out.
- **Amber** (`accent-amber`): only for hovering over gold.
- **Sage** (`accent-sage`): a song in someone's top five, always with the words "Top 5" or its number beside it. Nothing else.

### Neutral
- **Base, surface, elevated** (`bg-base`, `bg-surface`, `bg-elevated`): the page, a panel on it, then a control or an image still loading.
- **Lines** (`border-default`, `border-strong`): dividers, then hover and emphasis.
- **Cream** (`text-primary`): headings, names and anything to read closely. Also the background of a selected filter.
- **Muted** (`text-secondary`): supporting text. This is the dimmest colour for words people need to read.
- **Faint** (`text-tertiary`): empty stars and small icons, never words. Hint text in boxes uses the muted colour.

### Signals
- **Red** (`error`): the final delete button and the border of a box with a mistake in it.
- **Light red** (`error-text`): error messages. Tailwind's `text-error` gives this one, because the button red is too dark to read as words.
- **New dot** (`new-dot`): the red dot for unseen activity. The owner chose red over gold.

### Named Rules
**The Little Gold Rule.** Gold means "the main action", "a rating" or "you picked this". If everything is gold, nothing is. In the track graph, bright gold marks favourites only when three or fewer tracks share the top score.

## Typography

- **Headings:** Bricolage Grotesque (`font-display`)
- **Everything else:** Schibsted Grotesk (`font-body`, the default)
- **Data only:** Fragment Mono (`font-mono`), for things like dates, step counts and links

All three are hosted on our own site. Don't load fonts from Google.

**The root size is 15px, not 16px**, so `1rem` is 15px and Tailwind's sizes come out slightly smaller than usual.

### Hierarchy
- **Hero:** the home page headline only.
- **Page title:** `text-3xl` on phones, up to `text-5xl` on wide screens. One per page.
- **Section title:** `text-2xl`, or `text-xl` inside panels and Settings.
- **Body:** `text-base` or `text-[15px]`. Reviews go up to `text-xl` on wide screens because they matter most.
- **Label:** `text-sm`, usually medium or semibold.

Headings are tight (`-0.02em` to `-0.035em`). Body text isn't. Keep paragraphs to about 45–60 characters wide.

Text in form fields is 16px on phones. Safari zooms the page in on anything smaller.

## Layout

- **Page width:** `max-w-7xl` for the top bar, home page and Browse, `max-w-6xl` for profiles, entries, albums, songs and artists, `max-w-4xl` for the feed, Drafts and Settings. Listen later is `max-w-6xl`.
- **Side margins:** `px-4`, then `px-6` from 640px.
- **Breakpoints:** Tailwind's defaults. Phones come first. The full top bar appears from 1024px.
- **Lists:** rows separated by lines, not boxes.
- **Walls of covers:** edge to edge, almost touching. 3 across on phones, 5 on tablets, 8 on wide screens.
- **Feed posts:** one centred column (31rem) on every screen: person, big square cover (edge to edge on phones), like/comment/share icons with the Listen later bookmark at the far right, album and rating, then their words. Several albums logged together are one post you swipe through, with small covers underneath to jump between them.
- **Settings:** the name of each section on the left, its controls on the right, stacked on phones.

### Named Rules
**The Same Frame Rule.** Every post in the feed uses the same cover size and order. Mixed sizes were tried and the owner found them messy.

**The Still Navbar Rule.** The top bar is the same on every page. Nothing in it appears, disappears or moves from one page to the next.

**The One Thing Rule.** On profiles and other busy pages, show one thing at a time down the page. Side-by-side sections were overwhelming.

## Elevation & Depth

Flat. Depth comes from the three background shades and thin lines, not shadows. Dialogs sit on a dark, see-through layer (`rgba(13, 12, 10, 0.8)`) with no blur.

The only gradients are the dark fades that keep text readable over the cover wall on the home, login and sign-up pages.

## Shapes

- **Square:** album covers and large panels.
- **4px corners** (`rounded-sm`): buttons, inputs, filters and small panels.
- **Circles:** profile photos and the new dot only.

A few older controls in the top bar still use 8px corners. Use 4px for anything new.

## Components

### Buttons
Solid and plain. 41px tall (`h-11`) where there's room, 38px (`h-10`) in tight rows.
- **Primary:** gold with dark text. One per view, for the main action.
- **Secondary:** elevated background with a thin border, which brightens on hover.
- **Quiet:** muted text that underlines on hover, for Skip, Cancel and Delete in a list.
- **Danger:** red, only for the last step of something that can't be undone.
- **Disabled:** half faded. **Loading:** a small spinner beside the label.

Labels say what happens: "Save profile", "Delete everything", "Keep my account".

### Ratings
Ratings run from half a star to five, in halves.
- `HalfStarRating` shows a rating. `RatingInput` takes one.
- To rate, tap a star or slide along the strip. The whole strip responds, so halves are easy to hit.
- Show the number beside the stars where there's room.
- Keep the overall rating and the track average apart, and label both.

### Track graph
One upright bar per track, in album order (`TrackBars`). Label it "Rating for each track". It stays hidden until at least three tracks and half the album are rated.

### Filters
Small bordered buttons. The selected one is cream with dark text, not gold. On phones the row scrolls sideways.

### Inputs
Elevated background, thin border, label above, help or error text below. Focus shows a gold ring.

### Dialogs
A panel in the middle on wide screens, and one from the bottom on phones. Escape and the area outside both close it. Focus moves into it, and goes back to where it was afterwards.

### Listen later
A bookmark, gold and filled once saved. With words on album and entry pages, on its own in the feed. On Browse covers it shows on hover, and stays on saved ones; phones only see saved ones. It never shows for albums already in your log.

### Like, Comment and Follow
Easy to find wherever a review or person is shown. Like and Comment have an icon and a word, never an icon alone.

### Empty, loading and error states
- **Empty:** say what will appear here and offer the next step. Never fill the gap with invented content.
- **Loading:** a softly pulsing block about the size of what's coming.
- **Error:** what went wrong and what to do, in one plain sentence: "Your drafts didn't load. Try again in a minute."

### Motion
Quick and rare. Colours change in about 150ms. The confirm-your-email line slides open and shut. Covers sweep in when a wall opens, and the home page wall drifts slowly. All of it stops for people who have reduced motion turned on, except simple loading pulses and spinners.

## Do's and Don'ts

### Do:
- **Do** use real album covers, real members and real reviews.
- **Do** write like a person who loves music: short, plain sentences.
- **Do** say "log": "Start your log", "A log, not a feed."
- **Do** label graphs and numbers so a first-time visitor understands them.
- **Do** make things easy to tap: aim for 40px or more.
- **Do** check every change at 1440×900 and 390×844, and that nothing spills sideways at 320px.
- **Do** make small, focused changes the owner can react to.

### Don't:
- **Don't** invent members, reviews, counts or activity.
- **Don't** write slogans or taglines, such as "Rate albums. Share your taste."
- **Don't** say "diary" anywhere a visitor can see it.
- **Don't** use decorative gradients, glows, blurred glass, pill shapes or big rounded corners.
- **Don't** use handwriting, scrapbook styling or loud abstract posters.
- **Don't** add anything that looks AI-made or like a generic startup site.
- **Don't** use red for anything except errors, final deletes and the new dot.
