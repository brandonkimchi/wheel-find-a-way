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
	source: 'mock' | 'openrouteservice' | 'onemap';
}

/** A bike-parking location near a point, from the LTA DataMall Bicycle Parking dataset. */
export interface BikeParking {
	/** human-readable location, e.g. "Blk 123 Tampines St 11" */
	description: string;
	coord: LngLat;
	/** e.g. 'Yellow Box', 'Racks', 'MRT' — raw LTA rack type */
	rackType: string;
	/** number of parking slots */
	rackCount: number;
	/** whether the parking is sheltered from rain */
	sheltered: boolean;
}

/** A ride someone finished, shown as a card on the home feed. */
export interface FeedPost {
	id: string;
	author: string;
	from: string;
	to: string;
	km: number;
	minutes: number;
	/** average rating, 0 when nobody has rated it yet */
	rating: number;
	ratingCount: number;
	comments: number;
	/** route drawn in the thumbnail, SVG path in a 100 × 50 box */
	path: string;
	/** when the ride was finished (undefined for sample posts) */
	createdAt?: string;
	/** the signed-in user's own rating, if any */
	myRating?: number;
	/** bookmarked by the signed-in user */
	saved?: boolean;
	/** built-in sample post, not a database row — social actions are disabled */
	sample?: boolean;
}

/** A comment under a ride on the feed. */
export interface RideComment {
	id: string;
	author: string;
	/** written by the signed-in user */
	mine: boolean;
	body: string;
	createdAt: string;
}
