import { bearing, cumulative, distance, lerp } from '#lib/geo.ts';
import type { LngLat } from '#lib/types.ts';

export type LocationMode = 'gps' | 'mock';

// GPS anti-drift tuning ─────────────────────────────────────────────────────
/** Reject fixes less precise than this (metres) once we already have a position. */
const MAX_ACCURACY_M = 50;
/** Minimum move (metres) to count as real; smaller changes are treated as jitter. */
const MIN_MOVE_M = 3;
/** Position smoothing 0–1: fraction of the way to ease toward each new fix. */
const SMOOTHING = 0.35;

/**
 * Where the rider is. Two sources behind one interface:
 *  - 'gps'  → the phone's real GPS (needs HTTPS + permission)
 *  - 'mock' → replays a route line at cycling speed, so you can demo and
 *             usability-test navigation from a chair
 * Screens only read `position`, `heading` and `speed`, so they never care which.
 */
class Location {
	mode = $state<LocationMode>('mock');
	position = $state<LngLat | null>(null);
	heading = $state(0); // degrees, 0 = north
	speed = $state(0); // m/s
	error = $state<string | null>(null);
	/** Mock replay speed-up, e.g. 4 = four times real speed. */
	playbackRate = $state(4);

	#watchId: number | null = null;
	#timer: ReturnType<typeof setInterval> | null = null;

	startGps() {
		this.stop();
		this.mode = 'gps';
		if (!('geolocation' in navigator)) {
			this.error = 'This browser has no GPS access';
			return;
		}
		this.#watchId = navigator.geolocation.watchPosition(
			(p) => {
				const raw: LngLat = [p.coords.longitude, p.coords.latitude];
				const prev = this.position;
				const speed = p.coords.speed ?? 0;
				const accuracy = p.coords.accuracy ?? 999;

				// 1. Accuracy gate: once we have a fix, drop wildly imprecise ones
				//    (they're the main source of "teleporting" drift).
				if (prev && accuracy > MAX_ACCURACY_M) {
					this.error = null;
					return;
				}

				// 2. Dead-zone: if we've barely moved relative to the fix's own
				//    accuracy, treat it as stationary jitter and don't move.
				const moved = prev ? distance(prev, raw) : Infinity;
				const deadzone = Math.max(MIN_MOVE_M, accuracy * 0.5);
				if (prev && moved < deadzone && speed < 0.5) {
					this.speed = 0;
					this.error = null;
					return;
				}

				// 3. Smooth: ease toward the new fix instead of snapping to it.
				const next: LngLat = prev ? lerp(prev, raw, SMOOTHING) : raw;

				// Heading: trust the device heading when moving; else derive a
				// bearing, but only on a real move so noise doesn't spin us.
				if (p.coords.heading != null && !Number.isNaN(p.coords.heading) && speed > 0.5) {
					this.heading = p.coords.heading;
				} else if (prev && moved > 2) {
					this.heading = bearing(prev, next);
				}

				this.position = next;
				this.speed = speed;
				this.error = null;
			},
			(e) => (this.error = e.message),
			{ enableHighAccuracy: true, maximumAge: 1000, timeout: 10_000 }
		);
	}

	/** Replay `line` as if riding it at `speedMs` metres per second. */
	startMock(line: LngLat[], speedMs = 4.2) {
		this.stop();
		this.mode = 'mock';
		if (line.length < 2) return;

		const cum = cumulative(line);
		const total = cum[cum.length - 1];
		let travelled = 0;
		let seg = 0;
		const tickMs = 200;

		this.position = line[0];
		this.heading = bearing(line[0], line[1]);
		this.speed = speedMs;

		this.#timer = setInterval(() => {
			travelled = Math.min(total, travelled + speedMs * (tickMs / 1000) * this.playbackRate);
			while (seg < line.length - 2 && cum[seg + 1] < travelled) seg++;
			const segLen = cum[seg + 1] - cum[seg] || 1;
			this.position = lerp(line[seg], line[seg + 1], (travelled - cum[seg]) / segLen);
			this.heading = bearing(line[seg], line[seg + 1]);
			if (travelled >= total) {
				this.speed = 0;
				this.stop();
			}
		}, tickMs);
	}

	stop() {
		if (this.#watchId != null) navigator.geolocation.clearWatch(this.#watchId);
		if (this.#timer) clearInterval(this.#timer);
		this.#watchId = null;
		this.#timer = null;
	}
}

export const location = new Location();
