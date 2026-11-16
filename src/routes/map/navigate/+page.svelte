<script lang="ts">
	// 2A. Map View (Navigating) — pick a destination, get a real OneMap cycling
	// route, and see nearby LTA bike-parking you can re-route to.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { getRoute, toMapRoute } from '#lib/services/routes.ts';
	import { Bike, Flame, ParkingSquare, Play, X, ChevronLeft, Square } from '@lucide/svelte';
	import Panel from '#lib/components/Panel.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import Button from '#lib/components/Button.svelte';
	import { RECENT_PLACES } from '#lib/mocks/data.ts';
	import { DEFAULT_ORIGIN, PRESET_DESTINATIONS } from '#lib/mocks/places.ts';
	import { fetchRoute } from '#lib/services/routing.ts';
	import { fetchBikeParking } from '#lib/services/bikeParking.ts';
	import { formatDistance, formatDuration } from '#lib/geo.ts';
	import { maneuverIcon } from '#lib/map/maneuverIcon.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { Place } from '#lib/types.ts';

	/** Flip to true to replay the planned route as fake GPS (test nav from a chair). */
	const SIMULATE = false;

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

	// ── Navigation mode ──────────────────────────────────────────────────────
	/** The step the rider is currently on, derived from progress along the line. */
	const currentStepIndex = $derived.by(() => {
		const route = mapView.route;
		if (!route) return 0;
		const p = mapView.progressIndex;
		// Last step whose startIndex we've already reached.
		let i = 0;
		for (let s = 0; s < route.steps.length; s++) {
			if (route.steps[s].startIndex <= p) i = s;
			else break;
		}
		return i;
	});
	const currentStep = $derived(mapView.route?.steps[currentStepIndex] ?? null);

	/** Begin the ride: nav mode, tilted follow-camera, big arrow marker. */
	function startNavigation() {
		if (!mapView.route) return;
		mapView.startNavigation();
		// Dev-only: replay the route line as fake GPS so you can test from a chair.
		if (SIMULATE) location.startMock(mapView.route.coordinates);
	}

	/** End the ride and return to the planned-route view. */
	function endNavigation() {
		mapView.stopNavigation();
		if (SIMULATE) {
			location.stop();
			location.startGps();
		}
	}

	/** Back out of a parking reroute to the plain destination route. */
	function backToDestination() {
		if (!destination) return;
		mapView.selectedParking = null; // the $effect resets lastRoutedParking
		planTo(destination);
	}

	/** Show bike parking near the rider right now, with no route planned yet. */
	async function parkingNearMe() {
		const here = location.position ?? DEFAULT_ORIGIN.coord;
		try {
			mapView.parking = await fetchBikeParking(here);
			mapView.selectedParking = null;
			toast.show('Showing bike parking near you — tap one to route there');
		} catch (e) {
			console.error('Nearby parking lookup failed:', e);
			toast.show('Could not load nearby bike parking');
		}
	}

	function reset() {
		destination = null;
		query = '';
		mapView.clear();
	}

	// "Open route in map" from a saved route: /map/navigate?route=<id>
	onMount(async () => {
		const id = page.url.searchParams.get('route');
		if (!id) return;
		planning = true;
		try {
			const saved = toMapRoute(await getRoute(id));
			destination = saved.to;
			mapView.setRoute(saved, true);
			mapView.parking = await fetchBikeParking(saved.to.coord).catch(() => []);
			mapView.selectedParking = null;
		} catch (e) {
			console.error('Saved route failed to load:', e);
			toast.show('Could not open that route');
		} finally {
			planning = false;
		}
	});

	// Leaving the Navigate screen clears the map overlays it added.
	onDestroy(() => {
		if (SIMULATE && mapView.navigating) {
			location.stop();
			location.startGps();
		}
		mapView.clear();
	});
</script>

