<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Bookmark, CircleUser, MessageSquare, Send, Share, Star } from '@lucide/svelte';
	import type { FeedPost, RideComment } from '#lib/types.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { supabase } from '#lib/supabase.ts';
	import { addComment, loadComments, rateRide, setSaved, timeAgo } from '#lib/services/feed.ts';
	import RouteThumb from './RouteThumb.svelte';

	let { post }: { post: FeedPost } = $props();

	// Local copies so taps update the card immediately; re-synced whenever the
	// feed reloads (e.g. after sign-in, when "my rating" and bookmarks arrive).
	let rating = $state(0);
	let ratingCount = $state(0);
	let myRating = $state<number | undefined>(undefined);
	let commentCount = $state(0);
	let saved = $state(false);
	$effect(() => {
		rating = post.rating;
		ratingCount = post.ratingCount;
		myRating = post.myRating;
		commentCount = post.comments;
		saved = post.saved ?? false;
	});

	let ratingOpen = $state(false);
	let commentsOpen = $state(false);
	let comments = $state<RideComment[] | null>(null);
	let draft = $state('');
	let posting = $state(false);

	/** Can this card talk to the database as a signed-in user? Explains why not otherwise. */
	function canAct(what: string): boolean {
		if (post.sample) {
			toast.show(`This is a sample ride — ${what} works on real ones`);
			return false;
		}
		if (!supabase) {
			toast.show("Accounts aren't set up yet");
			return false;
		}
		if (!auth.user) {
			toast.show(`Log in to ${what}`);
			goto(resolve('/login'));
			return false;
		}
		return true;
	}

	async function rate(value: number) {
		ratingOpen = false;
		if (!(await rateRide(post.id, value))) return toast.show('Could not save your rating');
		// Fold the new rating into the displayed average.
		const total = rating * ratingCount - (myRating ?? 0) + value;
		if (myRating === undefined) ratingCount += 1;
		rating = Math.round((total / ratingCount) * 10) / 10;
		myRating = value;
		toast.show(`Rated ${value} star${value === 1 ? '' : 's'}`);
	}

	async function toggleComments() {
		if (post.sample) return toast.show('Comments work on real rides');
		commentsOpen = !commentsOpen;
		if (commentsOpen && comments === null) comments = await loadComments(post.id);
	}

	async function postComment(e: SubmitEvent) {
		e.preventDefault();
		if (!draft.trim() || !canAct('comment')) return;
		posting = true;
		const c = await addComment(post.id, draft);
		posting = false;
		if (!c) return toast.show('Could not post your comment');
		comments = [...(comments ?? []), c];
		commentCount += 1;
		draft = '';
	}

	async function toggleSaved() {
		if (!canAct('save rides')) return;
		saved = !saved;
		if (!(await setSaved(post.id, saved))) {
			saved = !saved;
			return toast.show('Could not update saved rides');
		}
		toast.show(saved ? 'Saved to your routes' : 'Removed from saved');
	}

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
		{#if post.createdAt}
			<time class="when" datetime={post.createdAt}>{timeAgo(post.createdAt)}</time>
		{/if}
	</header>

	<p class="route">{post.from} → {post.to}</p>
	<p class="meta">{post.km} km · {post.minutes} mins</p>

	<RouteThumb path={post.path} />

	<footer class="actions">
		<button
			class="pill"
			class:on={myRating !== undefined}
			type="button"
			aria-expanded={ratingOpen}
			aria-label={ratingCount
				? `Rating ${rating}, ${ratingCount} ratings. Rate this ride`
				: 'Rate this ride'}
			onclick={() => {
				if (canAct('rate rides')) ratingOpen = !ratingOpen;
			}}
		>
			<Star size={18} fill={myRating !== undefined ? 'currentColor' : 'none'} />
			{ratingCount ? `${rating} (${ratingCount})` : 'Rate'}
		</button>
		<button
			class="pill"
			class:on={commentsOpen}
			type="button"
			aria-expanded={commentsOpen}
			aria-label="{commentCount} comments"
			onclick={toggleComments}
		>
			<MessageSquare size={18} />
			{commentCount}
		</button>
		<span class="spacer"></span>
		<button
			class="round"
			class:on={saved}
			type="button"
			aria-label={saved ? 'Remove bookmark' : 'Bookmark route'}
			aria-pressed={saved}
			onclick={toggleSaved}
		>
			<Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
		</button>
		<button class="round" type="button" aria-label="Share route" onclick={share}>
			<Share size={20} />
		</button>
	</footer>

	{#if ratingOpen}
		<div class="stars" role="radiogroup" aria-label="Your rating">
			{#each [1, 2, 3, 4, 5] as n (n)}
				<button
					type="button"
					role="radio"
					aria-checked={myRating === n}
					aria-label="{n} star{n === 1 ? '' : 's'}"
					class:lit={myRating !== undefined && n <= myRating}
					onclick={() => rate(n)}
				>
					<Star
						size={28}
						fill={myRating !== undefined && n <= myRating ? 'currentColor' : 'none'}
					/>
				</button>
			{/each}
			<span class="hint">{myRating ? 'Tap to change' : 'Tap to rate'}</span>
		</div>
	{/if}

	{#if commentsOpen}
		<section class="comments" aria-label="Comments">
			{#if comments === null}
				<p class="muted">Loading comments…</p>
			{:else}
				{#each comments as c (c.id)}
					<div class="comment" class:mine={c.mine}>
						<span class="who">{c.author}</span>
						<span class="muted"> · {timeAgo(c.createdAt)}</span>
						<p>{c.body}</p>
					</div>
				{:else}
					<p class="muted">No comments yet — be the first.</p>
				{/each}
			{/if}
			<form class="compose" onsubmit={postComment}>
				<input
					type="text"
					placeholder={auth.user ? 'Add a comment' : 'Log in to comment'}
					maxlength="500"
					bind:value={draft}
					disabled={posting}
				/>
				<button type="submit" aria-label="Post comment" disabled={posting || !draft.trim()}>
					<Send size={18} />
				</button>
			</form>
		</section>
	{/if}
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
		flex: 1;
		font-size: var(--fs-lg);
		font-weight: 700;
	}
	.when {
		color: var(--text-muted);
		font-size: var(--fs-xs);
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
	.pill.on,
	.round.on {
		color: var(--accent);
		border-color: var(--accent);
	}

	.stars {
		display: flex;
		align-items: center;
		gap: var(--sp-1);
		margin-top: var(--sp-3);
		padding: var(--sp-2);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
	}
	.stars button {
		width: var(--tap);
		height: var(--tap);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: none;
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}
	.stars button.lit {
		color: var(--warn);
	}
	.hint {
		margin-left: auto;
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}

	.comments {
		margin-top: var(--sp-3);
		padding-top: var(--sp-3);
		border-top: 1px solid var(--border);
	}
	.comment {
		padding: var(--sp-2) 0;
		font-size: var(--fs-sm);
	}
	.comment + .comment {
		border-top: 1px solid var(--border);
	}
	.comment p {
		margin: 2px 0 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.who {
		font-weight: 700;
	}
	.mine .who {
		color: var(--accent);
	}
	.muted {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.compose {
		display: flex;
		gap: var(--sp-2);
		margin-top: var(--sp-2);
	}
	.compose input {
		flex: 1;
		min-width: 0;
		height: 40px;
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font: inherit;
		font-size: var(--fs-sm);
	}
	.compose button {
		width: 40px;
		height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: none;
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--accent-ink);
		cursor: pointer;
	}
	.compose button:disabled {
		opacity: 0.4;
		cursor: default;
	}
</style>
