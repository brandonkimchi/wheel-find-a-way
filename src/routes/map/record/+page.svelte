<script lang="ts">
	// 2C. Map View (Ride & Record) — press to start, live timer + distance, pause for
	// a break, stop to save.
	// The recording itself lives in the shared `ride` store, so it keeps running
	// while you plan a route or navigate; this screen is its controls.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ChevronLeft, Pause, Play } from '@lucide/svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { mockRoute } from '#lib/mocks/mockRoute.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { navSettings } from '#lib/stores/navSettings.svelte.ts';
	import { ride, saveRecording } from '#lib/stores/ride.svelte.ts';

	function start() {
		location.startCompass(); // a tap: iPhones allow asking for the compass now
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
			<span class="stat" class:on-hold={ride.paused} aria-label="Elapsed time">{ride.clock}</span>
			<div class="buttons">
				<button
					class="pause"
					class:resume={ride.paused}
					type="button"
					aria-label={ride.paused ? 'Resume recording' : 'Pause recording'}
					onclick={() => (ride.paused ? ride.resume() : ride.pause())}
				>
					{#if ride.paused}
						<Play size={22} fill="currentColor" />
					{:else}
						<Pause size={22} fill="currentColor" />
					{/if}
				</button>
				<button
					class="rec stop"
					class:still={ride.paused}
					type="button"
					aria-label="Stop recording and save"
					onclick={stop}
				>
					<span class="square"></span>
				</button>
			</div>
			<span class="stat right" class:on-hold={ride.paused} aria-label="Distance">
				{(ride.metres / 1000).toFixed(1)} km
			</span>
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
	{#if ride.paused}
		<p class="demo" role="status">Paused — time and distance are on hold. Tap play to carry on.</p>
	{:else if isDemo}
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
	/* paused: the numbers have stopped, so they go grey */
	.stat.on-hold {
		color: var(--text-muted);
	}
	.right,
	.hint {
		justify-self: end;
	}
	.buttons {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
	}
	/* Pause sits beside Stop, smaller so Stop stays the main button; it turns
	   into a filled Resume button while paused */
	.pause {
		width: var(--tap);
		height: var(--tap);
		display: grid;
		place-items: center;
		border: 2.5px solid var(--text);
		border-radius: 50%;
		background: var(--surface);
		color: var(--text);
		cursor: pointer;
	}
	.pause:active {
		transform: scale(0.95);
	}
	.pause.resume {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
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
	.stop.still {
		animation: none;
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
