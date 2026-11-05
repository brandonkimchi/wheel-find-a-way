import type { BikeParking, LngLat } from '#lib/types.ts';

/** Ask our own server for bicycle parking near a point. The server picks the data source. */
export async function fetchParking(center: LngLat, radiusM = 600): Promise<BikeParking[]> {
	const params = new URLSearchParams({
		lat: String(center[1]),
		lng: String(center[0]),
		radius: String(radiusM)
	});
	const res = await fetch(`/api/parking?${params}`);
	if (!res.ok) throw new Error(`Parking lookup failed (${res.status})`);
	return res.json();
}
