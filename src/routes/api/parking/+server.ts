import { error } from '@sveltejs/kit';
import { LTA_ACCOUNT_KEY } from '$app/env/private';
import { mockParking } from '#lib/mocks/mockParking.ts';
import { ltaBicycleParking } from '#lib/server/lta.ts';
import { osmBicycleParking } from '#lib/server/overpass.ts';
import type { BikeParking, LngLat } from '#lib/types.ts';
import type { RequestHandler } from './$types';

/**
 * GET /api/parking?lat=1.34&lng=103.96&radius=600  →  BikeParking[] (nearest first)
 *
 * Provider order:
 * 1. LTA DataMall (LTA_ACCOUNT_KEY) — official, monthly updated
 * 2. OpenStreetMap via Overpass      — no key, community data
 * 3. mock                            — offline / both down
 */
const MAX_RADIUS = 3000;
const MAX_RESULTS = 25;

export const GET: RequestHandler = async ({ url, fetch }) => {
	const lat = Number(url.searchParams.get('lat'));
	const lng = Number(url.searchParams.get('lng'));
	const radius = Math.min(MAX_RADIUS, Number(url.searchParams.get('radius')) || 600);
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) error(400, 'Expected lat and lng');
	const center: LngLat = [lng, lat];

	let spots: BikeParking[] | null = null;

	if (LTA_ACCOUNT_KEY) {
		try {
			spots = await ltaBicycleParking(center, radius, LTA_ACCOUNT_KEY, fetch);
		} catch (e) {
			console.error('LTA parking failed, trying OpenStreetMap:', e);
		}
	}

	if (!spots) {
		try {
			spots = await osmBicycleParking(center, radius, fetch);
		} catch (e) {
			console.error('Overpass failed, falling back to mock parking:', e);
		}
	}

	if (!spots || spots.length === 0) spots = mockParking(center);

	spots.sort((a, b) => a.distance - b.distance);
	return Response.json(spots.slice(0, MAX_RESULTS));
};
