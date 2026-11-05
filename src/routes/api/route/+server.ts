import { error } from '@sveltejs/kit';
import { ONEMAP_EMAIL, ONEMAP_PASSWORD, ONEMAP_TOKEN, ORS_API_KEY } from '$app/env/private';
import { mockRoute } from '#lib/mocks/mockRoute.ts';
import { oneMapRoute } from '#lib/server/onemap.ts';
import { openRouteServiceRoute } from '#lib/server/openrouteservice.ts';
import type { Place } from '#lib/types.ts';
import type { RequestHandler } from './$types';

/**
 * POST /api/route  { from: Place, to: Place }  →  Route
 *
 * Runs on the server, so API keys never reach the browser. Provider order:
 * 1. OneMap (ONEMAP_EMAIL + ONEMAP_PASSWORD, or ONEMAP_TOKEN) — SG cycling paths and PCN
 * 2. OpenRouteService (ORS_API_KEY)          — global OpenStreetMap routing
 * 3. mock                                     — works offline, good for UI work
 * A provider that fails falls through to the next one.
 */
export const POST: RequestHandler = async ({ request, fetch }) => {
	const body = (await request.json().catch(() => null)) as { from?: Place; to?: Place } | null;
	if (!body?.from?.coord || !body?.to?.coord) error(400, 'Expected { from, to } with coords');
	const { from, to } = body;

	if ((ONEMAP_EMAIL && ONEMAP_PASSWORD) || ONEMAP_TOKEN) {
		try {
			const creds = { email: ONEMAP_EMAIL, password: ONEMAP_PASSWORD, token: ONEMAP_TOKEN };
			return Response.json(await oneMapRoute(from, to, creds, fetch));
		} catch (e) {
			console.error('OneMap failed, trying next provider:', e);
		}
	}

	if (ORS_API_KEY) {
		try {
			return Response.json(await openRouteServiceRoute(from, to, ORS_API_KEY, fetch));
		} catch (e) {
			console.error('OpenRouteService failed, falling back to mock:', e);
		}
	}

	return Response.json(mockRoute(from, to));
};
