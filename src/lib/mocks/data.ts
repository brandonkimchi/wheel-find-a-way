/**
 * Sample content for every screen, taken from the iteration 2 sketches.
 * Replace with real data (API / database) later — screens only depend on these shapes.
 */
import type { LngLat } from '#lib/types.ts';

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
