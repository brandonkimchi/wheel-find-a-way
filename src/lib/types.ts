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

/** Which backend produced a route — shown in the UI so you know if you're on mock data. */
export type RouteSource = 'mock' | 'onemap' | 'openrouteservice';

export interface Route {
	from: Place;
	to: Place;
	coordinates: LngLat[];
	/** metres */
	distance: number;
	/** seconds */
	duration: number;
	steps: RouteStep[];
	source: RouteSource;
}

/** Which backend produced the parking list. */
export type ParkingSource = 'mock' | 'lta' | 'osm';

/** One bicycle parking spot (racks, yellow box, …). */
export interface BikeParking {
	id: string;
	/** e.g. "TAMPINES MRT STATION" or "Blk 123 void deck" */
	name: string;
	coord: LngLat;
	/** number of bikes it fits, if known */
	capacity?: number;
	/** "Racks", "Yellow Box", "Stands", … if known */
	rackType?: string;
	/** covered from rain, if known */
	sheltered?: boolean;
	/** metres from the search point */
	distance: number;
	source: ParkingSource;
}
