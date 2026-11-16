/**
 * Hazard reports (tables in supabase/04_hazards.sql).
 */
import { Ban, CloudRain, Construction, Ellipsis, MapPinOff, TriangleAlert } from '@lucide/svelte';
import { auth } from '#lib/stores/auth.svelte.ts';
import { supabase } from '#lib/supabase.ts';
import { distanceToLine } from '#lib/geo.ts';
import type { LngLat } from '#lib/types.ts';

export type HazardKind =
	'hazard' | 'closure' | 'construction' | 'map_issue' | 'bad_weather' | 'other';

/** The six report types from the sketch, in its order. */
export const HAZARD_KINDS: { kind: HazardKind; label: string; icon: typeof TriangleAlert }[] = [
	{ kind: 'hazard', label: 'Hazard', icon: TriangleAlert },
	{ kind: 'closure', label: 'Closure', icon: Ban },
	{ kind: 'construction', label: 'Construction', icon: Construction },
	{ kind: 'map_issue', label: 'Map Issue', icon: MapPinOff },
	{ kind: 'bad_weather', label: 'Bad Weather', icon: CloudRain },
	{ kind: 'other', label: 'Others', icon: Ellipsis }
];

export const kindLabel = (kind: HazardKind) =>
	HAZARD_KINDS.find((k) => k.kind === kind)?.label ?? 'Hazard';

export interface Hazard {
	id: string;
	user_id: string;
	kind: HazardKind;
	description: string;
	lng: number;
	lat: number;
	created_at: string;
	yes_votes: number;
	no_votes: number;
	last_seen_at: string;
	active: boolean;
}

function db() {
	if (!supabase) throw new Error('Accounts are not set up');
	return supabase;
}

function me() {
	if (!auth.user) throw new Error('Not logged in');
	return auth.user.id;
}

/** Active hazards inside a box: [[west, south], [east, north]]. */
export async function hazardsIn([[w, s], [e, n]]: [LngLat, LngLat]): Promise<Hazard[]> {
	const { data, error } = await db()
		.from('hazard_status')
		.select('*')
		.eq('active', true)
		.gte('lng', w)
		.lte('lng', e)
		.gte('lat', s)
		.lte('lat', n)
		.limit(200);
	if (error) throw error;
	return data as Hazard[];
}

/** Your reports, newest first, including ones no longer shown. */
export async function myHazards(): Promise<Hazard[]> {
	const { data, error } = await db()
		.from('hazard_status')
		.select('*')
		.eq('user_id', me())
		.order('created_at', { ascending: false });
	if (error) throw error;
	return data as Hazard[];
}

/** Ids of hazards you've already answered "Is it still there?" for. */
export async function answeredIds(): Promise<Set<string>> {
	if (!auth.user) return new Set();
	const { data, error } = await db().from('hazard_votes').select('hazard_id').eq('user_id', me());
	if (error) throw error;
	return new Set(data.map((r) => r.hazard_id as string));
}

/** Send a report; returns its id so it can be undone right away. */
export async function reportHazard(kind: HazardKind, description: string, at: LngLat) {
	const { data, error } = await db()
		.from('hazards')
		.insert({ kind, description: description.trim(), lng: at[0], lat: at[1] })
		.select('id')
		.single();
	if (error) throw error;
	return data.id as string;
}

/** Report kinds that physically block the path and deserve a mid-ride warning. */
export const OBSTRUCTION_KINDS: ReadonlySet<HazardKind> = new Set([
	'closure',
	'construction',
	'hazard'
]);

export async function answerHazard(id: string, stillThere: boolean) {
	const { error } = await db()
		.from('hazard_votes')
		.upsert({ hazard_id: id, user_id: me(), still_there: stillThere, created_at: new Date() });
	if (error) throw error;
}

export async function deleteHazard(id: string) {
	const { error } = await db().from('hazards').delete().eq('id', id);
	if (error) throw error;
}

/** Active hazards within `metres` of a route line (the map turns those stretches red). */
export function hazardsOnRoute(line: LngLat[], list: Hazard[], metres = 30): Hazard[] {
	if (line.length < 2) return [];
	return list.filter((h) => distanceToLine([h.lng, h.lat], line) <= metres);
}
