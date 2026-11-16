<script lang="ts">
	// 1. Home Feed — routes people shared to the community, from everyone or just people you follow
	import { resolve } from '$app/paths';
	import FeedCard from '#lib/components/FeedCard.svelte';
	import PillTabs from '#lib/components/PillTabs.svelte';
	import { listFollowing } from '#lib/services/follows.ts';
	import { bookmarkIds, listFeed, setBookmark, type SavedRoute } from '#lib/services/routes.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { supabase } from '#lib/supabase.ts';

	let routes = $state<SavedRoute[] | null>(null);
	let saved = $state(new Set<string>());
	let failed = $state(false);

	type Tab = 'everyone' | 'following';
	const TABS: { id: Tab; label: string }[] = [
		{ id: 'everyone', label: 'Everyone' },
		{ id: 'following', label: 'Following' }
	];
	const TAB_KEY = 'wfaw.feedTab';
	let tab = $state<Tab>(savedTab());

	/** the tab picked last time on this device */
	function savedTab(): Tab {
		try {
			return localStorage.getItem(TAB_KEY) === 'following' ? 'following' : 'everyone';
		} catch {
			return 'everyone';
		}
	}

	async function load(current: Tab) {
		const authors = current === 'following' ? (await listFollowing()).map((p) => p.id) : undefined;
		return listFeed(authors);
	}

	// Load once we know who's logged in (the feed is for signed-in users), and on tab change.
	$effect(() => {
		if (!auth.user) return;
		const current = tab;
		try {
			localStorage.setItem(TAB_KEY, current);
		} catch {
			// not remembered, but the tab still works
		}
		routes = null;
		failed = false;
		Promise.all([load(current), bookmarkIds()])
			.then(([r, ids]) => {
				if (tab !== current) return; // switched tabs while loading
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

{#if auth.user}
	<PillTabs tabs={TABS} bind:value={tab} />
{/if}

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
			{#if tab === 'following'}
				No shared routes from people you follow yet.
				<a href={resolve('/profile/friends')}>Find people to follow</a>
			{:else}
				No shared routes yet. Record a ride or plan a route, then tap “Share to community”.
			{/if}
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
