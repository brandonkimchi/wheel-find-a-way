<script lang="ts">
	// 2C. Map View (Ride & Record) — press to start, live timer + distance, stop to save
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy, untrack } from 'svelte';
	import { ChevronLeft } from '@lucide/svelte';
	import MapView from '#lib/map/MapView.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { distance } from '#lib/geo.ts';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { mockRoute } from '#lib/mocks/mockRoute.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { LngLat } from '#lib/types.ts';

	let recording = $state(false);
	let elapsed = $state(0); // seconds
	let metres = $state(0);
	let trail = $state<LngLat[]>([]);
	let timer: ReturnType<typeof setInterval> | undefined;

	function start() {
		recording = true;
		elapsed = 0;
		metres = 0;
		trail = [];
		timer = setInterval(() => elapsed++, 1000);
		location.position = null;
		location.startGps();
	}

	function stop() {
		recording = false;
		clearInterval(timer);
		location.stop();
		toast.show(`Ride saved · ${(metres / 1000).toFixed(1)} km in ${clock(elapsed)}`, 3000);
		trail = [];
	}

	// No GPS (e.g. on a laptop, or permission denied)? Fall back to a demo ride so the screen still works.
	$effect(() => {
		if (recording && location.mode === 'gps' && location.error) {
			const demo = mockRoute(DEFAULT_ORIGIN, {
				name: 'demo',
				coord: [DEFAULT_ORIGIN.coord[0] - 0.012, DEFAULT_ORIGIN.coord[1] + 0.009]
			});
			location.error = null;
			location.startMock(demo.coordinates);
		}
	});

	// Grow the trail and distance as the position updates
	$effect(() => {
		const p = location.position;
		if (!recording || !p) return;
		// untrack: only re-run when the position changes, not when we update trail/metres
		untrack(() => {
			const last = trail.at(-1);
			if (!last) trail.push(p);
			else if (distance(last, p) > 3) {
				metres += distance(last, p);
				trail.push(p);
			}
		});
	});

	onDestroy(() => {
		clearInterval(timer);
		location.stop();
	});

	function clock(s: number) {
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		return [h, m, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
	}

	// Project lng/lat onto the placeholder map, centred on the rider (~800 m across)
	const K = (100 * 111_320) / 800;
	const trailPath = $derived.by(() => {
		const c = location.position;
		if (!c || trail.length < 2) return '';
		const cos = Math.cos((c[1] * Math.PI) / 180);
		const pts = [...trail, c].map(
			([lng, lat]) => `${((lng - c[0]) * K * cos).toFixed(2)} ${(-(lat - c[1]) * K).toFixed(2)}`
		);
		return `M${pts.join(' L')}`;
	});
</script>

<MapView heading={recording ? location.heading : 0}>
	{#snippet overlay()}
		{#if trailPath}
			<path
				d={trailPath}
				fill="none"
				stroke="var(--accent)"
				stroke-width="1.4"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{/if}
	{/snippet}
</MapView>

<Panel handle={false}>
	<div class="controls">
		{#if recording}
			<span class="stat" aria-label="Elapsed time">{clock(elapsed)}</span>
			<button class="rec stop" type="button" aria-label="Stop recording" onclick={stop}>
				<span class="square"></span>
			</button>
			<span class="stat right" aria-label="Distance">{(metres / 1000).toFixed(1)} km</span>
		{:else}
			<button class="back" type="button" onclick={() => goto(resolve('/map'))}>
				<ChevronLeft size={28} strokeWidth={2.6} />
				Back
			</button>
			<button class="rec" type="button" aria-label="Start recording" onclick={start}>
				<span class="dot"></span>
			</button>
			<span class="hint">Tap to record</span>
		{/if}
	</div>
	{#if recording && location.mode === 'mock'}
		<p class="demo">No GPS here — showing a demo ride</p>
	{/if}
</Panel>

<style>
	.controls {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		min-height: 84px;
		padding-top: var(--sp-3);
	}
	.stat {
		font-size: var(--fs-lg);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	.right,
	.hint {
		justify-self: end;
	}
	.hint {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.back {
		justify-self: start;
		display: flex;
		align-items: center;
		height: var(--tap);
		padding: 0;
		border: none;
		background: none;
		font-size: var(--fs-lg);
		font-weight: 700;
		cursor: pointer;
	}
	.rec {
		width: 68px;
		height: 68px;
		display: grid;
		place-items: center;
		border: 5px solid var(--text);
		border-radius: 50%;
		background: var(--surface);
		cursor: pointer;
	}
	.rec:active {
		transform: scale(0.95);
	}
	.dot {
		width: 38px;
		height: 38px;
		border-radius: 50%;
		background: var(--danger);
	}
	.square {
		width: 24px;
		height: 24px;
		border-radius: 4px;
		background: var(--text);
	}
	.stop {
		animation: pulse 1.6s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			box-shadow: 0 0 0 8px rgb(224 64 58 / 0.18);
		}
	}
	.demo {
		margin: var(--sp-2) 0 0;
		text-align: center;
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
</style>
