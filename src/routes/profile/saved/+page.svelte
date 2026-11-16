<script lang="ts">
	// Profile → Saved routes: the rides this user bookmarked from the feed.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Bookmark, ChevronLeft } from '@lucide/svelte';
	import FeedCard from '#lib/components/FeedCard.svelte';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { supabase } from '#lib/supabase.ts';
	import { loadSavedRides } from '#lib/services/feed.ts';
	import type { FeedPost } from '#lib/types.ts';

	let posts = $state<FeedPost[] | null>(null);

	$effect(() => {
		if (!auth.ready) return;
		if (supabase && !auth.user) {
			goto(resolve('/login'), { replaceState: true });
			return;
		}
		loadSavedRides().then((p) => (posts = p));
	});
</script>

<div class="saved">
	<button class="back" type="button" onclick={() => goto(resolve('/profile'))}>
		<ChevronLeft size={20} /> Profile
	</button>
	<h2>Saved routes</h2>

	{#if !supabase}
		<p class="muted">Accounts aren't set up yet.</p>
	{:else if posts === null}
		<p class="muted">Loading…</p>
	{:else}
		{#each posts as post (post.id)}
			<FeedCard {post} />
		{:else}
			<div class="empty">
				<Bookmark size={48} strokeWidth={1.4} />
				<p>Nothing saved yet. Tap the bookmark on a ride in the feed.</p>
			</div>
		{/each}
	{/if}
</div>

<style>
	.saved {
		flex: 1;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		padding: var(--sp-3);
	}
	.back {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		padding: 0;
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 700;
		cursor: pointer;
	}
	h2 {
		margin: 0;
		font-size: var(--fs-lg);
	}
	.muted {
		margin: 0;
		color: var(--text-muted);
	}
	.empty {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		color: var(--text-muted);
		text-align: center;
	}
	.empty p {
		margin: 0;
		max-width: 260px;
	}
</style>
