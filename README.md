# WheelFindAWay

A mobile-only bike app (UI/UX project) built from the iteration 2 sketches.
SvelteKit + TypeScript, deployed on Vercel.

## Quick start

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173. On a laptop the app shows inside a phone frame; on a phone it fills the screen.

## Screens

| Path            | Sketch | Screen                                                                     |
| --------------- | ------ | -------------------------------------------------------------------------- |
| `/`             | 1      | Home Feed — community / friend route posts                                 |
| `/map`          | 2      | Map View — Navigate / Follow Route / Ride & Record                         |
| `/map/navigate` | 2A     | Where to? search, Bike-Sharing / Popular Spots, recent places              |
| `/map/follow`   | 2B     | Search routes, PCN Trails / Popular Routes, recent → nearby routes + Start |
| `/map/record`   | 2C     | Record button → live timer, stop button, distance and trail                |
| `/profile`      | —      | Placeholder (not sketched yet)                                             |

Every Map View screen has the compass, recenter and **Report** buttons from the sketches.

## The map is a placeholder

`src/lib/map/MapView.svelte` draws a plain grid with the rider puck, so all screens work
before the real map is chosen. Route loops and the recorded trail are SVG overlays passed in
through its `overlay` snippet. To plug in the LTA (or any) map, replace the `<svg>` in that
file with the map and redraw those overlays as map layers — the screens around it don't change.

## Testing on your phone

GPS needs **HTTPS** (or localhost):

1. **Easiest:** push to GitHub and open the Vercel preview URL on your phone.
2. **Local:** `pnpm dev --host`, then `npx cloudflared tunnel --url http://localhost:5173` and open the https URL.

Ride & Record uses real GPS. If there is none (laptop, permission denied) it switches to a
demo ride after a few seconds so the timer, distance and trail still move.

On iPhone, Share → _Add to Home Screen_ opens it full-screen like a native app.

## Project structure

```
src/
├── routes/
│   ├── +layout.svelte        # header + screen + tab bar (phone frame on desktop)
│   ├── +page.svelte          # 1  Home Feed
│   ├── map/+page.svelte      # 2  Map View
│   ├── map/navigate/         # 2A
│   ├── map/follow/           # 2B
│   ├── map/record/           # 2C
│   ├── profile/
│   └── api/route/+server.ts  # routing proxy (for turn-by-turn later; mock without a key)
└── lib/
    ├── components/           # AppHeader, TabBar, Panel, SearchBar, Chip, RecentItem, FeedCard…
    ├── map/                  # MapView (placeholder), ReportSheet
    ├── mocks/data.ts         # ← all sample feed posts, recents and routes
    ├── stores/               # location (GPS / demo replay), toast
    ├── styles/tokens.css     # ← all colours, type, spacing
    └── geo.ts, types.ts
docs/                         # personas, flows, usability tests, decisions
```

## Where to change things

- **Look & feel:** `src/lib/styles/tokens.css`
- **Sample content:** `src/lib/mocks/data.ts`
- **Map:** `src/lib/map/MapView.svelte`

Buttons for flows that aren't sketched yet (e.g. after picking a destination) show a short
"not designed yet" toast, so testers know it's intentional.

## Deploy (Vercel)

1. Push to GitHub.
2. Import the repo at vercel.com → it detects SvelteKit.

Every pull request gets its own preview URL — handy for usability-test participants.

## Scripts

|                               |                   |
| ----------------------------- | ----------------- |
| `pnpm dev`                    | dev server        |
| `pnpm check`                  | type-check        |
| `pnpm lint` / `pnpm format`   | Prettier + ESLint |
| `pnpm build` / `pnpm preview` | production build  |
