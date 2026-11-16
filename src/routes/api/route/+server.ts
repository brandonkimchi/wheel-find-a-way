import { json, error } from '@sveltejs/kit';
import { ORS_API_KEY, ONEMAP_TOKEN, ONEMAP_EMAIL, ONEMAP_PASSWORD } from '$app/env/private';
import { mockRoute } from '#lib/mocks/mockRoute.ts';
import { getOneMapToken, hasOneMapCredentials } from '#lib/server/onemapAuth.ts';
import { decodePolyline, nearestIndex } from '#lib/geo.ts';
import type { LngLat, Maneuver, Place, Route, RouteStep } from '#lib/types.ts';
import type { RequestHandler } from './$types';

/**
 * POST /api/route  { from: Place, to: Place }                     →  Route
 * POST /api/route  { from: Place, to: Place, alternatives: true }  →  Route[]
 *
 * Runs on the server, so the routing API key never reaches the browser.
 * Providers are tried in order and fall back to the mock router on failure:
 *   1. ONEMAP_EMAIL + ONEMAP_PASSWORD (auto-renewing) or ONEMAP_TOKEN set → OneMap cycling route (Singapore)
 *   2. ORS_API_KEY set → OpenRouteService cycling route
 *   3. otherwise       → mock route (works offline, good for UI work)
 *
 * With `alternatives`, up to 3 routes come back: OneMap's (it only ever gives one,
 * but it knows the park connectors) followed by OpenRouteService's alternatives,
 * which also say how much of each is on roads (for "Avoid roads"). ORS routes that
 * mostly retrace OneMap's are dropped. Short trips often have just one route.
 */
export const POST: RequestHandler = async ({ request, fetch }) => {
	const body = (await request.json().catch(() => null)) as {
		from?: Place;
		to?: Place;
		alternatives?: boolean;
	} | null;
	if (!body?.from?.coord || !body?.to?.coord) error(400, 'Expected { from, to } with coords');
	const { from, to } = body;

	if (body.alternatives) return json((await routeOptions(from, to, fetch)).map(atOnePace));
	return json(atOnePace(await bestRoute(from, to, fetch)));
};

/**
 * Riding speed used for every time estimate, in km/h. Providers disagree wildly
 * (OneMap assumes ~9 km/h, OpenRouteService ~16 km/h), which made routes from
 * different providers impossible to compare. A relaxed city pace; Singapore is flat.
 */
const RIDING_KMH = 15;

/** Replace the provider's time estimate with distance at RIDING_KMH. */
function atOnePace(route: Route): Route {
	return { ...route, duration: route.distance / ((RIDING_KMH * 1000) / 3600) };
}

/** OneMap's route, or null if OneMap isn't configured or fails. */
async function tryOneMap(from: Place, to: Place, fetch: typeof globalThis.fetch) {
	const oneMapCreds = { email: ONEMAP_EMAIL, password: ONEMAP_PASSWORD, token: ONEMAP_TOKEN };
	if (!hasOneMapCredentials(oneMapCreds)) return null;
	try {
		return await oneMap(from, to, await getOneMapToken(oneMapCreds, fetch), fetch);
	} catch (e) {
		console.error('OneMap routing failed:', e);
		return null;
	}
}

/** Up to 3 different routes: OneMap first, then ORS alternatives that aren't near-copies. */
async function routeOptions(from: Place, to: Place, fetch: typeof globalThis.fetch) {
	const [main, ors] = await Promise.all([
		tryOneMap(from, to, fetch),
		ORS_API_KEY
			? openRouteService(from, to, ORS_API_KEY, fetch, true).catch((e) => {
					console.error('OpenRouteService alternatives failed:', e);
					return [];
				})
			: []
	]);
	const routes = main ? [main, ...ors.filter((r) => overlap(r, main) < 0.8)] : ors;
	return routes.length ? routes.slice(0, 3) : [mockRoute(from, to)];
}

