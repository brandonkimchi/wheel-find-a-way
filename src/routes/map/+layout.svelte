<script lang="ts">
	/**
	 * Shared map layout for all `/map/*` routes.
	 *
	 * Mounts a single MapView instance that persists across navigation between
	 * the hub, navigate, follow, and record pages — the MapLibre map is not
	 * torn down and recreated on every route change.  Each sub-page renders only
	 * its bottom Panel; the map above stays alive.
	 *
	 * It also owns the two things that must outlive any one sub-page:
	 *  - feeding GPS fixes to the ride recorder (so a recording started on
	 *    Record keeps growing while you plan and navigate), with a live chip
	 *    over the map;
	 *  - the dev "Simulate ride" setting, which parks the rider at the demo
	 *    origin instead of asking for real GPS.
	 */
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { Circle } from '@lucide/svelte';
	import MapView from '#lib/map/MapView.svelte';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { navSettings } from '#lib/stores/navSettings.svelte.ts';
	import { ride } from '#lib/stores/ride.svelte.ts';

	let { children }: { children: Snippet } = $props();

	// Grow the recording's trail as the position updates.
	$effect(() => {
		const p = location.position;
		if (!p || !ride.recording) return;
		// untrack: only re-run on a new position, not when the trail itself changes
		untrack(() => ride.track(p));
	});

	// Rotate the rider cone to the direction of travel while recording.
	$effect(() => {
		mapView.heading = ride.recording ? location.heading : 0;
	});

	// Simulate ride (dev): stand at the demo origin rather than wait for real GPS.
	// MapView asks for GPS when it mounts; this runs after that and takes over.
	$effect(() => {
		if (navSettings.simulate && location.mode === 'gps') location.placeAt(DEFAULT_ORIGIN.coord);
	});
</script>

<MapView
	heading={mapView.heading}
	route={mapView.route}
	fitToken={mapView.fitToken}
	parking={mapView.parking}
	selectedParking={mapView.selectedParking}
	onParkingSelect={(i) => (mapView.selectedParking = i)}
	alternatives={mapView.alternatives}
	alternativeIndex={mapView.alternativeIndex}
	onAlternativeSelect={(i) => mapView.chooseAlternative(i)}
/>

{#if ride.recording}
	<a
		class="rec-chip"
		href={resolve('/map/record')}
		aria-label="Recording in progress, open Ride & Record"
	>
		<Circle size={10} fill="currentColor" class="rec-dot" />
		<span class="rec-time">{ride.clock}</span>
		<span class="rec-km">{(ride.metres / 1000).toFixed(1)} km</span>
	</a>
{/if}

{@render children()}

<style>
	/* Live recording chip, top-left over the map (the compass sits top-right). */
	.rec-chip {
		position: absolute;
		top: var(--sp-3);
		left: var(--sp-3);
		z-index: 24;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		height: 36px;
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		text-decoration: none;
		box-shadow: var(--shadow-sm);
	}
	.rec-chip :global(.rec-dot) {
		color: var(--danger);
		animation: blink 1.2s ease-in-out infinite;
	}
	.rec-km {
		color: var(--text-muted);
		font-weight: 600;
	}
	@keyframes blink {
		50% {
			opacity: 0.25;
		}
	}
</style>
