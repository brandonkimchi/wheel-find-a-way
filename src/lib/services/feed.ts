import { supabase } from '#lib/supabase.ts';
import { auth } from '#lib/stores/auth.svelte.ts';
import { FEED } from '#lib/mocks/data.ts';
import { routeToThumbPath } from '#lib/geo.ts';
import type { FeedPost, LngLat, RideComment, Route } from '#lib/types.ts';

/** A row of the `ride_feed` view (see supabase/schema.sql). */
interface FeedRow {
	id: string;
	user_id: string;
	username: string;
	from_name: string;
	to_name: string;
	distance_m: number;
	duration_s: number;
	coordinates: LngLat[];
	created_at: string;
	rating: number;
	rating_count: number;
	comment_count: number;
}

interface CommentRow {
	id: string;
	user_id: string;
	body: string;
	created_at: string;
	profiles: { username: string } | null;
}

export type FeedSource = 'supabase' | 'mock';

function toPost(r: FeedRow): FeedPost {
	return {
		id: r.id,
		author: r.username ?? 'Rider',
		from: r.from_name,
		to: r.to_name,
		km: Math.round((r.distance_m / 1000) * 10) / 10,
		minutes: Math.max(1, Math.round(r.duration_s / 60)),
		rating: Number(r.rating) || 0,
		ratingCount: Number(r.rating_count) || 0,
		comments: Number(r.comment_count) || 0,
		path: routeToThumbPath(r.coordinates ?? []),
		createdAt: r.created_at
	};
}

function toComment(c: CommentRow): RideComment {
	return {
		id: c.id,
		author: c.profiles?.username ?? 'Rider',
		mine: c.user_id === auth.user?.id,
		body: c.body,
		createdAt: c.created_at
	};
}

/** Fill in `myRating` and `saved` for the signed-in user. */
async function addMine(posts: FeedPost[]): Promise<FeedPost[]> {
	if (!supabase || !auth.user || posts.length === 0) return posts;
	const ids = posts.map((p) => p.id);
	const [ratings, saved] = await Promise.all([
		supabase
			.from('ride_ratings')
			.select('ride_id, value')
			.eq('user_id', auth.user.id)
			.in('ride_id', ids),
		supabase.from('saved_rides').select('ride_id').eq('user_id', auth.user.id).in('ride_id', ids)
	]);
	const myRating = new Map(
		(ratings.data ?? []).map((r) => [r.ride_id as string, r.value as number])
	);
	const mySaved = new Set((saved.data ?? []).map((s) => s.ride_id as string));
	return posts.map((p) => ({ ...p, myRating: myRating.get(p.id), saved: mySaved.has(p.id) }));
}

/**
 * Newest rides for the home feed. Falls back to the sample posts when Supabase
 * isn't configured (no keys yet) or the query fails, so the screen always renders.
 */
export async function loadFeed(limit = 30): Promise<{ posts: FeedPost[]; source: FeedSource }> {
	const mock = { posts: FEED.map((p) => ({ ...p, sample: true })), source: 'mock' as const };
	if (!supabase) return mock;
	const { data, error } = await supabase
		.from('ride_feed')
		.select('*')
		.order('created_at', { ascending: false })
		.limit(limit);
	if (error) {
		console.error('Could not load the feed:', error.message);
		return mock;
	}
	return { posts: await addMine((data as FeedRow[]).map(toPost)), source: 'supabase' };
}

/** The signed-in user's bookmarked rides, newest bookmark first. */
export async function loadSavedRides(): Promise<FeedPost[]> {
	if (!supabase || !auth.user) return [];
	const { data: saved, error } = await supabase
		.from('saved_rides')
		.select('ride_id, created_at')
		.eq('user_id', auth.user.id)
		.order('created_at', { ascending: false });
	if (error || !saved?.length) return [];
	const ids = saved.map((s) => s.ride_id as string);
	const { data } = await supabase.from('ride_feed').select('*').in('id', ids);
	const byId = new Map((data as FeedRow[] | null)?.map((r) => [r.id, r]));
	const posts = ids.flatMap((id) => (byId.has(id) ? [toPost(byId.get(id)!)] : []));
	return (await addMine(posts)).map((p) => ({ ...p, saved: true }));
}

/**
 * Record a finished ride for the signed-in user.
 * Returns true when it was saved; false when there is no account or no Supabase.
 */
export async function saveRide(route: Route): Promise<boolean> {
	if (!supabase || !auth.user) return false;
	const { error } = await supabase.from('rides').insert({
		user_id: auth.user.id,
		from_name: route.from.name,
		to_name: route.to.name,
		distance_m: route.distance,
		duration_s: route.duration,
		coordinates: route.coordinates
	});
	if (error) {
		console.error('Could not save the ride:', error.message);
		return false;
	}
	// total_km changed server-side; refresh the profile so the Profile screen agrees.
	void auth.loadProfile();
	return true;
}

/** Rate a ride 1–5 (replaces the user's previous rating). */
export async function rateRide(rideId: string, value: number): Promise<boolean> {
	if (!supabase || !auth.user) return false;
	const { error } = await supabase
		.from('ride_ratings')
		.upsert({ ride_id: rideId, user_id: auth.user.id, value }, { onConflict: 'ride_id,user_id' });
	if (error) console.error('Could not rate the ride:', error.message);
	return !error;
}

const COMMENT_FIELDS = 'id, user_id, body, created_at, profiles(username)';

/** Comments on a ride, oldest first. */
export async function loadComments(rideId: string): Promise<RideComment[]> {
	if (!supabase) return [];
	const { data, error } = await supabase
		.from('ride_comments')
		.select(COMMENT_FIELDS)
		.eq('ride_id', rideId)
		.order('created_at', { ascending: true });
	if (error) {
		console.error('Could not load comments:', error.message);
		return [];
	}
	return (data as unknown as CommentRow[]).map(toComment);
}

/** Post a comment; returns it (with the author) or null on failure. */
export async function addComment(rideId: string, body: string): Promise<RideComment | null> {
	if (!supabase || !auth.user) return null;
	const { data, error } = await supabase
		.from('ride_comments')
		.insert({ ride_id: rideId, user_id: auth.user.id, body: body.trim() })
		.select(COMMENT_FIELDS)
		.single();
	if (error) {
		console.error('Could not post the comment:', error.message);
		return null;
	}
	return toComment(data as unknown as CommentRow);
}

/** Bookmark or un-bookmark a ride for the signed-in user. */
export async function setSaved(rideId: string, saved: boolean): Promise<boolean> {
	if (!supabase || !auth.user) return false;
	const q = saved
		? supabase.from('saved_rides').upsert({ ride_id: rideId, user_id: auth.user.id })
		: supabase.from('saved_rides').delete().eq('ride_id', rideId).eq('user_id', auth.user.id);
	const { error } = await q;
	if (error) console.error('Could not update saved rides:', error.message);
	return !error;
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", else a short date. */
export function timeAgo(iso: string | undefined, now = Date.now()): string {
	if (!iso) return '';
	const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
	if (s < 60) return 'just now';
	if (s < 3600) return `${Math.floor(s / 60)} min ago`;
	if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
	if (s < 86400 * 14) return `${Math.floor(s / 86400)} d ago`;
	return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