/** Share (0–1) of route `a` that runs within ~30 m of route `b`. */
function overlap(a: Route, b: Route): number {
	const step = Math.max(1, Math.floor(a.coordinates.length / 40));
	const sample = a.coordinates.filter((_, i) => i % step === 0);
	const near = sample.filter((p) => distanceToLine(p, b.coordinates) < 30);
	return near.length / sample.length;
}

/**
 * Metres from p to the nearest point on a line (not just its vertices: OneMap lines
 * have long straight stretches with few points). Flat-earth maths, fine at city scale.
 */
function distanceToLine(p: LngLat, line: LngLat[]): number {
	const mPerLat = 111_320;
	const mPerLng = mPerLat * Math.cos((p[1] * Math.PI) / 180);
	const xy = (c: LngLat) => [(c[0] - p[0]) * mPerLng, (c[1] - p[1]) * mPerLat];
	let best = Infinity;
	for (let i = 0; i < line.length - 1; i++) {
		const [ax, ay] = xy(line[i]);
		const [bx, by] = xy(line[i + 1]);
		const dx = bx - ax;
		const dy = by - ay;
		const len2 = dx * dx + dy * dy;
		// p is the origin, so project (0, 0) onto segment a→b
		const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
		best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
	}
	return best;
}

/** One route from the first provider that works: OneMap → OpenRouteService → mock. */
async function bestRoute(from: Place, to: Place, fetch: typeof globalThis.fetch): Promise<Route> {
	const main = await tryOneMap(from, to, fetch);
	if (main) return main;

	if (ORS_API_KEY) {
		try {
			return (await openRouteService(from, to, ORS_API_KEY, fetch, false))[0];
		} catch (e) {
			console.error('OpenRouteService failed, falling back to mock:', e);
		}
	}

	return mockRoute(from, to);
}

// ── OneMap ──────────────────────────────────────────────────────────────────

/**
 * OneMap `route_instructions` are tuples shaped like:
 *   [0] direction   "Right" | "Straight" | "Left" | "Slight Left" | …
 *   [1] road name   "SOMAPAH ROAD"
 *   [2] distance     metres
 *   [3] "lat,lng"    position where the step starts
 *   [4] time         seconds
 *   [5] "287m"       distance label
 *   [9] instruction  human-readable, e.g. "Head West On Somapah Road"
 * There is no geometry index, so we map [3] to the nearest decoded vertex.
 */
function oneMapManeuver(
	direction: string | undefined,
	isFirst: boolean,
	isLast: boolean
): Maneuver {
	if (isFirst) return 'depart';
	if (isLast) return 'arrive';
	const d = (direction ?? '').toLowerCase();
	if (d.includes('slight') && d.includes('left')) return 'slight-left';
	if (d.includes('slight') && d.includes('right')) return 'slight-right';
	if (d.includes('left')) return 'left';
	if (d.includes('right')) return 'right';
	return 'straight';
}

type OneMapInstruction = [
	string, // 0 direction
	string, // 1 road name
	number, // 2 distance (m)
	string, // 3 "lat,lng" start position
	number, // 4 time (s)
	string, // 5 distance label
	...unknown[] // 6.. bearings, mode, [9] instruction text
];

/** Parse OneMap's "lat,lng" position string into our [lng, lat] order. */
function parseLatLng(s: string | undefined): LngLat | null {
	if (!s) return null;
	const [lat, lng] = s.split(',').map(Number);
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
	return [lng, lat];
}

