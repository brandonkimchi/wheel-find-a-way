<script lang="ts">
	/**
	 * The real map: OneMap (Singapore Land Authority) tiles rendered with Leaflet.
	 *
	 * Everything around it from the sketches is still here — compass, recenter,
	 * Report button and the rider puck. Screens pass lng/lat data in and this
	 * component turns it into map layers:
	 *   route   → the accent line to ride (Navigate)
	 *   trail   → where you've ridden (Ride & Record)
	 *   routes  → selectable loops with number badges (Follow Route)
	 *   markers → numbered pins, e.g. bicycle parking
	 */
	import { onDestroy, onMount } from 'svelte';
	import L from 'leaflet';
	import 'leaflet/dist/leaflet.css';
	import { Compass, Navigation, TriangleAlert } from '@lucide/svelte';
	import ReportSheet from './ReportSheet.svelte';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { LngLat } from '#lib/types.ts';

	export interface MapRoute {
		id: string;
		coordinates: LngLat[];
		active?: boolean;
		/** number badge drawn at the start of the loop */
		label?: string;
		onclick?: () => void;
	}

	export interface MapMarker {
		id: string;
		coord: LngLat;
		label?: string;
		active?: boolean;
		onclick?: () => void;
	}

	interface Props {
		/** where the rider is; defaults to the demo origin */
		rider?: LngLat | null;
		/** rider heading in degrees (0 = north) — rotates the view cone */
		heading?: number;
		route?: LngLat[];
		trail?: LngLat[];
		routes?: MapRoute[];
		markers?: MapMarker[];
		/** zoom so that route / routes / markers are all visible */
		fit?: boolean;
		/** keep the rider centred as they move (riding) */
		follow?: boolean;
	}

	let {
		rider = null,
		heading = 0,
		route = [],
		trail = [],
		routes = [],
		markers = [],
		fit = false,
		follow = false
	}: Props = $props();

	let reportOpen = $state(false);
	let container: HTMLDivElement;
	let map: L.Map;

	// OneMap base map — free, attribution required. Styles: Default, Night, Grey, Original, LandLot.
	const TILES = 'https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png';
	const ATTRIBUTION =
		'<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener">OneMap</a> © ' +
		'<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener">SLA</a>';
	const SG_BOUNDS = L.latLngBounds([1.144, 103.535], [1.494, 104.502]);

	const latLng = ([lng, lat]: LngLat): L.LatLngExpression => [lat, lng];
	const position = $derived(rider ?? DEFAULT_ORIGIN.coord);

	// Layers, created once; effects below keep them in sync with the props.
	let riderMarker: L.Marker;
	let routeLine: L.Polyline;
	let trailLine: L.Polyline;
	const routesLayer = L.layerGroup();
	const markersLayer = L.layerGroup();

	onMount(() => {
		map = L.map(container, {
			center: latLng(position),
			zoom: 15,
			minZoom: 11,
			maxZoom: 19,
			maxBounds: SG_BOUNDS.pad(0.5),
			zoomControl: false,
			attributionControl: false
		});
		L.control.attribution({ position: 'topleft', prefix: false }).addTo(map);
		L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, detectRetina: true }).addTo(map);

		routeLine = L.polyline([], {
			color: 'var(--accent)',
			weight: 6,
			opacity: 0.9,
			lineCap: 'round',
			lineJoin: 'round'
		}).addTo(map);
		trailLine = L.polyline([], { color: 'var(--accent)', weight: 5, lineCap: 'round' }).addTo(map);
		routesLayer.addTo(map);
		markersLayer.addTo(map);

		riderMarker = L.marker(latLng(position), {
			icon: L.divIcon({ className: 'wfa-rider', iconSize: [0, 0], html: riderHtml(heading) }),
			interactive: false,
			zIndexOffset: 1000
		}).addTo(map);

		// The map lives inside a flex layout, so make sure Leaflet measures it once laid out.
		const ro = new ResizeObserver(() => map.invalidateSize());
		ro.observe(container);
		return () => ro.disconnect();
	});

	onDestroy(() => map?.remove());

	function riderHtml(deg: number) {
		return `<span class="cone" style="transform: rotate(${deg}deg)"></span><span class="dot"></span>`;
	}

	function pin(m: { label?: string; active?: boolean }, extra = '') {
		return L.divIcon({
			className: 'wfa-pin-wrap',
			iconSize: [26, 26],
			iconAnchor: [13, 13],
			html: `<span class="wfa-pin ${m.active ? 'active' : ''} ${extra}">${m.label ?? ''}</span>`
		});
	}

	// Rider: move the puck and rotate the cone
	$effect(() => {
		if (!map) return;
		riderMarker.setLatLng(latLng(position));
		riderMarker.setIcon(
			L.divIcon({ className: 'wfa-rider', iconSize: [0, 0], html: riderHtml(heading) })
		);
		if (follow) map.panTo(latLng(position), { animate: true, duration: 0.3 });
	});

	// Route to ride + recorded trail
	$effect(() => {
		if (!map) return;
		routeLine.setLatLngs(route.map(latLng));
	});
	$effect(() => {
		if (!map) return;
		trailLine.setLatLngs(trail.map(latLng));
	});

	// Selectable loops (Follow Route)
	$effect(() => {
		if (!map) return;
		routesLayer.clearLayers();
		for (const r of routes) {
			const line = L.polyline(r.coordinates.map(latLng), {
				color: r.active ? 'var(--accent)' : 'var(--text)',
				weight: r.active ? 6 : 4,
				opacity: 0.9,
				lineJoin: 'round'
			});
			if (r.onclick) line.on('click', r.onclick);
			routesLayer.addLayer(line);
			if (r.label && r.coordinates[0]) {
				const badge = L.marker(latLng(r.coordinates[0]), { icon: pin(r), zIndexOffset: 500 });
				if (r.onclick) badge.on('click', r.onclick);
				routesLayer.addLayer(badge);
			}
		}
	});

	// Numbered pins (bicycle parking, destination)
	$effect(() => {
		if (!map) return;
		markersLayer.clearLayers();
		for (const m of markers) {
			const marker = L.marker(latLng(m.coord), { icon: pin(m, m.label ? '' : 'dest') });
			if (m.onclick) marker.on('click', m.onclick);
			markersLayer.addLayer(marker);
		}
	});

	// Zoom to fit whatever is on the map (plus the rider) when asked
	$effect(() => {
		if (!map || !fit) return;
		const pts: LngLat[] = [
			position,
			...route,
			...routes.flatMap((r) => r.coordinates),
			...markers.map((m) => m.coord)
		];
		if (pts.length < 2) return;
		map.fitBounds(L.latLngBounds(pts.map(latLng)), { padding: [36, 36], maxZoom: 17 });
	});

	function recenter() {
		map.flyTo(latLng(position), Math.max(map.getZoom(), 16), { duration: 0.5 });
		toast.show('Recentred');
	}
