import { answeredIds, hazardsIn, type Hazard } from '#lib/services/hazards.ts';
import { auth } from '#lib/stores/auth.svelte.ts';
import { supabase } from '#lib/supabase.ts';
import type { LngLat } from '#lib/types.ts';

/** Active hazards around what the map is showing, shared by the map and Navigate. */
class HazardStore {
	list = $state<Hazard[]>([]);
	/** hazards you've already answered, so you aren't asked twice */
	answered = $state(new Set<string>());
	#lastBox: [LngLat, LngLat] | null = null;
	/** the map view that #lastBox was padded from */
	#lastView: [LngLat, LngLat] | null = null;
	#answeredLoaded = false;

	/** when #lastBox was loaded (ms) */
	#loadedAt = 0;

	/**
	 * Load hazards for what the map shows (west/south, east/north). Fetches a box
	 * 50% bigger and skips reloads while the view stays inside it, because during
	 * navigation the camera moves every second. Silent when logged out.
	 */
	async load(view: [LngLat, LngLat], force = false) {
		if (!supabase || !auth.user) return;
		const fresh = Date.now() - this.#loadedAt < 60_000;
		if (!force && fresh && this.#lastBox && contains(this.#lastBox, view)) return;

		this.#lastView = view;
		const [[w, s], [e, n]] = view;
		const padX = (e - w) / 4;
		const padY = (n - s) / 4;
		const box: [LngLat, LngLat] = [
			[w - padX, s - padY],
			[e + padX, n + padY]
		];
		this.#lastBox = box;
		this.#loadedAt = Date.now();
		try {
			const [list, answered] = await Promise.all([
				hazardsIn(box),
				this.#answeredLoaded ? null : answeredIds()
			]);
			if (this.#lastBox !== box) return; // a newer load is on its way
			this.list = list;
			if (answered) {
				this.answered = answered;
				this.#answeredLoaded = true;
			}
		} catch (e) {
			console.error('Hazards failed to load:', e);
		}
	}

	/** Reload the last box, e.g. after reporting. */
	refresh() {
		if (this.#lastView) return this.load(this.#lastView, true);
	}

	markAnswered(id: string) {
		this.answered = new Set([...this.answered, id]);
	}
}

function contains([[w, s], [e, n]]: [LngLat, LngLat], [[w2, s2], [e2, n2]]: [LngLat, LngLat]) {
	return w2 >= w && s2 >= s && e2 <= e && n2 <= n;
}

export const hazards = new HazardStore();
