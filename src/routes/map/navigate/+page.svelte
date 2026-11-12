<script lang="ts">
	// 2A. Map View (Navigating) — pick a destination, get a real OneMap cycling
	// route, and see nearby LTA bike-parking you can re-route to.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy, untrack } from 'svelte';
	import { Bike, Flame, ParkingSquare, X } from '@lucide/svelte';
	import Panel from '#lib/components/Panel.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import { RECENT_PLACES } from '#lib/mocks/data.ts';
	import { DEFAULT_ORIGIN, PRESET_DESTINATIONS } from '#lib/mocks/places.ts';
	import { fetchRoute } from '#lib/services/routing.ts';
	import { fetchBikeParking } from '#lib/services/bikeParking.ts';
	import { formatDistance, formatDuration } from '#lib/geo.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { Place } from '#lib/types.ts';

	let query = $state('');
	let planning = $state(false);
	/** the destination we planned a route to (null = idle, showing search) */
	let destination = $state<Place | null>(null);

	const recent = $derived(
		RECENT_PLACES.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);

	/** Where the ride starts: live GPS if we have it, else the demo origin. */
	function startPlace(): Place {
		return location.position ? { name: 'My location', coord: location.position } : DEFAULT_ORIGIN;
	}

	/** Look up a typed query against the recent places and preset destinations. */
	function resolveQuery(q: string): Place | null {
		const needle = q.trim().toLowerCase();
		const recentMatch = RECENT_PLACES.find((p) => p.name.toLowerCase().includes(needle));
		if (recentMatch) return { name: recentMatch.name, coord: recentMatch.coord };
		return PRESET_DESTINATIONS.find((p) => p.name.toLowerCase().includes(needle)) ?? null;
	}

	async function planTo(dest: Place) {
		planning = true;
		destination = dest;
		lastRoutedParking = null;
		try {
			const route = await fetchRoute(startPlace(), dest);
			// New destination → fit the viewport to the whole route.
			mapView.setRoute(route, true);
			if (route.source === 'mock') toast.show('Showing a demo route (live routing unavailable)');
			// Load nearby bike parking around the destination (non-fatal if it fails).
			try {
				mapView.parking = await fetchBikeParking(dest.coord);
				mapView.selectedParking = null;
			} catch (e) {
				console.error('Bike parking lookup failed:', e);
				mapView.parking = [];
			}
		} catch (e) {
			console.error('Routing failed:', e);
			toast.show('Could not plan a route — please try again');
			destination = null;
		} finally {
			planning = false;
		}
	}

	/** Index we last computed a parking reroute for, so we don't refetch it. */
	let lastRoutedParking: number | null = null;

	/** Re-route from the current start to a chosen parking spot. */
	async function routeToParking(index: number) {
		const spot = mapView.parking[index];
		if (!spot) return;
		lastRoutedParking = index;
		planning = true;
		try {
			const route = await fetchRoute(startPlace(), {
				name: spot.description,
				coord: spot.coord
			});
			// Reroute → keep the rider's current zoom/position (no viewport fit).
			mapView.setRoute(route, false);
			toast.show(`Routing to ${spot.description}`);
		} catch (e) {
			console.error('Re-route failed:', e);
			toast.show('Could not route to that spot');
		} finally {
			planning = false;
		}
	}

	// Selecting a parking spot — from the panel list OR by tapping its map
	// marker — reroutes to it. Tracking lastRoutedParking means a map tap and a
	// list tap for the same spot only fetch once, and the null reset is ignored.
	$effect(() => {
		const sel = mapView.selectedParking;
		if (sel == null) {
			untrack(() => (lastRoutedParking = null));
			return;
		}
		// untrack so only selectedParking is a dependency — updating the parking
		// list or route inside routeToParking must not re-trigger this effect.
		untrack(() => {
			if (sel !== lastRoutedParking) routeToParking(sel);
		});
	});

	function onSubmit(v: string) {
		const dest = resolveQuery(v);
		if (dest) planTo(dest);
		else if (v.trim()) toast.show(`No preset match for “${v.trim()}” yet`);
	}

	function reset() {
		destination = null;
		query = '';
		mapView.clear();
	}

	// Leaving the Navigate screen clears the map overlays it added.
	onDestroy(() => mapView.clear());
</script>

<Panel>
	{#if destination}
		<div class="plan-head">
			<div>
				<span class="to-label">Route to</span>
				<h2>{destination.name}</h2>
			</div>
			<button class="clear" type="button" aria-label="Clear route" onclick={reset}>
				<X size={22} />
			</button>
		</div>

		{#if mapView.route}
			<p class="summary">
				<strong>{formatDistance(mapView.route.distance)}</strong>
				· {formatDuration(mapView.route.duration)}
				<span class="src"
					>{mapView.route.source === 'onemap' ? 'OneMap' : mapView.route.source}</span
				>
			</p>
		{:else if planning}
			<p class="summary muted">Planning your ride…</p>
		{/if}

		<h3><ParkingSquare size={18} /> Bike parking near {destination.name}</h3>
		<ul class="parking">
			{#each mapView.parking as spot, i (spot.description + i)}
				<li>
					<button
						type="button"
						class="spot"
						class:selected={i === mapView.selectedParking}
						onclick={() => (mapView.selectedParking = i)}
					>
						<Bike size={18} />
						<span class="text">
							<span class="name">{spot.description}</span>
							<span class="meta">
								{spot.rackCount} racks · {spot.sheltered ? 'Sheltered' : 'Open'}
							</span>
						</span>
					</button>
				</li>
			{:else}
				<li class="empty">
					{planning ? 'Looking for bike parking…' : 'No bike parking found nearby'}
				</li>
			{/each}
		</ul>
	{:else}
		<SearchBar
			placeholder="Where to?"
			bind:value={query}
			onback={() => goto(resolve('/map'))}
			onsubmit={onSubmit}
		/>

		<div class="chips">
			<Chip
				label="Bike-Sharing"
				icon={Bike}
				onclick={() => toast.show('Bike-sharing nearby coming soon')}
			/>
			<Chip
				label="Popular Spots"
				icon={Flame}
				onclick={() => toast.show('Popular spots coming soon')}
			/>
		</div>

		<h3>Recent</h3>
		<ul class="list">
			{#each recent as p (p.name)}
				<RecentItem
					title={p.name}
					minutes={p.minutes}
					km={p.km}
					onclick={() => planTo({ name: p.name, coord: p.coord })}
				/>
			{:else}
				<li class="empty">No recent places match “{query}”</li>
			{/each}
		</ul>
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
		display: flex;
		align-items: center;
		gap: var(--sp-1);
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
		color: var(--text-muted);
	}

	/* ── Planned route view ─────────────────────────────────────────── */
	.plan-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		margin-top: var(--sp-1);
	}
	.to-label {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.clear {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		border: none;
		background: none;
		cursor: pointer;
	}
	.summary {
		margin: var(--sp-1) 0 var(--sp-2);
		font-size: var(--fs-md);
	}
	.summary.muted {
		color: var(--text-muted);
	}
	.summary .src {
		display: inline-block;
		margin-left: var(--sp-1);
		padding: 2px var(--sp-2);
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--fs-xs);
		font-weight: 700;
		text-transform: capitalize;
	}
	.parking {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.spot {
		width: 100%;
		min-height: var(--tap);
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) 0;
		border: none;
		border-bottom: 1.5px solid var(--border);
		background: none;
		text-align: left;
		cursor: pointer;
	}
	.spot.selected .name {
		color: var(--accent);
	}
	.spot .text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.name {
		font-weight: 700;
	}
	.meta {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
</style>
