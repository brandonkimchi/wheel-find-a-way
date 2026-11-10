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
		type ErrorEvent
	} from 'maplibre-gl';
	import maplibreglWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { Protocol, PMTiles } from 'pmtiles';
	import { Compass, Navigation, TriangleAlert } from '@lucide/svelte';
	import ReportSheet from './ReportSheet.svelte';
	import { buildBasemapLayers } from './mapStyles.ts';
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
	let userMarker = $state.raw<Marker | null>(null);
	let userCone: HTMLElement | null = null;
	let hasFlewToUser = false;
	let markerOnMap = false;

	const PMTILES_URL =
		import.meta.env.VITE_PMTILES_URL ?? 'https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles';

	// Ask for GPS on mount so the browser permission prompt appears immediately.
	// If the user denies, location.error will be set and the marker stays hidden.
	location.startGps();

	onMount(() => {
		// Register the pmtiles:// protocol so MapLibre can read .pmtiles archives
		const protocol = new Protocol();
		addProtocol('pmtiles', protocol.tile);

		// Create a shared PMTiles instance and register it with the protocol
		// so both MapLibre's tile fetcher and our code use the same cache.
		const p = new PMTiles(PMTILES_URL);
		protocol.add(p);

		// TODO: persist last known position to localStorage so the map can start
		// centered on the user's location on reload, instead of DEFAULT_ORIGIN.
		// location.startGps() is async — position is always null here on first load.
		map = new MapLibreMap({
			container: 'map-container',
			zoom: 14,
			minZoom: 10,
			center: location.position ?? DEFAULT_ORIGIN.coord,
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

			userMarker = new Marker({ element: userCone, rotationAlignment: 'map' });
			// GPS may have already fired before the map finished loading.
			// If we already have a position, add the marker now
			if (location.position) {
				userMarker.setLngLat(location.position).addTo(map);
				map.flyTo({ center: location.position, zoom: 16, duration: 800 });
				markerOnMap = true;
				hasFlewToUser = true;
			}
		});

		map.on('error', (e: ErrorEvent) => {
			console.error('MapLibre error:', e);
		});
	});

	// ── Track user position ───────────────────────────────────────────────
	// The marker is intentionally not added to the map at creation time.
	// It becomes visible only when the first real position arrives.
	$effect(() => {
		const pos = location.position;
		if (!map || !userMarker) return;
		if (pos) {
			userMarker.setLngLat(pos);
			// Add to map on first fix
			if (!markerOnMap) {
				userMarker.addTo(map);
				markerOnMap = true;
			}
			// Fly to the user only on the first position fix
			if (!hasFlewToUser) {
				map.flyTo({ center: pos, zoom: 16, duration: 800 });
				hasFlewToUser = true;
			}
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
		if (!pos) {
			// No position yet — ask for GPS permission. The browser will show its
			// native permission prompt. Once the first fix arrives the $effect above
			// will add the marker and fly to the user automatically.
			location.startGps();
			return;
		}
		if (map) map.flyTo({ center: pos, zoom: 16, duration: 600 });
		toast.show('Recentred');
	}

	function resetNorth() {
		if (map) map.easeTo({ bearing: 0, duration: 300 });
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
