<script lang="ts">
	/**
	 * Shared map layout for all `/map/*` routes.
	 *
	 * Mounts a single MapView instance that persists across navigation between
	 * the hub, navigate, follow, and record pages — the MapLibre map is not
	 * torn down and recreated on every route change.  Each sub-page renders only
	 * its bottom Panel; the map above stays alive.
	 *
	 * `heading` comes from the `mapView` store so sub-pages (currently only the
	 * record page) can rotate the rider cone without a direct parent→child prop.
	 */
	import type { Snippet } from 'svelte';
	import MapView from '#lib/map/MapView.svelte';
	import { mapView } from '#lib/stores/mapView.svelte.ts';

	let { children }: { children: Snippet } = $props();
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
{@render children()}
