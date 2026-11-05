import { nearestIndex } from '#lib/geo.ts';
import { decodePolyline } from './polyline.ts';
import type { Maneuver, Place, Route } from '#lib/types.ts';

/**
 * OneMap (Singapore Land Authority) routing — https://www.onemap.gov.sg/apidocs/
 * Free with an account. `routeType=cycle` follows local cycling paths and park connectors.
 *
 * Auth: POST /api/auth/post/getToken {email, password} → bearer token valid ~3 days.
 * We cache the token in memory and refresh it shortly before it expires.
 */
const BASE = 'https://www.onemap.gov.sg/api';

/** Either a login (renewable) or a token pasted from the OneMap account page (3-day expiry), or both. */
export interface OneMapCredentials {
	email?: string;
	password?: string;
	token?: string;
}

let cached: { token: string; expiresAt: number } | null = null;

async function login(email: string, password: string, fetch: typeof globalThis.fetch) {
	if (cached && cached.expiresAt - Date.now() > 10 * 60_000) return cached.token;

	const res = await fetch(`${BASE}/auth/post/getToken`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email, password })
	});
	if (!res.ok) throw new Error(`OneMap auth ${res.status}: ${await res.text()}`);

	const data = (await res.json()) as { access_token: string; expiry_timestamp: string | number };
	cached = { token: data.access_token, expiresAt: Number(data.expiry_timestamp) * 1000 };
	return cached.token;
}

/** Prefer logging in (tokens renew themselves); fall back to a pasted token if the login fails. */
async function getToken(creds: OneMapCredentials, fetch: typeof globalThis.fetch) {
	if (creds.email && creds.password) {
		try {
			return await login(creds.email, creds.password, fetch);
		} catch (e) {
			if (!creds.token) throw e;
			console.warn('OneMap login failed, using ONEMAP_TOKEN instead:', (e as Error).message);
		}
	}
	if (creds.token) return creds.token;
	throw new Error('OneMap: no credentials');
}

/**
 * OneMap gives a direction word (s[0], e.g. "Slight Left") and a sentence (s[9], e.g.
 * "Head West On Somapah Road"). The sentence tells depart / continue / arrive; the word tells the turn.
 */
function toManeuver(direction: string, sentence: string): Maneuver {
	const text = sentence.toLowerCase();
	if (text.includes('arrived') || text.includes('destination')) return 'arrive';
	if (text.startsWith('head')) return 'depart';
	if (text.startsWith('continue') || text.startsWith('keep')) return 'straight';
	const d = direction.toLowerCase();
	if (d.includes('slight left')) return 'slight-left';
	if (d.includes('slight right')) return 'slight-right';
	if (d.includes('left')) return 'left';
	if (d.includes('right')) return 'right';
	return 'straight';
}

/**
 * Each OneMap step is a positional array, e.g.
 * ["Left", "SOMAPAH ROAD", 150, "1.3413,103.9634", 36, "150m", "East", "North", "cycling", "Turn left onto Somapah Road"]
 */
type OneMapStep = [string, string, number, string, number, string, string, string, string, string];

export async function oneMapRoute(
	from: Place,
	to: Place,
	creds: OneMapCredentials,
	fetch: typeof globalThis.fetch
): Promise<Route> {
	const token = await getToken(creds, fetch);
	const url = new URL(`${BASE}/public/routingsvc/route`);
	url.searchParams.set('start', `${from.coord[1]},${from.coord[0]}`);
	url.searchParams.set('end', `${to.coord[1]},${to.coord[0]}`);
	url.searchParams.set('routeType', 'cycle');

	const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
	if (!res.ok) throw new Error(`OneMap route ${res.status}: ${await res.text()}`);

	const data = (await res.json()) as {
		status?: number;
		status_message?: string;
		error?: string;
		route_geometry: string;
		route_instructions: OneMapStep[];
		route_summary: { total_time: number; total_distance: number };
	};
	if (data.error || !data.route_geometry) {
		throw new Error(`OneMap: ${data.error ?? data.status_message ?? 'no route'}`);
	}

	const coordinates = decodePolyline(data.route_geometry);

	return {
		from,
		to,
		coordinates,
		distance: data.route_summary.total_distance,
		duration: data.route_summary.total_time,
		source: 'onemap',
		steps: data.route_instructions.map((s) => {
			const [latStr, lngStr] = String(s[3]).split(',');
			const at: [number, number] = [Number(lngStr), Number(latStr)];
			return {
				maneuver: toManeuver(String(s[0]), String(s[9] ?? '')),
				instruction: String(s[9] ?? s[0]),
				distance: Number(s[2]) || 0,
				startIndex: nearestIndex(coordinates, at)
			};
		})
	};
}
