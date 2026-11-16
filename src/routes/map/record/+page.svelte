<script lang="ts">
	// 2C. Map View (Ride & Record) — press to start, live timer + distance, stop to save.
	// The recording itself lives in the shared `ride` store, so it keeps running
	// while you plan a route or navigate; this screen is its controls.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ChevronLeft } from '@lucide/svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { mockRoute } from '#lib/mocks/mockRoute.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { navSettings } from '#lib/stores/navSettings.svelte.ts';
	import { ride, saveRecording } from '#lib/stores/ride.svelte.ts';

	function start() {
		ride.start();
	}

	async function stop() {
		const finished = ride.stop();
		// A no-GPS demo ride borrowed the mock position source: hand it back to real GPS.
		if (finished.demo) location.startGps();
		const id = await saveRecording(finished);
		// Open the saved ride so it can be shared.
		if (id) await goto(resolve('/map/routes/[id]', { id }));
	}

	// GPS blocked or off (e.g. on a laptop, or permission denied)? Fall back to a demo
	// ride so the screen still works. A slow first fix is not a reason: keep waiting.
	// (With "Simulate ride" on, the rider is already parked at the demo origin.)
	$effect(() => {
		if (ride.recording && location.mode === 'gps' && location.blocked) {
			const demo = mockRoute(DEFAULT_ORIGIN, {
				name: 'demo',
				coord: [DEFAULT_ORIGIN.coord[0] - 0.012, DEFAULT_ORIGIN.coord[1] + 0.009]
			});
			location.error = null;
			location.startMock(demo.coordinates);
		}
	});

	const isDemo = $derived(ride.recording && location.mode === 'mock' && !navSettings.simulate);
</script>

<Panel handle={false}>
	<div class="controls">
		{#if ride.recording}
			<span class="stat" aria-label="Elapsed time">{ride.clock}</span>
			<button class="rec stop" type="button" aria-label="Stop recording" onclick={stop}>
				<span class="square"></span>
			</button>
			<span class="stat right" aria-label="Distance">{(ride.metres / 1000).toFixed(1)} km</span>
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
	{#if isDemo}
		<p class="demo">No GPS here — showing a demo ride</p>
	{:else if ride.recording}
		<p class="demo">Recording keeps going while you navigate — stop here or on arrival</p>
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