</script>

<div class="map">
	<div class="canvas" bind:this={container}></div>

	<button
		class="ctrl compass"
		type="button"
		aria-label="Reset to north"
		onclick={() => toast.show('Map is already north-up')}
	>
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
		isolation: isolate; /* keep Leaflet's z-indexes from escaping under the panel */
	}
	.canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 0;
	}
	.ctrl,
	.report {
		position: absolute;
		z-index: 1100; /* above Leaflet's controls (1000) */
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

	/* Leaflet-injected DOM, so these must be global */
	.map :global(.leaflet-control-attribution) {
		margin: var(--sp-3);
		padding: 2px var(--sp-2);
		border-radius: 999px;
		background: rgb(255 255 255 / 0.75);
		color: var(--text-muted);
		font-size: 10px;
		font-weight: 600;
	}
	.map :global(.leaflet-control-attribution a) {
		color: var(--text);
	}
	.map :global(.wfa-rider) {
		background: none;
		border: none;
	}
	.map :global(.wfa-rider .dot) {
		position: absolute;
		left: -9px;
		top: -9px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--rider);
		border: 3px solid var(--surface);
		box-shadow: var(--shadow-sm);
	}
	.map :global(.wfa-rider .cone) {
		position: absolute;
		left: -28px;
		top: -64px;
		width: 56px;
		height: 64px;
		background: var(--rider);
		opacity: 0.2;
		clip-path: polygon(50% 100%, 0 0, 100% 0);
		transform-origin: 50% 100%;
	}
	.map :global(.wfa-pin-wrap) {
		background: none;
		border: none;
	}
	.map :global(.wfa-pin) {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--surface);
		border: 2px solid var(--text);
		box-shadow: var(--shadow-sm);
		font-size: 12px;
		font-weight: 800;
		color: var(--text);
		cursor: pointer;
	}
	.map :global(.wfa-pin.active) {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-ink);
	}
	.map :global(.wfa-pin.dest) {
		width: 18px;
		height: 18px;
		margin: 4px;
		background: var(--text);
		border-color: var(--surface);
	}
</style>
