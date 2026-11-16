<script lang="ts">
	// 2B. Map View (Follow Route) — find a route (nearby, saved, recent or by name),
	// see the options on the map, then start riding it with turn-by-turn.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy } from 'svelte';
	import { Bike, Bookmark, MapPin, Route as RouteIcon } from '@lucide/svelte';
	import Button from '#lib/components/Button.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import { distance, formatDistance, formatDuration } from '#lib/geo.ts';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import {
		listBookmarked,
		listNearby,
		listRecent,
		searchRoutes,
		toMapRoute,
		type SavedRoute
	} from '#lib/services/routes.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { supabase } from '#lib/supabase.ts';

	/** 'browse' = search + chips + recent; 'pick' = routes on the map + Start */
	let step = $state<'browse' | 'pick'>('browse');
	let query = $state('');
	let recent = $state<SavedRoute[] | null>(null);

	/** the routes on offer in the pick step, and what they are */
	let routes = $state<SavedRoute[]>([]);
	let title = $state('');
	let loading = $state(false);

	const selected = $derived(routes[mapView.alternativeIndex] ?? null);
	const here = $derived(location.position ?? DEFAULT_ORIGIN.coord);

	$effect(() => {
		if (!auth.user) return;
		listRecent()
			.then((r) => (recent = r))
			.catch((e) => console.error('Recent routes failed to load:', e));
	});

	/** Show a list of routes on the map, with one selected. */
	async function show(label: string, load: () => Promise<SavedRoute[]>, selectId?: string) {
		if (!supabase) return toast.show('Accounts are not set up yet');
		if (!auth.user) {
			toast.show('Log in to find routes');
			return goto(resolve('/login'));
		}
		title = label;
		step = 'pick';
		loading = true;
		routes = [];
		mapView.clear();
		try {
			routes = await load();
			if (routes.length) {
				mapView.setAlternatives(routes.map(toMapRoute));
				const i = selectId ? routes.findIndex((r) => r.id === selectId) : 0;
				if (i > 0) mapView.chooseAlternative(i);
			}
		} catch (e) {
			console.error('Routes failed to load:', e);
			toast.show('Could not load routes');
		} finally {
			loading = false;
		}
	}

	const showNearby = () => show('Nearby routes', () => listNearby(here));
	const showSaved = () => show('Saved routes', listBookmarked);

	function onSearch(text: string) {
		if (text.trim()) show(`Routes matching “${text.trim()}”`, () => searchRoutes(text));
		else showNearby();
	}

	function back() {
		if (step === 'pick') {
			step = 'browse';
			mapView.clear();
		} else goto(resolve('/map'));
	}

	/** Ride it: hand the route to Navigate and go straight into turn-by-turn. */
	function start() {
		if (!selected) return;
		// the path is resolved; the rule just can't see through the added query
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		goto(`${resolve('/map/navigate')}?route=${selected.id}&start=1`);
	}

	/** how far the route's start is from you */
	const toStart = (r: SavedRoute) => formatDistance(distance(here, r.coordinates[0]));

	onDestroy(() => mapView.clear());
</script>

<Panel>
	{#if step === 'browse'}
		<SearchBar placeholder="Search Routes" bind:value={query} onback={back} onsubmit={onSearch} />

		<div class="chips">
			<Chip label="Nearby" icon={MapPin} onclick={showNearby} />
			<Chip label="Saved" icon={Bookmark} onclick={showSaved} />
		</div>

		<h3>Recent</h3>
		<ul class="list">
			{#if !auth.user}
				<li class="empty">Log in to see your routes.</li>
			{:else if recent === null}
				<li class="empty">Loading…</li>
			{:else}
				{#each recent as r (r.id)}
					<RecentItem
						title={r.name}
						minutes={Math.round(r.duration_s / 60)}
						km={Math.round(r.distance_m / 100) / 10}
						onclick={() => show('Your recent routes', () => Promise.resolve(recent!), r.id)}
					/>
				{:else}
					<li class="empty">Routes you record or plan will show up here.</li>
				{/each}
			{/if}
		</ul>
	{:else}
		<SearchBar placeholder="Search Routes" bind:value={query} onback={back} onsubmit={onSearch} />

		<h3>{title}</h3>
		{#if loading}
			<p class="empty">Looking for routes…</p>
		{:else if routes.length === 0}
			<p class="empty">
				{title === 'Nearby routes'
					? 'No shared routes start near you yet.'
					: title === 'Saved routes'
						? 'Bookmark routes in the Home Feed to find them here.'
						: 'No routes found.'}
			</p>
		{:else}
			<div class="routes" role="radiogroup" aria-label={title}>
				{#each routes as r, i (r.id)}
					<button
						type="button"
						role="radio"
						aria-checked={i === mapView.alternativeIndex}
						class="route"
						class:selected={i === mapView.alternativeIndex}
						onclick={() => mapView.chooseAlternative(i)}
					>
						<span class="num">{i + 1}</span>
						<span class="text">
							<span class="name">{r.name}</span>
							<span class="meta">
								<span><Bike size={14} /> {formatDuration(r.duration_s)}</span>
								<span><RouteIcon size={14} /> {formatDistance(r.distance_m)}</span>
								<span><MapPin size={14} /> {toStart(r)} away</span>
							</span>
							{#if r.author && r.user_id !== auth.user?.id}
								<span class="by">by {r.author.username}</span>
							{/if}
						</span>
					</button>
				{/each}
			</div>

			<div class="start">
				<Button disabled={!selected} onclick={start}>Start</Button>
			</div>
		{/if}
	{/if}
</Panel>

<style>
	.chips {
		display: flex;
		gap: var(--sp-2);
		margin: var(--sp-3) 0;
		overflow-x: auto;
	}
	h3 {
		margin: var(--sp-3) 0 0;
		padding-bottom: var(--sp-2);
		border-bottom: 1.5px solid var(--border-strong);
		font-size: var(--fs-md);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.empty {
		padding: var(--sp-3) 0;
		margin: 0;
		color: var(--text-muted);
	}
	.routes {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
	}
	.route {
		min-height: var(--tap);
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		padding: var(--sp-2) var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		text-align: left;
		cursor: pointer;
	}
	/* selected = the hatched row in the sketch */
	.route.selected {
		background: repeating-linear-gradient(-55deg, var(--accent-soft) 0 6px, #c9ecd9 6px 9px);
		border-color: var(--accent);
	}
	.num {
		flex: none;
		width: 28px;
		height: 28px;
		display: grid;
		place-items: center;
		border: 2px solid var(--border-strong);
		border-radius: 50%;
		background: var(--surface);
		font-weight: 700;
		font-size: var(--fs-sm);
	}
	.route.selected .num {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.name {
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1) var(--sp-3);
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	.meta span {
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}
	.by {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	.start {
		display: flex;
		justify-content: center;
		margin-top: var(--sp-4);
	}
	.start :global(.btn) {
		min-width: 140px;
		border-radius: 999px;
	}
</style>
