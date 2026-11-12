/**
 * Sample content for every screen, taken from the iteration 2 sketches.
 * Replace with real data (API / database) later — screens only depend on these shapes.
 */
import type { LngLat } from '#lib/types.ts';

export interface FeedPost {
	id: string;
	author: string;
	from: string;
	to: string;
	km: number;
	minutes: number;
	rating: number;
	ratingCount: number;
	comments: number;
	/** route drawn in the thumbnail, SVG path in a 100 × 50 box */
	path: string;
}

export const FEED: FeedPost[] = [
	{
		id: 'p1',
		author: 'John T.',
		from: 'East Coast Park',
		to: 'Marina Bay',
		km: 19,
		minutes: 45,
		rating: 4.6,
		ratingCount: 124,
		comments: 48,
		path: 'M18 34 C18 42 24 44 30 40 S36 30 44 32 S52 36 58 30 S66 24 72 26 S80 18 84 14'
	},
	{
		id: 'p2',
		author: 'Alan A.',
		from: 'Tuas West Road MRT',
		to: 'First Lamp Post',
		km: 4,
		minutes: 16,
		rating: 4.2,
		ratingCount: 37,
		comments: 12,
		path: 'M22 40 C30 40 34 34 40 34 S50 36 54 30 S60 22 66 22 S74 18 78 12'
	},
	{
		id: 'p3',
		author: 'Mei L.',
		from: 'Bedok Reservoir',
		to: 'Tampines Eco Green',
		km: 7,
		minutes: 24,
		rating: 4.8,
		ratingCount: 89,
		comments: 21,
		path: 'M16 16 C26 12 30 22 38 24 S48 18 56 24 S62 38 70 38 S80 34 86 36'
	}
];

export interface RecentPlace {
	name: string;
	/** [lng, lat] — lets the Navigate screen plan a real route to this place */
	coord: LngLat;
	minutes?: number;
	km?: number;
}

/** 2A — Navigate: recent destinations */
export const RECENT_PLACES: RecentPlace[] = [
	{ name: 'Tampines Mall', coord: [103.9452, 1.3527], minutes: 25, km: 9 },
	{ name: 'Bedok Mall', coord: [103.9297, 1.3254], minutes: 18, km: 6 },
	{ name: 'SUTD', coord: [103.9634, 1.3413], minutes: 12, km: 3 },
	{ name: 'Changi City Point', coord: [103.963, 1.3343], minutes: 8, km: 2 }
];

export interface RecentRoute {
	from: string;
	to: string;
	minutes?: number;
	km?: number;
}

/** 2B — Follow Route: recently ridden routes */
export const RECENT_ROUTES: RecentRoute[] = [
	{ from: 'Bedok', to: 'SUTD', minutes: 33, km: 9 },
	{ from: 'Marina Bay', to: 'East Coast Park', minutes: 48, km: 16 }
];

export interface NearbyRoute {
	id: string;
	name: string;
	km: number;
	minutes: number;
	/** loop drawn on the placeholder map, rider-centred SVG coords (−50…50) */
	path: string;
	/** where the number badge sits */
	label: [number, number];
}

/** 2B — Follow Route: nearby routes shown on the map (numbered loops) */
export const NEARBY_ROUTES: NearbyRoute[] = [
	{
		id: 'r1',
		name: 'Route 1',
		km: 5.2,
		minutes: 22,
		path: 'M-40 -32 C-34 -36 -24 -35 -22 -30 L-22 -16 C-22 -12 -28 -12 -28 -8 L-28 -2 C-28 2 -22 2 -22 6 L-22 22 C-22 28 -30 30 -36 28 C-42 26 -42 18 -44 10 L-44 -2 C-44 -8 -40 -10 -40 -16 Z',
		label: [-20, -36]
	},
	{
		id: 'r2',
		name: 'Route 2',
		km: 3.1,
		minutes: 14,
		path: 'M18 -12 C22 -18 30 -16 34 -14 C38 -10 36 -4 40 0 C44 4 44 12 40 14 C34 16 26 16 24 12 C22 8 26 4 20 2 C14 0 14 -6 18 -12 Z',
		label: [18, -18]
	}
];
