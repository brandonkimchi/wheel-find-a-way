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
| `/map/navigate` | 2A     | Where to? search (OneMap), Bike Parking nearby, route preview with steps   |
| `/map/follow`   | 2B     | Search routes, PCN Trails / Popular Routes, recent → nearby routes + Start |
| `/map/record`   | 2C     | Record button → live timer, stop button, distance and trail                |
| `/profile`      | —      | Placeholder (not sketched yet)                                             |

Every Map View screen has the compass, recenter and **Report** buttons from the sketches.

## The map

`src/lib/map/MapView.svelte` renders [OneMap](https://www.onemap.gov.sg/) tiles with
[Leaflet](https://leafletjs.com/). OneMap is Singapore's official base map, free, and needs no key
for tiles (attribution is shown on the map). Screens hand it lng/lat data — `route`, `trail`,
`routes` (selectable loops) and `markers` (numbered pins) — and it draws them as map layers.
Change the `TILES` style there for Night / Grey variants.

## Live data (optional API keys)

Every screen works with **no keys at all** — routes come from a built-in mock router and
bicycle parking from OpenStreetMap (or mock data if that is down). Add keys to `.env`
(copy `.env.example`) to switch to real data; the UI shows which source it used.

| What                | Provider                                                                                                 | Key                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Cycling routes      | [OneMap](https://www.onemap.gov.sg/apidocs/) `routeType=cycle` — knows SG cycling paths & PCN            | `ONEMAP_EMAIL` + `ONEMAP_PASSWORD` (free) |
| Cycling routes (2)  | [OpenRouteService](https://openrouteservice.org/dev/#/signup) — global OSM routing                       | `ORS_API_KEY` (free, 2 000 req/day)       |
| Bicycle parking     | [LTA DataMall](https://datamall.lta.gov.sg/content/datamall/en/request-for-api.html) — official, monthly | `LTA_ACCOUNT_KEY` (free)                  |
| Bicycle parking (2) | OpenStreetMap via Overpass                                                                               | none                                      |
| Place search        | OneMap search                                                                                            | none                                      |

Server endpoints (keys never reach the browser):

| Endpoint                             | Returns                                         |
| ------------------------------------ | ----------------------------------------------- |
| `POST /api/route` `{ from, to }`     | `Route` — OneMap → OpenRouteService → mock      |
| `GET /api/parking?lat=&lng=&radius=` | `BikeParking[]` — LTA → OpenStreetMap → mock    |
| `GET /api/search?q=`                 | `Place[]` — OneMap search → preset destinations |

Each provider falls through to the next one if it errors, so a bad key or a flaky
service never breaks a usability test. Providers live in `src/lib/server/`.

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
│   └── api/                  # route, parking, search — server proxies (keys stay here)
└── lib/
    ├── components/           # AppHeader, TabBar, Panel, SearchBar, Chip, RecentItem, FeedCard…
    ├── map/                  # MapView (OneMap + Leaflet), ReportSheet
    ├── server/               # OneMap, OpenRouteService, LTA DataMall, Overpass clients
    ├── services/             # browser-side fetchers for /api/*
    ├── mocks/data.ts         # ← all sample feed posts, recents and routes
    ├── stores/               # location (GPS / demo replay), toast
    ├── styles/tokens.css     # ← all colours, type, spacing
    └── geo.ts, types.ts
docs/                         # personas, flows, usability tests, decisions
```

## Where to change things

- **Look & feel:** `src/lib/styles/tokens.css`
- **Sample content:** `src/lib/mocks/data.ts`
- **Map style / layers:** `src/lib/map/MapView.svelte`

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
