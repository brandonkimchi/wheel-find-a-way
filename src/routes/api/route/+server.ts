import { json, error } from '@sveltejs/kit';
import { ORS_API_KEY } from '$app/env/private';
import { mockRoute } from '#lib/mocks/mockRoute.ts';
import type { LngLat, Maneuver, Place, Route } from '#lib/types.ts';
import type { RequestHandler } from './$types';

/**
 * POST /api/route  { from: Place, to: Place }  →  Route
 *
 * Runs on the server, so the routing API key never reaches the browser.
 * - ORS_API_KEY set   → real cycling route from OpenRouteService
 * - ORS_API_KEY unset → mock route (works offline, good for UI work)
 * Swap in OneMap / GraphHopper here later without touching the UI.
 */
export const POST: RequestHandler = async ({ request, fetch }) => {
	const body = (await request.json().catch(() => null)) as { from?: Place; to?: Place } | null;
	if (!body?.from?.coord || !body?.to?.coord) error(400, 'Expected { from, to } with coords');
	const { from, to } = body;

	if (!ORS_API_KEY) return json(mockRoute(from, to));

	try {
		return json(await openRouteService(from, to, ORS_API_KEY, fetch));
	} catch (e) {
		console.error('Routing provider failed, falling back to mock:', e);
		return json(mockRoute(from, to));
	}
};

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
