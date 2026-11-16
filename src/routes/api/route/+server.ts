import { json, error } from '@sveltejs/kit';
import { ORS_API_KEY, ONEMAP_TOKEN, ONEMAP_EMAIL, ONEMAP_PASSWORD } from '$app/env/private';
import { mockRoute } from '#lib/mocks/mockRoute.ts';
import { getOneMapToken, hasOneMapCredentials } from '#lib/server/onemapAuth.ts';
import { decodePolyline, nearestIndex } from '#lib/geo.ts';
import type { LngLat, Maneuver, Place, Route, RouteStep } from '#lib/types.ts';
import type { RequestHandler } from './$types';

/**
 * POST /api/route  { from: Place, to: Place }  →  Route
 *
 * Runs on the server, so the routing API key never reaches the browser.
 * Providers are tried in order and fall back to the mock router on failure:
 *   1. ONEMAP_EMAIL + ONEMAP_PASSWORD (auto-renewing) or ONEMAP_TOKEN set → OneMap cycling route (Singapore)
 *   2. ORS_API_KEY set → OpenRouteService cycling route
 *   3. otherwise       → mock route (works offline, good for UI work)
 * Swap in OneMap / GraphHopper here later without touching the UI.
 */
export const POST: RequestHandler = async ({ request, fetch }) => {
	const body = (await request.json().catch(() => null)) as { from?: Place; to?: Place } | null;
	if (!body?.from?.coord || !body?.to?.coord) error(400, 'Expected { from, to } with coords');
	const { from, to } = body;

	const oneMapCreds = { email: ONEMAP_EMAIL, password: ONEMAP_PASSWORD, token: ONEMAP_TOKEN };
	if (hasOneMapCredentials(oneMapCreds)) {
		try {
			return json(await oneMap(from, to, await getOneMapToken(oneMapCreds, fetch), fetch));
		} catch (e) {
			console.error('OneMap routing failed, trying next provider:', e);
		}
	}

	if (ORS_API_KEY) {
		try {
			return json(await openRouteService(from, to, ORS_API_KEY, fetch));
		} catch (e) {
			console.error('OpenRouteService failed, falling back to mock:', e);
		}
	}

	return json(mockRoute(from, to));
};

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

async function openRouteService(
	from: Place,
	to: Place,
	key: string,
	fetch: typeof globalThis.fetch
): Promise<Route> {
	const res = await fetch(
		'https://api.openrouteservice.org/v2/directions/cycling-regular/geojson',
		{
			method: 'POST',
			headers: { Authorization: key, 'Content-Type': 'application/json' },
			body: JSON.stringify({ coordinates: [from.coord, to.coord], instructions: true })
		}
	);
	if (!res.ok) throw new Error(`ORS ${res.status}: ${await res.text()}`);

	const data = await res.json();
	const feature = data.features[0];
	const coordinates = feature.geometry.coordinates as LngLat[];
	const { distance, duration } = feature.properties.summary;
	const rawSteps = feature.properties.segments.flatMap(
		(s: {
			steps: { type: number; instruction: string; distance: number; way_points: number[] }[];
		}) => s.steps
	);

	return {
		from,
		to,
		coordinates,
		distance,
		duration,
		source: 'openrouteservice',
		steps: rawSteps.map(
			(s: { type: number; instruction: string; distance: number; way_points: number[] }) => ({
				instruction: s.instruction,
				distance: s.distance,
				startIndex: s.way_points[0],
				maneuver: ORS_TYPES[s.type] ?? 'straight'
			})
		)
	};
}
