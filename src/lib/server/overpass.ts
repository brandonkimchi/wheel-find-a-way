import { distance } from '#lib/geo.ts';
import type { BikeParking, LngLat } from '#lib/types.ts';

/**
 * OpenStreetMap bicycle parking via the Overpass API. No key needed.
 * Community-maintained, so capacity / shelter are often missing — good enough as a fallback.
 *
 * Public Overpass servers are shared and often "at capacity" (HTTP 502/504), so we try a few
 * mirrors in turn. They also ask for a descriptive User-Agent.
 */
const SERVERS = [
	'https://overpass-api.de/api/interpreter',
	'https://overpass.private.coffee/api/interpreter',
	'https://overpass.kumi.systems/api/interpreter'
];

interface OsmNode {
	id: number;
	lat: number;
	lon: number;
	tags?: Record<string, string>;
}

export async function osmBicycleParking(
	center: LngLat,
	radiusM: number,
	fetch: typeof globalThis.fetch
): Promise<BikeParking[]> {
	const around = `${Math.round(radiusM)},${center[1]},${center[0]}`;
	const query = `[out:json][timeout:10];node(around:${around})[amenity=bicycle_parking];out;`;

	let lastError: unknown = null;
	for (const server of SERVERS) {
		try {
			const res = await fetch(server, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded',
					Accept: 'application/json',
					'User-Agent': 'WheelFindAWay/0.1 (student UI/UX project)'
				},
				body: `data=${encodeURIComponent(query)}`,
				signal: AbortSignal.timeout(12_000)
			});
			if (!res.ok) throw new Error(`Overpass ${res.status} from ${server}`);
			const data = (await res.json()) as { elements: OsmNode[] };
			return data.elements.map((n) => toParking(n, center));
		} catch (e) {
			lastError = e;
		}
	}
	throw lastError instanceof Error ? lastError : new Error('All Overpass servers failed');
}

function toParking(n: OsmNode, center: LngLat): BikeParking {
	const t = n.tags ?? {};
	const coord: LngLat = [n.lon, n.lat];
	const capacity = Number(t.capacity);
	return {
		id: `osm-${n.id}`,
		name: t.name ?? t.operator ?? 'Bicycle parking',
		coord,
		capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : undefined,
		rackType: t.bicycle_parking?.replace(/_/g, ' '),
		sheltered: t.covered ? t.covered === 'yes' : undefined,
		distance: distance(center, coord),
		source: 'osm'
	};
}
