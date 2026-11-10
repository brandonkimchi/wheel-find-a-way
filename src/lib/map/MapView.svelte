<script lang="ts">
	/**
	 * Real map using MapLibre GL JS + PMTiles served from Cloudflare R2.
	 *
	 * Replaces the SVG placeholder. Renders a vector or raster basemap from a
	 * .pmtiles file hosted on R2, shows the rider's position with a heading
	 * cone, and has working compass / recenter / Report buttons.
	 *
	 * Overlays (route loops, recorded trail) still use the `overlay` snippet
	 * prop for now — they'll migrate to MapLibre GeoJSON layers next.
	 */
	import type { Snippet } from 'svelte';
	import { onMount, onDestroy } from 'svelte';
	import {
		Map as MapLibreMap,
		Marker,
		addProtocol,
		setWorkerUrl,
		type ErrorEvent,
		type LayerSpecification
	} from 'maplibre-gl';
	import maplibreglWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { Protocol, PMTiles } from 'pmtiles';
	import { Compass, Navigation, TriangleAlert } from '@lucide/svelte';
	import ReportSheet from './ReportSheet.svelte';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';

	// Provide Vite's bundled worker URL to MapLibre
	setWorkerUrl(maplibreglWorker);

	interface Props {
		/** rider heading in degrees (0 = north) — rotates the view cone */
		heading?: number;
		/** SVG content drawn on the map (rider-centred coordinates, legacy) */
		overlay?: Snippet;
	}

	let { heading = 0, overlay }: Props = $props();
	let reportOpen = $state(false);

	let map: MapLibreMap | null = null;
	let userMarker: Marker | null = null;
	let userCone: HTMLElement | null = null;

	const PMTILES_URL =
		import.meta.env.VITE_PMTILES_URL ?? 'https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles';

	onMount(() => {
		// Register the pmtiles:// protocol so MapLibre can read .pmtiles archives
		const protocol = new Protocol();
		addProtocol('pmtiles', protocol.tile);

		// Create a shared PMTiles instance and register it with the protocol
		// so both MapLibre's tile fetcher and our code use the same cache.
		const p = new PMTiles(PMTILES_URL);
		protocol.add(p);

		map = new MapLibreMap({
			container: 'map-container',
			zoom: 14,
			minZoom: 10,
			center: [DEFAULT_ORIGIN.coord[0], DEFAULT_ORIGIN.coord[1]],
			// restricts bounds to southwest corner of Singapore to northeast corner
			maxBounds: [
				[103.6, 1.2],
				[104.1, 1.5]
			],
			attributionControl: { compact: false },
			style: {
				version: 8,
				glyphs: 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf',
				sources: {
					basemap: {
						type: 'vector',
						url: `pmtiles://${PMTILES_URL}`,
						attribution: '© OpenStreetMap contributors'
					}
				},
				layers: buildBasemapLayers()
			}
		});

		// Add MapLibre's default navigation controls (hidden — we have our own)
		// but keep the attribution control visible (required by PMTiles/OSM licence)

		map.on('load', () => {
			if (!map) return;
			// Create the user location marker (blue dot + heading cone)
			userCone = document.createElement('div');
			userCone.className = 'user-cone';
			userCone.innerHTML = `
				<svg width="40" height="40" viewBox="-20 -20 40 40" aria-hidden="true">
					<g class="cone-group">
						<path d="M0 0 L-7 -16 A18 18 0 0 1 7 -16 Z" fill="var(--rider)" opacity="0.18" />
					</g>
					<circle r="4.5" fill="var(--surface)" stroke="var(--rider)" stroke-width="1.5" />
					<circle r="2.5" fill="var(--rider)" />
				</svg>
			`;
			userMarker = new Marker({ element: userCone, rotationAlignment: 'map' })
				.setLngLat([DEFAULT_ORIGIN.coord[0], DEFAULT_ORIGIN.coord[1]])
				.addTo(map);
		});

		map.on('error', (e: ErrorEvent) => {
			console.error('MapLibre error:', e);
		});
	});

	// ── Track user position ───────────────────────────────────────────────
	$effect(() => {
		const pos = location.position;
		if (!map || !userMarker) return;
		if (pos) {
			userMarker.setLngLat(pos);
			// On first position fix, fly to the user
			map.flyTo({ center: pos, zoom: 16, duration: 800 });
		}
	});

	// ── Rotate the heading cone ───────────────────────────────────────────
	$effect(() => {
		if (!userCone) return;
		const cone = userCone.querySelector('.cone-group');
		if (cone) cone.setAttribute('transform', `rotate(${heading})`);
	});

	onDestroy(() => {
		map?.remove();
		map = null;
	});

	function recenter() {
		const pos = location.position;
		if (map && pos) map.flyTo({ center: pos, zoom: 16, duration: 600 });
		else if (map) map.flyTo({ center: DEFAULT_ORIGIN.coord, zoom: 14, duration: 600 });
		toast.show('Recentred');
	}

	function resetNorth() {
		if (map) map.easeTo({ bearing: 0, duration: 300 });
	}

	/**
	 * Build minimal basemap layers for an OpenMapTiles v3 vector PMTiles.
	 * Source-layer names match the OpenMapTiles schema used by the
	 * osm-malaysia-singapore-brunei.pmtiles archive.
	 */
	function buildBasemapLayers(): LayerSpecification[] {
		return [
			{
				id: 'background',
				type: 'background' as const,
				paint: { 'background-color': '#e9ede8' }
			},
			{
				id: 'water',
				type: 'fill' as const,
				source: 'basemap',
				'source-layer': 'water',
				paint: { 'fill-color': '#c4d8e0' }
			},
			{
				id: 'landuse',
				type: 'fill' as const,
				source: 'basemap',
				'source-layer': 'landuse',
				paint: { 'fill-color': '#e4ece4' }
			},
			{
				id: 'landcover',
				type: 'fill' as const,
				source: 'basemap',
				'source-layer': 'landcover',
				paint: { 'fill-color': '#dce8dc' }
			},
			{
				// OpenMapTiles uses 'transportation', not 'roads'
				id: 'roads',
				type: 'line' as const,
				source: 'basemap',
				'source-layer': 'transportation',
				paint: { 'line-color': '#d0d6d0', 'line-width': 1.5 }
			},
			{
				// OpenMapTiles uses 'building' (singular), not 'buildings'
				id: 'buildings',
				type: 'fill' as const,
				source: 'basemap',
				'source-layer': 'building',
				paint: { 'fill-color': '#e0e5e0', 'fill-opacity': 0.6 }
			},
			{
				// OpenMapTiles uses 'place' (singular), not 'places'
				id: 'place-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'place',
				layout: {
					'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
					'text-size': 12,
					'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular']
				},
				paint: { 'text-color': '#5f6d66', 'text-halo-color': '#fff', 'text-halo-width': 1 }
			},
			{
				id: 'road-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'transportation_name',
				layout: {
					'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
					'text-size': 11,
					'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
					'symbol-placement': 'line'
				},
				paint: { 'text-color': '#5f6d66', 'text-halo-color': '#fff', 'text-halo-width': 1 }
			},
			// Missing Polygon & Line Layers
			{
				id: 'park',
				type: 'fill' as const,
				source: 'basemap',
				'source-layer': 'park', //[cite: 1]
				paint: { 'fill-color': '#d8e8c8' }
			},
			{
				id: 'waterway',
				type: 'line' as const,
				source: 'basemap',
				'source-layer': 'waterway', //[cite: 1]
				paint: { 'line-color': '#a0c8d8', 'line-width': 1 }
			},
			{
				id: 'aeroway',
				type: 'line' as const,
				source: 'basemap',
				'source-layer': 'aeroway', //[cite: 1]
				paint: { 'line-color': '#d0d0d0', 'line-width': 3 }
			},
			{
				id: 'boundary',
				type: 'line' as const,
				source: 'basemap',
				'source-layer': 'boundary', //[cite: 1]
				paint: { 'line-color': '#9e9e9e', 'line-width': 1, 'line-dasharray': [2, 2] }
			},

			// Missing Symbol (Label) Layers
			{
				id: 'water-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'water_name', //[cite: 1]
				layout: {
					'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
					'text-size': 11,
					'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
					'symbol-placement': 'line'
				},
				paint: { 'text-color': '#3f6c82' }
			},
			{
				id: 'poi-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'poi',
				layout: {
					'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
					'text-size': 10,
					'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular']
				},
				paint: { 'text-color': '#666' }
			},
			{
				id: 'housenumber-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'housenumber',
				layout: {
					'text-field': ['get', 'housenumber'],
					'text-size': 9,
					'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular']
				},
				paint: { 'text-color': '#888' }
			},
			{
				id: 'mountain-peak-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'mountain_peak',
				layout: {
					'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
					'text-size': 11,
					'text-font': ['Open Sans Italic', 'Arial Unicode MS Regular']
				},
				paint: { 'text-color': '#444', 'text-halo-color': '#fff', 'text-halo-width': 1 }
			},
			{
				id: 'aerodrome-labels',
				type: 'symbol' as const,
				source: 'basemap',
				'source-layer': 'aerodrome_label',
				layout: {
					'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
					'text-size': 12,
					'text-font': ['Open Sans Bold', 'Arial Unicode MS Regular']
				},
				paint: { 'text-color': '#333', 'text-halo-color': '#fff', 'text-halo-width': 1 }
			}
		];
	}
