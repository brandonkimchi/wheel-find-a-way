<script lang="ts">
	/**
	 * PLACEHOLDER MAP.
	 *
	 * Stands in for the real map until the LTA map API is wired up. It already
	 * has everything around the map from the sketches — compass, recenter,
	 * Report button and the rider puck — so screens can be designed and tested now.
	 *
	 * Overlays (routes, recorded trail) are drawn as SVG in a coordinate space
	 * centred on the rider: (0,0) is the rider, roughly −50…50 each way.
	 * When the real map arrives, replace the <svg> below with the map and
	 * draw the same overlays as map layers instead.
	 */
	import type { Snippet } from 'svelte';
	import { Compass, Navigation, TriangleAlert } from '@lucide/svelte';
	import ReportSheet from './ReportSheet.svelte';
	import { toast } from '#lib/stores/toast.svelte.ts';

	interface Props {
		/** rider heading in degrees (0 = north) — rotates the view cone */
		heading?: number;
		/** SVG content drawn on the map (rider-centred coordinates) */
		overlay?: Snippet;
	}

	let { heading = 0, overlay }: Props = $props();
	let reportOpen = $state(false);
</script>

<div class="map">
	<svg
		class="canvas"
		viewBox="-50 -50 100 100"
		preserveAspectRatio="xMidYMid slice"
		aria-hidden="true"
	>
		<defs>
			<pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse" x="-50" y="-50">
				<path d="M8 0H0V8" fill="none" stroke="var(--map-grid)" stroke-width="0.4" />
			</pattern>
		</defs>
		<rect x="-100" y="-100" width="200" height="200" fill="url(#grid)" />

		{@render overlay?.()}

		<!-- rider puck with heading cone (the "V" in the sketches) -->
		<g transform="rotate({heading})">
			<path d="M0 0 L-6 -13 A14 14 0 0 1 6 -13 Z" fill="var(--rider)" opacity="0.18" />
		</g>
		<circle r="3.4" fill="var(--surface)" stroke="var(--rider)" stroke-width="1" />
		<circle r="2" fill="var(--rider)" />
	</svg>

	<span class="placeholder-tag">Map placeholder · LTA map goes here</span>

	<button
		class="ctrl compass"
		type="button"
		aria-label="Reset to north"
		onclick={() => toast.show('Map rotation comes with the real map')}
	>
		<Compass size={24} />
	</button>
	<button
		class="ctrl recenter"
		type="button"
		aria-label="Recenter on my location"
		onclick={() => toast.show('Recentred')}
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
	.placeholder-tag {
		position: absolute;
		top: var(--sp-3);
		left: var(--sp-3);
		padding: 2px var(--sp-2);
		border-radius: 999px;
		background: rgb(255 255 255 / 0.7);
		color: var(--text-muted);
		font-size: 10px;
		font-weight: 600;
		letter-spacing: 0.02em;
		pointer-events: none;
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
</style>
