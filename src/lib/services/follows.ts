/**
 * Following (table in supabase/03_follows.sql).
 * follows has two links to profiles, so every join names its foreign key.
 */
import { auth } from '#lib/stores/auth.svelte.ts';
import { supabase } from '#lib/supabase.ts';

export interface Person {
	id: string;
	username: string;
	total_km: number;
}

const PERSON = 'id, username, total_km';

function db() {
	if (!supabase) throw new Error('Accounts are not set up');
	return supabase;
}

function me() {
	if (!auth.user) throw new Error('Not logged in');
	return auth.user.id;
}

/** People who follow you. */
export async function listFollowers(): Promise<Person[]> {
	const { data, error } = await db()
		.from('follows')
		.select(`person:profiles!follows_follower_id_fkey(${PERSON})`)
		.eq('following_id', me())
		.order('created_at', { ascending: false });
	if (error) throw error;
	return (data as unknown as { person: Person }[]).map((r) => r.person);
}

/** People you follow. */
export async function listFollowing(): Promise<Person[]> {
	const { data, error } = await db()
		.from('follows')
		.select(`person:profiles!follows_following_id_fkey(${PERSON})`)
		.eq('follower_id', me())
		.order('created_at', { ascending: false });
	if (error) throw error;
	return (data as unknown as { person: Person }[]).map((r) => r.person);
}

/** Find people by username (not including you). */
export async function searchPeople(query: string): Promise<Person[]> {
	// escape LIKE wildcards so "a_b" matches literally
	const needle = query.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
	if (!needle) return [];
	const { data, error } = await db()
		.from('profiles')
		.select(PERSON)
		.ilike('username', `%${needle}%`)
		.neq('id', me())
		.order('username')
		.limit(20);
	if (error) throw error;
	return data as Person[];
}

export async function follow(id: string) {
	const { error } = await db().from('follows').insert({ following_id: id });
	if (error) throw error;
}

export async function unfollow(id: string) {
	const { error } = await db()
		.from('follows')
		.delete()
		.eq('follower_id', me())
		.eq('following_id', id);
	if (error) throw error;
}
