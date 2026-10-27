import type { Place } from '#lib/types.ts';

// Start point for demos. Swap for wherever your usability tests happen.
export const DEFAULT_ORIGIN: Place = { name: 'SUTD', coord: [103.9634, 1.3413] };

// Preset destinations so testers can plan a ride without typing.
// Coordinates are approximate — fine for a prototype.
export const PRESET_DESTINATIONS: Place[] = [
	{ name: 'Changi City Point', coord: [103.9617, 1.3346] },
	{ name: 'Bedok Reservoir Park', coord: [103.9332, 1.3407] },
	{ name: 'Tampines Eco Green', coord: [103.9502, 1.3601] },
	{ name: 'East Coast Park (Area F)', coord: [103.9301, 1.3033] }
];
