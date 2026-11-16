<script lang="ts">
	// 1. Home Feed — rides from the community (Supabase); sample posts until it's configured
	import { Bike } from '@lucide/svelte';
	import FeedCard from '#lib/components/FeedCard.svelte';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { loadFeed, type FeedSource } from '#lib/services/feed.ts';
	import type { FeedPost } from '#lib/types.ts';

	let posts = $state<FeedPost[]>([]);
	let source = $state<FeedSource | null>(null);

	// Load once Supabase has restored any saved session, and again on sign-in/out,
	// so "my rating" and bookmarks reflect the current user.
	$effect(() => {
		if (!auth.ready) return;
		void auth.user;
		loadFeed().then((r) => ({ posts, source } = r));
	});
</script>

<div class="feed">
	{#if source === null}
		<p class="status">Loading rides…</p>
	{:else}
		{#if source === 'mock'}
			<p class="status">Showing sample rides — connect Supabase to see real ones</p>
		{/if}
		{#each posts as post (post.id)}
			<FeedCard {post} />
		{:else}
			<div class="empty">
				<Bike size={48} strokeWidth={1.4} />
				<p>No rides yet. Finish a navigation and it will show up here.</p>
			</div>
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
	.status {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		text-align: center;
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
	}
</style>
