/**
 * Saved routes in Supabase (tables in supabase/02_routes.sql):
 * recorded rides, planned routes, the community feed and bookmarks.
 */
import { distance } from '#lib/geo.ts';
import { auth } from '#lib/stores/auth.svelte.ts';
import { supabase } from '#lib/supabase.ts';
import type { LngLat, Place, Route, RouteStep } from '#lib/types.ts';

export type RouteKind = 'recorded' | 'planned';

export interface SavedRoute {
	id: string;
	user_id: string;
	kind: RouteKind;
	name: string;
	waypoints: Place[];
	coordinates: LngLat[];
	steps: RouteStep[];
	distance_m: number;
	duration_s: number;
	is_public: boolean;
	created_at: string;
	/** first point of the line (generated columns, supabase/06_route_start.sql) */
	start_lng?: number;
	start_lat?: number;
	/** review summary, kept up to date by the database (supabase/07_reviews.sql) */
	rating_avg?: number | null;
	rating_count?: number;
	comment_count?: number;
	author: { username: string; avatar_url: string | null } | null;
}

export type NewRoute = Pick<
	SavedRoute,
	'kind' | 'name' | 'waypoints' | 'coordinates' | 'steps' | 'distance_m' | 'duration_s'
>;

// Name the foreign key: saved_routes also links routes to profiles (as bookmarkers),
// so a bare `profiles(...)` is ambiguous and Supabase rejects the query.
const COLUMNS = '*, author:profiles!routes_user_id_fkey(username, avatar_url)';

function db() {
	if (!supabase) throw new Error('Accounts are not set up');
	return supabase;
}

function me() {
	if (!auth.user) throw new Error('Not logged in');
	return auth.user.id;
}

/** Routes people shared to the community, newest first; only from `authors` if given. */
export async function listFeed(authors?: string[]): Promise<SavedRoute[]> {
	if (authors && authors.length === 0) return [];
	let query = db().from('routes').select(COLUMNS).eq('is_public', true);
	if (authors) query = query.in('user_id', authors);
	const { data, error } = await query.order('created_at', { ascending: false }).limit(50);
	if (error) throw error;
	return data as SavedRoute[];
}

/** Your own recorded rides or planned routes. */
export async function listMine(kind: RouteKind): Promise<SavedRoute[]> {
	const { data, error } = await db()
		.from('routes')
		.select(COLUMNS)
		.eq('user_id', me())
		.eq('kind', kind)
		.order('created_at', { ascending: false });
	if (error) throw error;
	return data as SavedRoute[];
}

/** Routes someone shared to the community, newest first. */
export async function listSharedBy(userId: string): Promise<SavedRoute[]> {
	const { data, error } = await db()
		.from('routes')
		.select(COLUMNS)
		.eq('user_id', userId)
		.eq('is_public', true)
		.order('created_at', { ascending: false });
	if (error) throw error;
	return data as SavedRoute[];
}

/** Your latest routes, recorded or planned. */
export async function listRecent(limit = 5): Promise<SavedRoute[]> {
	const { data, error } = await db()
		.from('routes')
		.select(COLUMNS)
		.eq('user_id', me())
		.order('created_at', { ascending: false })
		.limit(limit);
	if (error) throw error;
	return data as SavedRoute[];
}

/** Shared routes (and your own) that start within about `km` of a point, closest first. */
export async function listNearby(at: LngLat, km = 5): Promise<SavedRoute[]> {
	const dLat = km / 111.32;
	const dLng = dLat / Math.cos((at[1] * Math.PI) / 180);
	// RLS already limits this to shared routes and your own
	const { data, error } = await db()
		.from('routes')
		.select(COLUMNS)
		.gte('start_lat', at[1] - dLat)
		.lte('start_lat', at[1] + dLat)
		.gte('start_lng', at[0] - dLng)
		.lte('start_lng', at[0] + dLng)
		.limit(50);
	if (error) throw error;
	return (data as SavedRoute[])
		.map((r) => ({ r, d: distance(at, r.coordinates[0]) }))
		.filter(({ d }) => d <= km * 1000)
		.sort((a, b) => a.d - b.d)
		.slice(0, 20)
		.map(({ r }) => r);
}

