import { PRESET_DESTINATIONS } from '#lib/mocks/places.ts';
import { oneMapSearch } from '#lib/server/onemapSearch.ts';
import type { RequestHandler } from './$types';

/**
 * GET /api/search?q=tampines  →  Place[]
 * OneMap place search (no key needed); falls back to the preset destinations if it is down.
 */
export const GET: RequestHandler = async ({ url, fetch }) => {
	const q = url.searchParams.get('q')?.trim() ?? '';
	if (q.length < 2) return Response.json([]);

	try {
		return Response.json(await oneMapSearch(q, fetch));
	} catch (e) {
		console.error('OneMap search failed, using presets:', e);
		const needle = q.toLowerCase();
		return Response.json(PRESET_DESTINATIONS.filter((p) => p.name.toLowerCase().includes(needle)));
	}
};
