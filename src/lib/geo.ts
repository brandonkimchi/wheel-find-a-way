import type { LngLat } from './types';

const R = 6_371_000; // Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres. */
export function distance(a: LngLat, b: LngLat): number {
	const dLat = rad(b[1] - a[1]);
	const dLng = rad(b[0] - a[0]);
	const h =
		Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(h));
}

/** Compass bearing from a to b, 0–360°. Used to rotate the map in the riding direction. */
export function bearing(a: LngLat, b: LngLat): number {
	const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
	const x =
		Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
		Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
	return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Linear interpolation between two points (fine over the few metres between GPS fixes). */
export function lerp(a: LngLat, b: LngLat, t: number): LngLat {
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Cumulative distance along a line at each vertex: [0, d01, d01+d12, …]. */
export function cumulative(line: LngLat[]): number[] {
	const out = [0];
	for (let i = 1; i < line.length; i++) out.push(out[i - 1] + distance(line[i - 1], line[i]));
	return out;
}

/** Index of the vertex closest to p. Good enough for snapping a rider to a dense route line. */
export function nearestIndex(line: LngLat[], p: LngLat): number {
	let best = 0;
	let bestD = Infinity;
	for (let i = 0; i < line.length; i++) {
		const d = distance(line[i], p);
		if (d < bestD) {
			bestD = d;
			best = i;
		}
	}
	return best;
}

/**
 * Decode a Google/OSRM-style encoded polyline into `LngLat[]`.
 *
 * OneMap's `route_geometry` is an encoded polyline at precision 5, with pairs
 * stored as (lat, lng). We return the repo's `[lng, lat]` order so the result
 * drops straight into MapLibre / GeoJSON.
 */
export function decodePolyline(encoded: string, precision = 5): LngLat[] {
	const factor = 10 ** precision;
	const out: LngLat[] = [];
	let index = 0;
	let lat = 0;
	let lng = 0;

	while (index < encoded.length) {
		let result = 0;
		let shift = 0;
		let byte: number;
		// latitude
		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);
		lat += result & 1 ? ~(result >> 1) : result >> 1;

		result = 0;
		shift = 0;
		// longitude
		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);
		lng += result & 1 ? ~(result >> 1) : result >> 1;

		out.push([lng / factor, lat / factor]);
	}

	return out;
}

export function formatDistance(m: number): string {
	if (m < 1000) return `${Math.round(m / 10) * 10} m`;
	return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

export function formatDuration(s: number): string {
	const min = Math.round(s / 60);
	if (min < 60) return `${min} min`;
	return `${Math.floor(min / 60)} h ${min % 60} min`;
}
