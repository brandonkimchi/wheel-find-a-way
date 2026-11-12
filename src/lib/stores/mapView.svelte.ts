import type { BikeParking, Route } from '#lib/types.ts';

/**
 * Shared map-view settings.
 *
 * The map lives in the `/map` +layout.svelte, so the individual map sub-pages
 * (navigate, follow, record) can't pass props to it directly — they're
 * rendered as the layout's children, not as MapView's parent.  This store is
 * the communication channel: pages write to it, the layout's MapView reads
 * from it.
 */
class MapViewStore {
	/** Rider heading in degrees (0 = north) — rotates the view cone. */
	heading = $state(0);

	/** Route to draw on the map as a line layer (null = none). */
	route = $state<Route | null>(null);

	/**
	 * Bumped whenever the map should re-fit its viewport to the whole route
	 * (i.e. a brand-new destination). Reroutes to a nearby parking spot leave
	 * this untouched so the map keeps the rider's current zoom/position.
	 */
	fitToken = $state(0);

	/** Set a new route and ask the map to fit its viewport to it. */
	setRoute(route: Route, fit = true) {
		this.route = route;
		if (fit) this.fitToken++;
	}

	/** Bike-parking spots to drop as markers. */
	parking = $state<BikeParking[]>([]);

	/** Index of the highlighted parking spot in `parking`, or null. */
	selectedParking = $state<number | null>(null);

	/** Clear everything the Navigate flow put on the map. */
	clear() {
		this.route = null;
		this.parking = [];
		this.selectedParking = null;
	}
}

export const mapView = new MapViewStore();
