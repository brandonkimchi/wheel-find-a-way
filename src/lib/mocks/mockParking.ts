import { distance } from '#lib/geo.ts';
import type { BikeParking, LngLat } from '#lib/types.ts';

/**
 * Fake bicycle parking scattered around a point, so the Navigate screen works
 * offline and in usability tests without any API key.
 */
export function mockParking(center: LngLat): BikeParking[] {
	const spots: Array<[string, number, number, number, string, boolean]> = [
		// name, east offset (m), north offset (m), capacity, rack type, sheltered
		['MRT station racks', 180, 90, 60, 'Racks', true],
		['Mall bicycle bay', -240, 160, 40, 'Racks', true],
		['Void deck yellow box', 90, -220, 12, 'Yellow Box', false],
		['Park connector stand', -320, -140, 20, 'Racks', false],
		['Hawker centre racks', 400, -60, 30, 'Racks', true]
	];
	const mPerDegLat = 111_320;
	const mPerDegLng = mPerDegLat * Math.cos((center[1] * Math.PI) / 180);

	return spots.map(([name, east, north, capacity, rackType, sheltered], i) => {
		const coord: LngLat = [center[0] + east / mPerDegLng, center[1] + north / mPerDegLat];
		return {
			id: `mock-${i}`,
			name,
			coord,
			capacity,
			rackType,
			sheltered,
			distance: distance(center, coord),
			source: 'mock'
		};
	});
}
