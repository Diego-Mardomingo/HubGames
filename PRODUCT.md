# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Diego and a small group of friends, by invitation only. Each has hundreds of Steam games, a backlog that keeps growing and achievements half-done across many games. They open HubGames on desktop and on the phone (installed as a PWA) to decide what to play, check progress and watch wishlist prices.

## Product Purpose

A private Steam tracker. You link your Steam account and the app finds out on its own about your library, hours, achievements and wishlist. You only decide what to play. Success: the backlog stays in order without manual bookkeeping, and progress (achievements, completion, playtime) is visible at a glance.

## Positioning

Built for one person and their friends, not a public product: no ads, no social feed, no store. It reads Steam automatically instead of asking the user to log things by hand, and scores achievements by rarity.

## Operating Context

- Library with states (bandeja, pendiente, jugando, pausado, completado, abandonado), changed automatically when Steam shows play; manual ordering of the backlog.
- Game page with HowLongToBeat durations, hours, rating and a goal (historia, extras, 100 %).
- Achievements scored by rarity, heatmap of the year, streaks.
- Wishlist with current price and historical low (Steam and IsThereAnyDeal), price alerts by push.
- JUDI: a daily guess-the-game with ranking and history. Secondary to the tracker; playable without an account.
- Yearly summary to share, CSV/JSON export, Ctrl+K search.

## Capabilities and Constraints

- Next.js, React, Supabase, Vercel, Steam/HowLongToBeat/IsThereAnyDeal data. Free tiers only.
- The Supabase database is shared with another app; HubGames tables are prefixed `hubgames_`.
- Spanish-only interface.
- Installable PWA with push notifications (icons, badge and manifest are part of the product).

## Brand Commitments

- Name: HubGames. JUDI is the name of the daily game.
- Must not look official or affiliated with Steam/Valve.
- The identity must not be generic (rejected: a letter inside a rounded square with nothing of its own).
- Voice: Spanish, short sentences, sentence case, first person from Diego in the README ("una app que me hice para mí y para unos cuantos amigos").

## Evidence on Hand

- README screenshots and video in `docs/readme/` and a GitHub attachment.
- No users beyond the invited group, no testimonials, no metrics to cite. Mockups in this public repo use invented play data.

## Product Principles

1. The app does the bookkeeping; the user only decides what to play.
2. Progress is the core content: bars, rings, percentages and rarity carry meaning.
3. Private and personal over public and social.
4. Free to run, forever.
