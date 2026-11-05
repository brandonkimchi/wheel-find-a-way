<script lang="ts">
	// 2A. Map View (Navigating) — pick a destination, find bicycle parking, preview the route
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy } from 'svelte';
	import { Bike, Flame, ParkingSquare } from '@lucide/svelte';
	import MapView from '#lib/map/MapView.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import ParkingItem from '#lib/components/ParkingItem.svelte';
	import StepList from '#lib/components/StepList.svelte';
	import Button from '#lib/components/Button.svelte';
	import { formatDistance, formatDuration } from '#lib/geo.ts';
	import { RECENT_PLACES } from '#lib/mocks/data.ts';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { fetchParking } from '#lib/services/parking.ts';
	import { fetchRoute } from '#lib/services/routing.ts';
	import { searchPlaces } from '#lib/services/search.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { BikeParking, Place, Route } from '#lib/types.ts';

	/** search = first 2A sketch · parking = nearby bicycle parking · route = preview before riding */
	let view = $state<'search' | 'parking' | 'route'>('search');
	let query = $state('');
	let loading = $state<string | null>(null);
	let results = $state<Place[]>([]);
	let parking = $state<BikeParking[]>([]);
	let route = $state<Route | null>(null);

	// Where we are: real GPS when the phone gives it, else the demo origin.
	location.startGps();
	onDestroy(() => location.stop());
	const origin = $derived<Place>(
		location.position && !location.error
			? { name: 'My location', coord: location.position }
			: DEFAULT_ORIGIN
	);

	const recent = $derived(
		RECENT_PLACES.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);

	const SOURCE_LABEL: Record<string, string> = {
		mock: 'demo route',
		onemap: 'OneMap',
		openrouteservice: 'OpenRouteService',
		lta: 'LTA DataMall',
		osm: 'OpenStreetMap'
	};

	async function search(text: string) {
		const q = text.trim();
		if (!q) return;
		loading = 'Searching…';
		try {
			results = await searchPlaces(q);
			if (results.length === 0) toast.show(`Nothing found for “${q}”`);
		} catch {
			toast.show('Search is unavailable right now');
		} finally {
			loading = null;
		}
	}

	async function showParking() {
		loading = 'Finding bicycle parking…';
		try {
			parking = await fetchParking(origin.coord, 800);
			view = 'parking';
		} catch {
			toast.show('Could not load bicycle parking');
		} finally {
			loading = null;
		}
	}

	async function routeTo(to: Place) {
		loading = `Routing to ${to.name}…`;
		try {
			route = await fetchRoute(origin, to);
			view = 'route';
		} catch {
			toast.show('Could not find a route');
		} finally {
			loading = null;
		}
	}

	function back() {
		if (view === 'route') view = parking.length ? 'parking' : 'search';
		else if (view === 'parking') view = 'search';
		else goto(resolve('/map'));
	}

	// ── Map layers: numbered parking pins while choosing, the route + destination once chosen ──
	const markers = $derived.by(() => {
		if (view === 'parking')
			return parking.map((p, i) => ({
				id: p.id,
				coord: p.coord,
				label: String(i + 1),
				active: p.sheltered,
				onclick: () => routeTo({ name: p.name, coord: p.coord })
			}));
		if (view === 'route' && route) return [{ id: 'dest', coord: route.to.coord }];
		return [];
	});
</script>

<MapView
	rider={origin.coord}
	route={view === 'route' && route ? route.coordinates : []}
	{markers}
	fit={view !== 'search'}
/>

<Panel>
	{#if view === 'search'}
		<SearchBar placeholder="Where to?" bind:value={query} onback={back} onsubmit={search} />

		<div class="chips">
			<Chip label="Bike Parking" icon={ParkingSquare} onclick={showParking} />
			<Chip
				label="Bike-Sharing"
				icon={Bike}
				onclick={() => toast.show('Bike-sharing operators have no public API yet')}
			/>
			<Chip
				label="Popular Spots"
				icon={Flame}
				onclick={() => toast.show('Popular spots coming soon')}
			/>
		</div>

		{#if loading}
			<p class="status">{loading}</p>
		{:else if results.length}
			<h3>Results</h3>
			<ul class="list">
				{#each results as p (p.name)}
					<RecentItem title={p.name} onclick={() => routeTo(p)} />
				{/each}
			</ul>
		{:else}
			<h3>Recent</h3>
			<ul class="list">
				{#each recent as p (p.name)}
					<RecentItem title={p.name} minutes={p.minutes} km={p.km} onclick={() => routeTo(p)} />
				{:else}
					<li class="empty">No recent places match “{query}”</li>
				{/each}
			</ul>
		{/if}
	{:else if view === 'parking'}
		<SearchBar placeholder="Bicycle parking nearby" bind:value={query} onback={back} />

		<p class="status">
			{parking.length} spots within 800 m of {origin.name}
			{#if parking[0]}<span class="source">· {SOURCE_LABEL[parking[0].source]}</span>{/if}
		</p>
		{#if loading}<p class="status">{loading}</p>{/if}
		<ul class="list">
			{#each parking as spot, i (spot.id)}
				<ParkingItem
					{spot}
					index={i + 1}
					onclick={() => routeTo({ name: spot.name, coord: spot.coord })}
				/>
			{/each}
		</ul>
	{:else if route}
		<SearchBar placeholder={route.to.name} onback={back} />

		<div class="summary">
			<span class="big">{formatDuration(route.duration)}</span>
			<span class="muted">{formatDistance(route.distance)} · {route.to.name}</span>
			<span class="source">via {SOURCE_LABEL[route.source]}</span>
		</div>

		<div class="start">
			<Button onclick={() => toast.show('Turn-by-turn screen not designed yet')}>Start</Button>
		</div>

		<StepList steps={route.steps} />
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
		margin: 0;
		padding-bottom: var(--sp-2);
		border-bottom: 1.5px solid var(--border-strong);
		font-size: var(--fs-md);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.empty,
	.status {
		margin: 0;
		padding: var(--sp-3) 0;
		color: var(--text-muted);
	}
	.status {
		font-size: var(--fs-sm);
	}
	.source {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: 600;
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin-top: var(--sp-3);
	}
	.big {
		font-size: var(--fs-xl);
		font-weight: 800;
	}
	.muted {
		color: var(--text-muted);
	}
	.start {
		display: flex;
		justify-content: center;
		margin: var(--sp-3) 0;
	}
	.start :global(.btn) {
		min-width: 140px;
		border-radius: 999px;
	}
</style>
