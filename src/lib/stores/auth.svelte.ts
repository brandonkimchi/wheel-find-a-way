import type { User } from '@supabase/supabase-js';
import { location } from '#lib/stores/location.svelte.ts';
import { supabase } from '#lib/supabase.ts';

/** A row of the `profiles` table (see supabase/schema.sql). */
export interface Profile {
	id: string;
	username: string;
	total_km: number;
	avatar_url: string | null;
}

/** The signed-in user and their profile, kept in sync with Supabase. */
class AuthState {
	user = $state<User | null>(null);
	profile = $state<Profile | null>(null);
	/** false until Supabase has told us whether there is a saved session */
	ready = $state(!supabase);

	constructor() {
		supabase?.auth.onAuthStateChange((event, session) => {
			this.user = session?.user ?? null;
			// the next person on this phone shouldn't see where you last were
			if (event === 'SIGNED_OUT') location.forgetLast();
			this.ready = true;
			// Supabase warns against awaiting its own calls inside this callback.
			setTimeout(() => this.loadProfile(), 0);
		});
	}

	async loadProfile() {
		if (!supabase || !this.user) {
			this.profile = null;
			return;
		}
		const { data, error } = await supabase
			.from('profiles')
			.select('id, username, total_km, avatar_url')
			.eq('id', this.user.id)
			.single();
		if (error) console.error('Could not load profile:', error.message);
		this.profile = data;
	}

	async signOut() {
		await supabase?.auth.signOut();
	}
}

export const auth = new AuthState();