</script>

<div class="map">
	<div id="map-container" class="canvas"></div>

	<!-- Legacy SVG overlay (still rendered but visually behind the map container) -->
	{#if overlay}
		<div class="overlay-layer" aria-hidden="true">
			{@render overlay()}
		</div>
	{/if}

	<button class="ctrl compass" type="button" aria-label="Reset to north" onclick={resetNorth}>
		<Compass size={24} />
	</button>
	<button
		class="ctrl recenter"
		type="button"
		aria-label="Recenter on my location"
		onclick={recenter}
	>
		<Navigation size={22} />
	</button>
	<button class="report" type="button" onclick={() => (reportOpen = true)}>
		<TriangleAlert size={18} />
		Report
	</button>

	<ReportSheet bind:open={reportOpen} />
</div>

<style>
	.map {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		background: var(--map-bg);
	}
	.canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.overlay-layer {
		position: absolute;
		inset: 0;
		pointer-events: none;
		opacity: 0; /* Hidden once map is live — overlays migrate to map layers next */
	}

	/* MapLibre marker styling */
	:global(.user-cone) {
		cursor: default;
	}
	:global(.user-cone svg) {
		display: block;
	}

	.ctrl,
	.report {
		position: absolute;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--surface);
		border: 1.5px solid var(--border-strong);
		box-shadow: var(--shadow-sm);
		cursor: pointer;
	}
	.ctrl {
		width: var(--tap);
		height: var(--tap);
	}
	.compass {
		top: var(--sp-3);
		right: var(--sp-3);
		border-radius: 50%;
	}
	.recenter {
		bottom: var(--sp-3);
		left: var(--sp-3);
		border-radius: var(--radius-sm);
	}
	.recenter :global(svg) {
		transform: rotate(-90deg); /* arrow points up-left like the sketch */
	}
	.report {
		bottom: var(--sp-3);
		right: var(--sp-3);
		height: 40px;
		gap: var(--sp-1);
		padding: 0 var(--sp-3);
		border-radius: 999px;
		font-size: var(--fs-sm);
		font-weight: 700;
	}
	.report :global(svg) {
		color: var(--warn);
	}

	/* MapLibre controls — keep attribution but hide zoom/compass controls */
	:global(.maplibregl-ctrl-attrib) {
		font-size: 9px;
		background: rgb(255 255 255 / 0.7);
	}
</style>
