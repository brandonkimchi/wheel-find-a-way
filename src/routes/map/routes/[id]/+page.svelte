<script lang="ts">
	// Route details — the route on the map, who made it, and what you can do with it.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy } from 'svelte';
	import {
		Bike,
		Bookmark,
		ChevronLeft,
		MapPin,
		MessageSquare,
		Share,
		Star,
		Trash2
	} from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Button from '#lib/components/Button.svelte';
	import RouteReviews from '#lib/components/RouteReviews.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { formatDistance, formatDuration } from '#lib/geo.ts';
	import {
		bookmarkIds,
		deleteRoute,
		getRoute,
		setBookmark,
		setPublic,
		toMapRoute,
		type SavedRoute
	} from '#lib/services/routes.ts';
	import { shareRoute } from '#lib/services/share.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';

	let route = $state<SavedRoute | null>(null);
	let bookmarked = $state(false);
	let missing = $state(false);
	let busy = $state(false);

	const mine = $derived(route?.user_id === auth.user?.id);

	$effect(() => {
		const id = page.params.id;
		if (!auth.user || !id) return;
		Promise.all([getRoute(id), bookmarkIds()])
			.then(([r, ids]) => {
				route = r;
				bookmarked = ids.has(r.id);
				mapView.setRoute(toMapRoute(r), true);
			})
			.catch((e) => {
				console.error('Route failed to load:', e);
				missing = true;
			});
	});

	$effect(() => {
		if (auth.ready && !auth.user) goto(resolve('/login'), { replaceState: true });
	});

	onDestroy(() => mapView.clear());

	/** a review changed: reload the route for its new average */
	async function refreshRating() {
		if (!route) return;
		try {
			const fresh = await getRoute(route.id);
			route.rating_avg = fresh.rating_avg;
			route.rating_count = fresh.rating_count;
			route.comment_count = fresh.comment_count;
		} catch (e) {
			console.error('Route refresh failed:', e);
		}
	}

	function back() {
		if (history.length > 1) history.back();
		else goto(resolve('/profile/saved'));
	}

	async function run(action: () => Promise<void>, failMessage: string) {
		busy = true;
		try {
			await action();
		} catch (e) {
			console.error(e);
			toast.show(failMessage);
		} finally {
			busy = false;
		}
	}

	const toggleBookmark = () =>
		run(async () => {
			await setBookmark(route!.id, !bookmarked);
			bookmarked = !bookmarked;
			toast.show(bookmarked ? 'Saved to your routes' : 'Removed from saved');
		}, 'Could not update bookmark');

	const togglePublic = () =>
		run(async () => {
			await setPublic(route!.id, !route!.is_public);
			route!.is_public = !route!.is_public;
			toast.show(route!.is_public ? 'Shared to the community feed' : 'Removed from the feed');
		}, 'Could not update sharing');

	/** Hand the route to the Navigate screen, which can start turn-by-turn. */
	function openInMap() {
		// the path is resolved; the rule just can't see through the added ?route= query
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		goto(`${resolve('/map/navigate')}?route=${route!.id}`);
	}

	const remove = () => {
		if (!confirm(`Delete “${route!.name}”?`)) return;
		run(async () => {
			await deleteRoute(route!.id);
			toast.show('Route deleted');
			await goto(resolve('/profile/saved'), { replaceState: true });
		}, 'Could not delete route');
	};
</script>

<Panel>
	<header class="head">
		<button type="button" class="icon" aria-label="Back" onclick={back}>
			<ChevronLeft size={26} />
		</button>
		{#if route}
			<Avatar url={route.author?.avatar_url} size={34} />
			<div class="titles">
				<a class="author" href={resolve('/people/[id]', { id: route.user_id })}>
					{route.author?.username ?? 'Unknown'}
				</a>
				<span class="name">{route.name}</span>
			</div>
		{/if}
	</header>

	{#if missing}
		<p class="note">This route doesn't exist or isn't shared.</p>
	{:else if !route}
		<p class="note">Loading…</p>
	{:else}
		<div class="actions">
			<a class="pill" href="#reviews" aria-label="Rating, {route.rating_count ?? 0} ratings">
				<Star size={18} />
				{route.rating_count
					? `${Number(route.rating_avg).toFixed(1)} (${route.rating_count})`
					: 'No ratings'}
			</a>
			<a class="pill" href="#reviews" aria-label="{route.comment_count ?? 0} comments">
				<MessageSquare size={18} />
				{route.comment_count ?? 0}
			</a>
			<span class="spacer"></span>
			{#if mine}
				<label class="share-toggle">
					<input
						type="checkbox"
						checked={route.is_public}
						disabled={busy}
						onchange={togglePublic}
					/>
					Share to community
				</label>
			{:else}
				<button
					type="button"
					class="round"
					class:on={bookmarked}
					aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark route'}
					aria-pressed={bookmarked}
					disabled={busy}
					onclick={toggleBookmark}
				>
					<Bookmark size={20} fill={bookmarked ? 'currentColor' : 'none'} />
				</button>
			{/if}
			<button
				type="button"
				class="round"
				aria-label="Share route"
				onclick={() => shareRoute(route!)}
			>
				<Share size={20} />
			</button>
			{#if mine}
				<button
					type="button"
					class="round danger"
					aria-label="Delete route"
					disabled={busy}
					onclick={remove}
				>
					<Trash2 size={20} />
				</button>
			{/if}
		</div>

		<div class="stats">
			<span><Bike size={22} /> {formatDuration(route.duration_s)}</span>
			<span><MapPin size={22} /> {formatDistance(route.distance_m)}</span>
		</div>

		<Button block variant="secondary" onclick={openInMap}>Open route in map</Button>

		<RouteReviews routeId={route.id} {mine} onchange={refreshRating} />
	{/if}
</Panel>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin-bottom: var(--sp-3);
	}
	.icon {
		display: flex;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
	}
	.titles {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	a.author {
		color: inherit;
		text-decoration: none;
	}
	.author {
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.name {
		font-size: var(--fs-sm);
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.note {
		color: var(--text-muted);
		text-align: center;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
	}
	.spacer {
		flex: 1;
	}
	/* own line under the buttons, so the row doesn't get crowded */
	.share-toggle {
		order: 10;
		flex-basis: 100%;
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		font-weight: 600;
	}
	.share-toggle input {
		width: 20px;
		height: 20px;
		accent-color: var(--accent);
	}
	.pill {
		height: 40px;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: inherit;
		font-size: var(--fs-sm);
		font-weight: 700;
		white-space: nowrap;
		text-decoration: none;
	}
	.round {
		width: 40px;
		height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1.5px solid var(--border-strong);
		border-radius: 50%;
		background: var(--surface);
		cursor: pointer;
	}
	.round.on {
		color: var(--accent);
		border-color: var(--accent);
	}
	.round.danger {
		color: var(--danger);
	}
	.stats {
		display: flex;
		justify-content: center;
		gap: var(--sp-6);
		margin: var(--sp-4) 0;
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.stats span {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
	}
</style>