async function oneMap(
	from: Place,
	to: Place,
	key: string,
	fetch: typeof globalThis.fetch
): Promise<Route> {
	// OneMap wants lat,lng (opposite of our [lng, lat] LngLat order).
	const start = `${from.coord[1]},${from.coord[0]}`;
	const end = `${to.coord[1]},${to.coord[0]}`;
	const url =
		`https://www.onemap.gov.sg/api/public/routingsvc/route` +
		`?start=${start}&end=${end}&routeType=cycle`;

	const res = await fetch(url, { headers: { Authorization: key } });
	if (!res.ok) throw new Error(`OneMap ${res.status}: ${await res.text()}`);

	const data = (await res.json()) as {
		route_geometry?: string;
		route_summary?: { total_distance: number; total_time: number };
		route_instructions?: OneMapInstruction[];
		error?: string;
	};
	if (!data.route_geometry || !data.route_summary) {
		throw new Error(`OneMap: unexpected response ${JSON.stringify(data).slice(0, 200)}`);
	}

	const coordinates = decodePolyline(data.route_geometry, 5);
	const instructions = data.route_instructions ?? [];

	const steps: RouteStep[] = instructions.map((ins, i) => {
		const isFirst = i === 0;
		const isLast = i === instructions.length - 1;
		const maneuver = oneMapManeuver(ins[0], isFirst, isLast);
		const road = ins[1] || 'the path';
		const text = typeof ins[9] === 'string' ? (ins[9] as string) : '';
		const at = parseLatLng(ins[3]);
		const startIndex = at ? nearestIndex(coordinates, at) : 0;
		return {
			maneuver,
			distance: ins[2] ?? 0,
			startIndex,
			instruction: isLast
				? `Arrive at ${to.name}`
				: text ||
					(isFirst ? `Head out on ${road}` : `Turn ${maneuver.replace('-', ' ')} onto ${road}`)
		};
	});

	return {
		from,
		to,
		coordinates,
		distance: data.route_summary.total_distance,
		duration: data.route_summary.total_time,
		source: 'onemap',
		steps
	};
}

// ── OpenRouteService ──────────────────────────────────────────────────────────

// OpenRouteService step "type" codes → our maneuvers
const ORS_TYPES: Record<number, Maneuver> = {
	0: 'left',
	1: 'right',
	2: 'left',
	3: 'right',
	4: 'slight-left',
	5: 'slight-right',
	6: 'straight',
	7: 'straight', // roundabout — treat as straight for now
	10: 'arrive',
	11: 'depart'
};

/** ORS waytype codes for roads (State Road, Road, Street); the rest are paths, cycleways, etc. */
const ORS_ROAD_WAYTYPES = new Set([1, 2, 3]);

interface OrsStep {
	type: number;
	instruction: string;
	distance: number;
	way_points: number[];
}

interface OrsFeature {
	geometry: { coordinates: LngLat[] };
	properties: {
		summary: { distance: number; duration: number };
		segments: { steps: OrsStep[] }[];
		extras?: { waytype?: { summary: { value: number; distance: number }[] } };
	};
}

async function openRouteService(
	from: Place,
	to: Place,
	key: string,
	fetch: typeof globalThis.fetch,
	alternatives: boolean
): Promise<Route[]> {
	const res = await fetch(
		'https://api.openrouteservice.org/v2/directions/cycling-regular/geojson',
		{
			method: 'POST',
			headers: { Authorization: key, 'Content-Type': 'application/json' },
			body: JSON.stringify({
				coordinates: [from.coord, to.coord],
				instructions: true,
				extra_info: ['waytype'],
				...(alternatives && {
					alternative_routes: { target_count: 3, share_factor: 0.6, weight_factor: 1.6 }
				})
			})
		}
	);
	if (!res.ok) throw new Error(`ORS ${res.status}: ${await res.text()}`);

	const data = (await res.json()) as { features: OrsFeature[] };
	return data.features.map((feature) => {
		const { distance, duration } = feature.properties.summary;
		const waytypes = feature.properties.extras?.waytype?.summary ?? [];
		const onRoads = waytypes
			.filter((w) => ORS_ROAD_WAYTYPES.has(w.value))
			.reduce((sum, w) => sum + w.distance, 0);

		return {
			from,
			to,
			coordinates: feature.geometry.coordinates,
			distance,
			duration,
			source: 'openrouteservice',
			roadShare: waytypes.length && distance ? onRoads / distance : undefined,
			steps: feature.properties.segments
				.flatMap((s) => s.steps)
				.map((s) => ({
					instruction: s.instruction,
					distance: s.distance,
					startIndex: s.way_points[0],
					maneuver: ORS_TYPES[s.type] ?? 'straight'
				}))
		};
	});
}
