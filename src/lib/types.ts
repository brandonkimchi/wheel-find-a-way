/** [longitude, latitude] — the order MapLibre and GeoJSON use. */
export type LngLat = [number, number];

export interface Place {
	name: string;
	coord: LngLat;
}

export interface RouteStep {
	instruction: string;
	/** metres covered by this step */
	distance: number;
	/** index into Route.coordinates where this step starts */
	startIndex: number;
	/** 'left' | 'right' | 'straight' | 'arrive' … used to pick the turn icon */
	maneuver: Maneuver;
}

export type Maneuver =
	'depart' | 'straight' | 'left' | 'right' | 'slight-left' | 'slight-right' | 'arrive';

export interface Route {
	from: Place;
	to: Place;
	coordinates: LngLat[];
	/** metres */
	distance: number;
	/** seconds */
	duration: number;
	steps: RouteStep[];
	/** where the route came from — shown in the UI so you know if you're on mock data */
	source: 'mock' | 'openrouteservice';
}
