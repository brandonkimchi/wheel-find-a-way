import type { LngLat, Place, Route } from '#lib/types.ts';

async function post<T>(body: object): Promise<T> {
	const res = await fetch('/api/route', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(`Routing failed (${res.status})`);
	return res.json();
}

/** Ask our own server for a route. The server decides which provider to use. */
export function fetchRoute(from: Place, to: Place): Promise<Route> {
	return post({ from, to });
}

/**
 * Up to 3 different routes to choose from (often just 1 for short trips).
 * `avoid` lists spots (e.g. a reported closure) the routes should steer clear of.
 */
export function fetchRouteOptions(from: Place, to: Place, avoid: LngLat[] = []): Promise<Route[]> {
	return post({ from, to, alternatives: true, avoid });
}

/** Order routes by least riding on roads, unknowns last; ties keep the original order. */
export function byFewestRoads(routes: Route[]): Route[] {
	return [...routes].sort((a, b) => (a.roadShare ?? 2) - (b.roadShare ?? 2));
}
