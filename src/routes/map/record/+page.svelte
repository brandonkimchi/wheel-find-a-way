<script lang="ts">
	// 2C. Map View (Ride & Record) — press to start, live timer + distance, stop to save
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy, untrack } from 'svelte';
	import { ChevronLeft } from '@lucide/svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { distance } from '#lib/geo.ts';
	import { DEFAULT_ORIGIN } from '#lib/mocks/places.ts';
	import { mockRoute } from '#lib/mocks/mockRoute.ts';
	import { createRoute } from '#lib/services/routes.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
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
		// GPS is managed by the shared map layout — no need to restart it here.
	}

	async function stop() {
		recording = false;
		clearInterval(timer);
		// If we fell back to mock mode, hand control back to real GPS so the
		// persistent map keeps tracking. If GPS was already running, leave it.
		const demo = location.mode === 'mock';
		if (demo) location.startGps();
		const ride = { coordinates: trail, metres, seconds: elapsed };
		trail = [];
		// a demo ride isn't real riding: don't add it to your rides or km
		if (demo) return toast.show('Demo ride finished (not saved)');
		await saveRide(ride);
	}

	/** Save the ride to "Recorded" and open it, so it can be shared. */
	async function saveRide(ride: { coordinates: LngLat[]; metres: number; seconds: number }) {
		if (ride.coordinates.length < 2 || ride.metres < 30) {
			return toast.show('Ride too short to save');
		}
		if (!auth.user) return toast.show('Log in to save your rides', 3000);
		try {
			const started = new Date(Date.now() - ride.seconds * 1000);
			const id = await createRoute({
				kind: 'recorded',
				name: `Ride · ${started.toLocaleString('en-SG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`,
				waypoints: [],
				coordinates: $state.snapshot(ride.coordinates),
				steps: [],
				distance_m: Math.round(ride.metres),
				duration_s: ride.seconds
			});
			toast.show(`Ride saved · ${(ride.metres / 1000).toFixed(1)} km in ${clock(ride.seconds)}`);
			await goto(resolve('/map/routes/[id]', { id }));
		} catch (e) {
			console.error('Saving ride failed:', e);
			toast.show('Could not save your ride');
		}
	}

	// GPS blocked or off (e.g. on a laptop, or permission denied)? Fall back to a demo
	// ride so the screen still works. A slow first fix is not a reason: keep waiting.
	$effect(() => {
		if (recording && location.mode === 'gps' && location.blocked) {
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
		// Don't stop GPS — the shared map layout owns the GPS lifecycle.
		// If we were in mock mode, resume real GPS for the persistent map.
		if (location.mode === 'mock') location.startGps();
		mapView.heading = 0;
	});

	function clock(s: number) {
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		return [h, m, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
	}

	// Rotate the rider cone on the shared map while recording
	$effect(() => {
		mapView.heading = recording ? location.heading : 0;
	});
</script>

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
