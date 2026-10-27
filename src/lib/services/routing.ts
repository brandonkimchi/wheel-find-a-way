import type { Place, Route } from '#lib/types.ts';

/** Ask our own server for a route. The server decides which provider to use. */
export async function fetchRoute(from: Place, to: Place): Promise<Route> {
	const res = await fetch('/api/route', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ from, to })
	});
	if (!res.ok) throw new Error(`Routing failed (${res.status})`);
	return res.json();
}
