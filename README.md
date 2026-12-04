# Topple Daily

A daily physics siege for Reddit: scout the castle, load 1–3 bombs from the war chest, drag from the catapult cannonball, and topple every guard for the lowest cost. Six distinct ammunition types, brittle frost, spreading fire, oil, gravity wells, and remote charges turn every daily blueprint into a compact puzzle of chain reactions.

- **Devvit App Listing (Private Upload)**: https://developers.reddit.com/apps/topple-daily (`v0.0.3`, private upload only — not publicly published during the hackathon)
- **Test Subreddit (`< 200` members, Public)**: https://www.reddit.com/r/topple_daily_dev
- **Playable Demo Post**: https://www.reddit.com/r/topple_daily_dev/comments/1y6jmf2/topple_daily_2_the_glass_pagoda_how_cheaply_can/
- **48s Narrated Demo Video**: https://youtu.be/xr1yYqBxmhk
- **Devpost Submission**: https://devpost.com/software/topple-daily

## What's inside

- **Seven distinct daily castle archetypes** cycling across a 14-day rotation (`The Powderworks Citadel`, `The Glass Pagoda`, `Powder & Promises` viaduct bridge, `The Leaning Keep` fortress rampart, `A Cold Reception` glacial steel bunker, `The Copper Crown` twin belfries, and `The Oil Merchant` timber dockyards), paired with six weather/physics mutators.
- **Fullscreen zero-scroll siege stage (`100dvh`)** with a Plants-vs.-Zombies-style popup War Chest (`Weapon selection` modal) and one-tap **Scout castle** peek mode.
- **Cannonball-anchored 2D drag aiming (`0%–100%` power)** — pull back like a slingshot or point directly from the cannonball anywhere on the battlefield, plus precision angle (`8°–80°`) and power (`0%–100%`) brass sliders.
- **Six interactive ammunition types**:
  - **Iron shot (`$20`)**: Heavy support smash.
  - **Triple crystal (`$25`)**: Tap mid-air to split into three.
  - **Frost bomb (`$25`)**: Freeze stone and armor brittle, then shatter.
  - **Fire pot (`$25`)**: Burn timber and ignite oil / powder chains.
  - **Gravity orb (`$30`)**: Pull nearby blocks into a two-second vortex.
  - **Remote bomb (`$30`)**: Roll into a gap and tap anywhere to detonate.
- **7-Day Campaign Map & Star Milestones**: Track clears (`X/7`) and campaign stars (`★/21`) across the last 7 UTC days, unlocking rank crests (`3★ Bronze Sapper`, `9★ Siege Engineer`, `15★ Iron Architect`, `21★ Grand Toppler`) while keeping every day open for instant play.
- **Deterministic server-verified leaderboards, replays & spoiler-free sharing**: Every submitted run is re-simulated server-side at 120 Hz from the exact shots and skill trigger frames. Players can watch verified replays of top clears, post spoiler-free comment cards (`SUBMIT_COMMENT` with idempotent deduplication), and build + verify community castles in the **Architect's Workshop**.

## Run locally

Node `22.18+` and `npm` are required.

```sh
npm install
npm run dev:local
```

Open **http://127.0.0.1:4192**. Local practice runs the exact same Matter.js simulation, API validation, scoring, campaign tracking, and workshop verification as the Reddit Devvit build, backed by an in-memory store for the lifetime of the Vite server.

```sh
npm run check       # TypeScript (5 configs), ESLint, 45 unit/physics/API tests, Vite Devvit build
npm run test:e2e    # Desktop (1280×800) + Mobile (390×844) Playwright E2E suite (10 tests)
```

## Architecture & anti-cheat trust

- `src/shared/engine.ts`: Matter.js `0.20` at a fixed `120 Hz` timestep. The browser renders live; the server deterministically replays `run.shots` (`version: 'topple-4'`, quantized angle/power, integer `triggerFrame`). Destroying supports immediately wakes sleeping dynamic bodies so upper structures never float. Client-supplied scores are ignored.
- `src/shared/showcase.ts` & `src/shared/levels.ts`: 7 distinct multi-district castle archetypes across a 14-day UTC rotation (`33–37` pieces each). Every day passes a 10-second idle stability check, `0/84` default-aim one-shot checks, a 7,644-sample balance grid audit (`docs/evidence/r2-iteration/balance-grid.json`), and a budget-valid solver verification (`tests/fixtures/solutions.json`).
- `src/server/api.ts` & `src/server/redis-store.ts`: Atomic `WATCH/MULTI/EXEC` Redis transactions for per-day best verified runs, leaderboards, 7-day campaign progress, streaks, unique community castle votes, and idempotent comment/post receipts (`topple:topple-4:` score namespace + `topple:v1:post:` daily-post receipt namespace).
- `src/client/splash.tsx` & `src/client/FeedCard.tsx`: Lightweight Devvit inline feed entrypoint without loading Matter.js until expanded into `game.html`.
- `src/server/index.ts`: Devvit Web Hono server wired to `onAppInstall`, `onAppUpgrade`, moderator menu (`Create Today's Topple Daily Post`), staggered self-healing UTC daily scheduler (`7 0,1,3,6 * * *`) with Reddit-backed post reconciliation, `SUBMIT_COMMENT`, and best-effort user flair updates.

## Deployment & hackathon compliance

- **Private upload only**: Deployed via `npx devvit upload` to `https://developers.reddit.com/apps/topple-daily` (`v0.0.3`) and installed on `r/topple_daily_dev` (`< 200` subscribers, Public). Playable demo post: `https://www.reddit.com/r/topple_daily_dev/comments/1y6jmf2/topple_daily_2_the_glass_pagoda_how_cheaply_can/`. `devvit publish` is intentionally **not** run during the hackathon window per contest rules.
- **Art & sound**: All 20 sprites and 2 backgrounds in `public/assets/` are bundled locally (zero external CDN dependencies). Sound effects are synthesized procedurally via Web Audio API.

## References

- [Matter.js Engine API](https://brm.io/matter-js/docs/classes/Engine.html)
- [Devvit Web & Redis Docs](https://developers.reddit.com/docs/capabilities/server/redis)
- [Reddit's Game of the Day Hackathon Rules](https://redditgameofday2026.devpost.com/rules)
