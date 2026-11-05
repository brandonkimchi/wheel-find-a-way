import type { LngLat } from '#lib/types.ts';

/**
 * Sample content for every screen, taken from the iteration 2 sketches.
 * Replace with real data (API / database) later — screens only depend on these shapes.
 */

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
	/** [lng, lat] so Navigate can route there */
	coord: LngLat;
	minutes?: number;
	km?: number;
}

/** 2A — Navigate: recent destinations */
export const RECENT_PLACES: RecentPlace[] = [
	{ name: 'Tampines Mall', coord: [103.945, 1.3525], minutes: 25, km: 9 },
	{ name: 'Bedok Mall', coord: [103.9293, 1.3248], minutes: 18, km: 6 },
	{ name: 'Changi City Point', coord: [103.9617, 1.3346], minutes: 12, km: 3 }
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
	/** the loop, as [lng, lat] points drawn on the map */
	coordinates: LngLat[];
}

/** Build a loop from [east, north] offsets in metres around a centre point. */
function loop(center: LngLat, offsets: [number, number][]): LngLat[] {
	const mPerDegLat = 111_320;
	const mPerDegLng = mPerDegLat * Math.cos((center[1] * Math.PI) / 180);
	const pts = offsets.map(([e, n]): LngLat => [
		center[0] + e / mPerDegLng,
		center[1] + n / mPerDegLat
	]);
	return [...pts, pts[0]]; // close the loop
}

/** 2B — Follow Route: nearby routes shown on the map (numbered loops around SUTD) */
export const NEARBY_ROUTES: NearbyRoute[] = [
	{
		id: 'r1',
		name: 'Route 1',
		km: 5.2,
		minutes: 22,
		coordinates: loop(
			[103.9634, 1.3413],
			[
				[-900, 600],
				[-200, 650],
				[300, 500],
				[700, 200],
				[750, -400],
				[300, -700],
				[-400, -650],
				[-850, -200],
				[-950, 200]
			]
		)
	},
	{
		id: 'r2',
		name: 'Route 2',
		km: 3.1,
		minutes: 14,
		coordinates: loop(
			[103.9634, 1.3413],
			[
				[200, 150],
				[700, 250],
				[1100, 100],
				[1150, -350],
				[800, -550],
				[350, -400],
				[150, -150]
			]
		)
	}
];
