<script lang="ts">
	// 1. Home Feed — routes people shared to the community
	import { resolve } from '$app/paths';
	import FeedCard from '#lib/components/FeedCard.svelte';
	import { bookmarkIds, listFeed, setBookmark, type SavedRoute } from '#lib/services/routes.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { supabase } from '#lib/supabase.ts';

	let routes = $state<SavedRoute[] | null>(null);
	let saved = $state(new Set<string>());
	let failed = $state(false);

	// Load once we know who's logged in (the feed is for signed-in users).
	$effect(() => {
		if (!auth.user) return;
		Promise.all([listFeed(), bookmarkIds()])
			.then(([r, ids]) => {
				routes = r;
				saved = ids;
			})
			.catch((e) => {
				console.error('Feed failed to load:', e);
				failed = true;
			});
	});

	async function toggle(id: string) {
		const on = !saved.has(id);
		try {
			await setBookmark(id, on);
			saved = new Set(on ? [...saved, id] : [...saved].filter((x) => x !== id));
			toast.show(on ? 'Saved to your routes' : 'Removed from saved');
		} catch (e) {
			console.error('Bookmark failed:', e);
			toast.show('Could not update bookmark');
		}
	}
</script>

<div class="feed">
	{#if !supabase}
		<p class="empty">Accounts aren't set up yet.</p>
	{:else if auth.ready && !auth.user}
		<p class="empty">
			<a href={resolve('/login')}>Log in</a> to see routes shared by the community.
		</p>
	{:else if failed}
		<p class="empty">Couldn't load the feed. Check your connection and try again.</p>
	{:else if routes && routes.length === 0}
		<p class="empty">
			No shared routes yet. Record a ride or plan a route, then tap “Share to community”.
		</p>
	{:else if routes}
		{#each routes as route (route.id)}
			<FeedCard
				{route}
				bookmarked={route.user_id === auth.user?.id ? null : saved.has(route.id)}
				onbookmark={() => toggle(route.id)}
			/>
		{/each}
	{/if}
</div>

<style>
	.feed {
		flex: 1;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		padding: var(--sp-3);
	}
	.empty {
		margin: auto;
		max-width: 280px;
		text-align: center;
		color: var(--text-muted);
	}
	.empty a {
		color: var(--accent);
		font-weight: 600;
	}
</style>
