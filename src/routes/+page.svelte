<script lang="ts">
	// 1. Home Feed — community & friend posts
	import FeedCard from '#lib/components/FeedCard.svelte';
	import { FEED } from '#lib/mocks/data.ts';
</script>

<div class="feed">
	{#each FEED as post (post.id)}
		<FeedCard {post} />
	{/each}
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
</style>
