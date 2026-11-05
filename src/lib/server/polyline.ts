import type { LngLat } from '#lib/types.ts';

/**
 * Decode a Google "encoded polyline" (the format OneMap returns in `route_geometry`).
 * Output is [lng, lat] pairs, matching the rest of the app.
 */
export function decodePolyline(encoded: string, precision = 5): LngLat[] {
	const factor = 10 ** precision;
	const out: LngLat[] = [];
	let index = 0;
	let lat = 0;
	let lng = 0;

	const next = () => {
		let result = 0;
		let shift = 0;
		let byte: number;
		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);
		return result & 1 ? ~(result >> 1) : result >> 1;
	};

	while (index < encoded.length) {
		lat += next();
		lng += next();
		out.push([lng / factor, lat / factor]);
	}
	return out;
}