/** Shared routes (and your own) whose name contains the text. */
export async function searchRoutes(text: string): Promise<SavedRoute[]> {
	// escape LIKE wildcards so "a_b" matches literally
	const needle = text.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
	if (!needle) return [];
	const { data, error } = await db()
		.from('routes')
		.select(COLUMNS)
		.ilike('name', `%${needle}%`)
		.order('created_at', { ascending: false })
		.limit(20);
	if (error) throw error;
	return data as SavedRoute[];
}

/** Community routes you bookmarked. */
export async function listBookmarked(): Promise<SavedRoute[]> {
	const { data, error } = await db()
		.from('saved_routes')
		.select(`route:routes(${COLUMNS})`)
		.eq('user_id', me())
		.order('created_at', { ascending: false });
	if (error) throw error;
	// a bookmarked route that was since made private comes back as null
	return (data as unknown as { route: SavedRoute | null }[]).flatMap((r) =>
		r.route ? [r.route] : []
	);
}

export async function bookmarkIds(): Promise<Set<string>> {
	if (!auth.user) return new Set();
	const { data, error } = await db().from('saved_routes').select('route_id').eq('user_id', me());
	if (error) throw error;
	return new Set(data.map((r) => r.route_id as string));
}

export async function setBookmark(routeId: string, on: boolean) {
	const table = db().from('saved_routes');
	const { error } = on
		? await table.insert({ route_id: routeId })
		: await table.delete().eq('user_id', me()).eq('route_id', routeId);
	if (error) throw error;
}

export async function getRoute(id: string): Promise<SavedRoute> {
	const { data, error } = await db().from('routes').select(COLUMNS).eq('id', id).single();
	if (error) throw error;
	return data as SavedRoute;
}

/** Save a route and return its id. */
export async function createRoute(route: NewRoute): Promise<string> {
	const { data, error } = await db().from('routes').insert(route).select('id').single();
	if (error) throw error;
	return data.id as string;
}

export async function setPublic(id: string, isPublic: boolean) {
	const { error } = await db().from('routes').update({ is_public: isPublic }).eq('id', id);
	if (error) throw error;
}

export async function deleteRoute(id: string) {
	const { error } = await db().from('routes').delete().eq('id', id);
	if (error) throw error;
}

/** Turn a saved route into the shape the map and navigation use. */
export function toMapRoute(r: SavedRoute): Route {
	const first = r.coordinates[0];
	const last = r.coordinates.at(-1) ?? first;
	return {
		from: r.waypoints[0] ?? { name: 'Start', coord: first },
		to: r.waypoints.at(-1) ?? { name: 'End', coord: last },
		coordinates: r.coordinates,
		distance: r.distance_m,
		duration: r.duration_s,
		steps: r.steps,
		source: 'saved'
	};
}

/** SVG path of the route scaled into RouteThumb's 100 × 50 box. */
export function thumbPath(coords: LngLat[]): string {
	if (coords.length < 2) return 'M50 25 L50 25';
	const step = Math.max(1, Math.floor(coords.length / 60));
	const pts = coords.filter((_, i) => i % step === 0 || i === coords.length - 1);

	const lngs = pts.map((p) => p[0]);
	const lats = pts.map((p) => p[1]);
	const minLng = Math.min(...lngs);
	const minLat = Math.min(...lats);
	// shrink longitude by cos(latitude) so the shape isn't stretched
	const kx = Math.cos((minLat * Math.PI) / 180);
	const w = (Math.max(...lngs) - minLng) * kx || 1e-9;
	const h = Math.max(...lats) - minLat || 1e-9;

	// pins are drawn ~10 units tall above each point, so leave room at the top
	const box = { x: 8, y: 12, w: 84, h: 34 };
	const scale = Math.min(box.w / w, box.h / h);
	const ox = box.x + (box.w - w * scale) / 2;
	const oy = box.y + (box.h - h * scale) / 2;

	return pts
		.map(([lng, lat], i) => {
			const x = ox + (lng - minLng) * kx * scale;
			const y = oy + h * scale - (lat - minLat) * scale;
			return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
		})
		.join(' ');
}
