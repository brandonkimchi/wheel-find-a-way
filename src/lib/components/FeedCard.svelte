<script lang="ts">
	import { Bookmark, CircleUser, MessageSquare, Share, Star } from '@lucide/svelte';
	import type { FeedPost } from '#lib/mocks/data.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import RouteThumb from './RouteThumb.svelte';

	let { post }: { post: FeedPost } = $props();
	let saved = $state(false);

	async function share() {
		const text = `${post.from} → ${post.to} · ${post.km} km on WheelFindAWay`;
		if (navigator.share) {
			await navigator.share({ title: 'WheelFindAWay route', text }).catch(() => {});
		} else {
			toast.show('Sharing not supported in this browser');
		}
	}
</script>

<article class="card">
	<header class="author">
		<CircleUser size={36} strokeWidth={1.6} />
		<span class="name">{post.author}</span>
	</header>

	<p class="route">{post.from} → {post.to}</p>
	<p class="meta">{post.km} km · {post.minutes} mins</p>

	<RouteThumb path={post.path} />

	<footer class="actions">
		<button
			class="pill"
			type="button"
			aria-label="Rating {post.rating}, {post.ratingCount} ratings"
		>
			<Star size={18} />
			{post.rating} ({post.ratingCount})
		</button>
		<button class="pill" type="button" aria-label="{post.comments} comments">
			<MessageSquare size={18} />
			{post.comments}
		</button>
		<span class="spacer"></span>
		<button
			class="round"
			class:on={saved}
			type="button"
			aria-label={saved ? 'Remove bookmark' : 'Bookmark route'}
			aria-pressed={saved}
			onclick={() => {
				saved = !saved;
				toast.show(saved ? 'Saved to your routes' : 'Removed from saved');
			}}
		>
			<Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
		</button>
		<button class="round" type="button" aria-label="Share route" onclick={share}>
			<Share size={20} />
		</button>
	</footer>
</article>

<style>
	.card {
		padding: var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.author {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
	}
	.name {
		font-size: var(--fs-lg);
		font-weight: 700;
	}
	.route {
		margin: var(--sp-3) 0 0;
		font-weight: 700;
	}
	.meta {
		margin: 2px 0 var(--sp-3);
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
	}
	.spacer {
		flex: 1;
	}
	.pill,
	.round {
		height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-1);
		border: 1.5px solid var(--border-strong);
		background: var(--surface);
		font-size: var(--fs-sm);
		font-weight: 700;
		cursor: pointer;
	}
	.pill {
		padding: 0 var(--sp-3);
		border-radius: var(--radius-sm);
	}
	.round {
		width: 40px;
		border-radius: 50%;
	}
	.round.on {
		color: var(--accent);
		border-color: var(--accent);
	}
</style>
