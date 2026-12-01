import { ONEMAP_EMAIL, ONEMAP_PASSWORD, ONEMAP_TOKEN } from '$app/env/private';
import { PRESET_DESTINATIONS } from '#lib/mocks/places.ts';
import { getOneMapToken, hasOneMapCredentials } from '#lib/server/onemapAuth.ts';
import { oneMapSearch } from '#lib/server/onemapSearch.ts';
import type { RequestHandler } from './$types';

/**
 * GET /api/search?q=tampines  →  Place[]
 * OneMap place search, signed in with the same OneMap account as the routing (OneMap
 * refuses searches without a token). Falls back to the preset destinations if OneMap
 * is down or no account is set up.
 */
export const GET: RequestHandler = async ({ url, fetch }) => {
	const q = url.searchParams.get('q')?.trim() ?? '';
	if (q.length < 2) return Response.json([]);

	try {
		const creds = { email: ONEMAP_EMAIL, password: ONEMAP_PASSWORD, token: ONEMAP_TOKEN };
		const token = hasOneMapCredentials(creds) ? await getOneMapToken(creds, fetch) : undefined;
		return Response.json(await oneMapSearch(q, fetch, token));
	} catch (e) {
		console.error('OneMap search failed, using presets:', e);
		const needle = q.toLowerCase();
		return Response.json(PRESET_DESTINATIONS.filter((p) => p.name.toLowerCase().includes(needle)));
	}
};
