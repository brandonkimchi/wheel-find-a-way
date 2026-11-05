import type { Place } from '#lib/types.ts';

/** Ask our own server to find places matching a query (OneMap search behind it). */
export async function searchPlaces(query: string): Promise<Place[]> {
	const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
	if (!res.ok) throw new Error(`Search failed (${res.status})`);
	return res.json();
}
