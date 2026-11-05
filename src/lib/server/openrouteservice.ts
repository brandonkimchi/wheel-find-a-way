import type { LngLat, Maneuver, Place, Route } from '#lib/types.ts';

/**
 * OpenRouteService — https://openrouteservice.org (OpenStreetMap routing, global).
 * Free tier: 2,000 directions requests/day. Less aware of Singapore park connectors than OneMap.
 */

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

type OrsStep = { type: number; instruction: string; distance: number; way_points: number[] };

export async function openRouteServiceRoute(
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
	const rawSteps: OrsStep[] = feature.properties.segments.flatMap(
		(s: { steps: OrsStep[] }) => s.steps
	);

	return {
		from,
		to,
		coordinates,
		distance,
		duration,
		source: 'openrouteservice',
		steps: rawSteps.map((s) => ({
			instruction: s.instruction,
			distance: s.distance,
			startIndex: s.way_points[0],
			maneuver: ORS_TYPES[s.type] ?? 'straight'
		}))
	};
}
