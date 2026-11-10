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
}

export const mapView = new MapViewStore();