<Panel>
	{#if mapView.navigating && mapView.route}
		<!-- ── Navigating: turn-by-turn directions ─────────────────────── -->
		<div class="nav-head">
			{#if currentStep}
				{@const Icon = maneuverIcon(currentStep.maneuver)}
				<div class="turn-icon"><Icon size={28} /></div>
				<div class="turn-text">
					<span class="instruction">{currentStep.instruction}</span>
					<span class="turn-dist">{formatDistance(currentStep.distance)}</span>
				</div>
			{/if}
			<button class="end" type="button" aria-label="End navigation" onclick={endNavigation}>
				<Square size={16} /> End
			</button>
		</div>

		<p class="summary">
			<strong>{formatDistance(mapView.route.distance)}</strong>
			· {formatDuration(mapView.route.duration)}
		</p>

		<h3>Directions</h3>
		<ol class="steps">
			{#each mapView.route.steps as step, i (i)}
				{@const Icon = maneuverIcon(step.maneuver)}
				<li class="step" class:done={i < currentStepIndex} class:current={i === currentStepIndex}>
					<Icon size={18} />
					<span class="step-text">{step.instruction}</span>
					{#if step.distance > 0}
						<span class="step-dist">{formatDistance(step.distance)}</span>
					{/if}
				</li>
			{/each}
		</ol>
	{:else if destination}
		<!-- ── Planned route: summary, start, parking ──────────────────── -->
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
			<div class="start">
				<Button block disabled={planning} onclick={startNavigation}>
					<Play size={18} /> Start navigation
				</Button>
			</div>
		{:else if planning}
			<p class="summary muted">Planning your ride…</p>
		{/if}

		<h3>
			<ParkingSquare size={18} /> Bike parking near {destination.name}
			{#if mapView.selectedParking != null}
				<button class="back-parking" type="button" onclick={backToDestination}>
					<ChevronLeft size={16} /> Back to route
				</button>
			{/if}
		</h3>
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
		<!-- ── Idle: search + recent + parking near me ─────────────────── -->
		<SearchBar
			placeholder="Where to?"
			bind:value={query}
			onback={() => goto(resolve('/map'))}
			onsubmit={onSubmit}
		/>

		<div class="chips">
			<Chip label="Parking near me" icon={ParkingSquare} onclick={parkingNearMe} />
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
		scrollbar-width: none; /* Firefox */
		-ms-overflow-style: none; /* legacy Edge/IE */
	}
	.chips::-webkit-scrollbar {
		display: none; /* Chrome/Safari */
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

	/* ── Start button ───────────────────────────────────────────────── */
	.start {
		margin: var(--sp-2) 0 var(--sp-3);
	}

	/* ── Parking section back button ────────────────────────────────── */
	h3 .back-parking {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 2px var(--sp-2);
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		font-size: var(--fs-xs);
		font-weight: 700;
		cursor: pointer;
	}

	/* ── Navigating: directions ─────────────────────────────────────── */
	.nav-head {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		margin-top: var(--sp-1);
	}
	.turn-icon {
		flex: none;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--accent-soft);
		color: var(--accent);
	}
	.turn-text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.turn-text .instruction {
		font-weight: 800;
		font-size: var(--fs-md);
	}
	.turn-dist {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.end {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		padding: var(--sp-1) var(--sp-3);
		border: none;
		border-radius: 999px;
		background: var(--danger);
		color: #fff;
		font-weight: 700;
		font-size: var(--fs-sm);
		cursor: pointer;
	}
	.steps {
		list-style: none;
		margin: var(--sp-2) 0 0;
		padding: 0;
	}
	.step {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) 0;
		border-bottom: 1.5px solid var(--border);
		color: var(--text);
	}
	.step-text {
		flex: 1;
		min-width: 0;
	}
	.step-dist {
		flex: none;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.step.done {
		color: var(--text-muted);
		opacity: 0.55;
	}
	.step.current {
		font-weight: 800;
		color: var(--accent);
	}
</style>
