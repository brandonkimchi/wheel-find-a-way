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

/**
 * Chaikin corner-cutting: softens sharp corners in a polyline by replacing each
 * interior vertex with two points a fraction `q` in from its neighbours. One or
 * two light passes rounds aggressive turns (e.g. street-corner route geometry)
 * without noticeably moving the line. Endpoints are preserved.
 *
 * NOTE: currently unused. It can be applied to the displayed route geometry in
 * MapView's route effect — e.g. `smoothPath(route.coordinates, 1)` — if we
 * decide the rounded path looks better than the raw OneMap geometry. Keep it
 * display-only (don't mutate route.coordinates) so distance/steps stay accurate.
 *
 * @param line        the polyline to smooth
 * @param iterations  how many passes (more = rounder); 1 is subtle
 * @param q           cut ratio 0–0.5; 0.25 is the classic Chaikin value
 */
export function smoothPath(line: LngLat[], iterations = 1, q = 0.25): LngLat[] {
	if (line.length < 3) return line;
	let pts = line;
	for (let it = 0; it < iterations; it++) {
		const out: LngLat[] = [pts[0]]; // keep the exact start
		for (let i = 0; i < pts.length - 1; i++) {
			const a = pts[i];
			const b = pts[i + 1];
			// point q of the way from a→b, and point (1−q) of the way
			out.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]);
			out.push([a[0] + (b[0] - a[0]) * (1 - q), a[1] + (b[1] - a[1]) * (1 - q)]);
		}
		out.push(pts[pts.length - 1]); // keep the exact end
		pts = out;
	}
	return pts;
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

/**
 * Fit a route line into the 100 × 50 box RouteThumb draws, as an SVG path.
 * Longitude is scaled by cos(latitude) so Singapore routes keep their shape.
 */
export function routeToThumbPath(line: LngLat[], width = 100, height = 50, pad = 10): string {
	if (line.length === 0) return `M${width / 2} ${height / 2} L${width / 2} ${height / 2}`;
	const latScale = Math.cos((line[0][1] * Math.PI) / 180);
	const xs = line.map(([lng]) => lng * latScale);
	const ys = line.map(([, lat]) => lat);
	const minX = Math.min(...xs);
	const maxX = Math.max(...xs);
	const minY = Math.min(...ys);
	const maxY = Math.max(...ys);
	// One scale for both axes so the route isn't stretched.
	const scale = Math.min(
		(width - pad * 2) / Math.max(maxX - minX, 1e-9),
		(height - pad * 2) / Math.max(maxY - minY, 1e-9)
	);
	const offX = (width - (maxX - minX) * scale) / 2;
	const offY = (height - (maxY - minY) * scale) / 2;
	const point = (i: number) =>
		`${(offX + (xs[i] - minX) * scale).toFixed(1)} ${(offY + (maxY - ys[i]) * scale).toFixed(1)}`;
	// Keep at most ~60 vertices so the stored path string stays small.
	const stride = Math.max(1, Math.floor(line.length / 60));
	const pts: string[] = [];
	for (let i = 0; i < line.length; i += stride) pts.push(point(i));
	const last = line.length - 1;
	if (last % stride !== 0) pts.push(point(last));
	return 'M' + pts.join(' L');
}
