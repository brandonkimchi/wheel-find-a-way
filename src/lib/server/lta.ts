import { distance } from '#lib/geo.ts';
import type { BikeParking, LngLat } from '#lib/types.ts';

/**
 * LTA DataMall — Bicycle Parking (official, updated monthly).
 * GET https://datamall2.mytransport.sg/ltaodataservice/BicycleParkingv2?Lat=&Long=&Dist=
 * Header: AccountKey. Free key: https://datamall.lta.gov.sg/content/datamall/en/request-for-api.html
 * Dist is a radius in km (their default is 0.5).
 */
interface LtaRow {
	Description: string;
	Latitude: number;
	Longitude: number;
	RackType: string;
	RackCount: number;
	ShelterIndicator: 'Y' | 'N';
}

export async function ltaBicycleParking(
	center: LngLat,
	radiusM: number,
	accountKey: string,
	fetch: typeof globalThis.fetch
): Promise<BikeParking[]> {
	const url = new URL('https://datamall2.mytransport.sg/ltaodataservice/BicycleParkingv2');
	url.searchParams.set('Lat', String(center[1]));
	url.searchParams.set('Long', String(center[0]));
	url.searchParams.set('Dist', (radiusM / 1000).toFixed(2));

	const res = await fetch(url, { headers: { AccountKey: accountKey, accept: 'application/json' } });
	if (!res.ok) throw new Error(`LTA ${res.status}: ${await res.text()}`);

	const data = (await res.json()) as { value: LtaRow[] };
	return (data.value ?? []).map((r, i) => {
		const coord: LngLat = [r.Longitude, r.Latitude];
		return {
			id: `lta-${i}-${r.Latitude}-${r.Longitude}`,
			name: titleCase(r.Description),
			coord,
			capacity: r.RackCount,
			rackType: titleCase(r.RackType.replace(/_/g, ' ')),
			sheltered: r.ShelterIndicator === 'Y',
			distance: distance(center, coord),
			source: 'lta'
		};
	});
}

/** LTA SHOUTS ("UPPER CHANGI MRT B", "MRT_RACKS"); make it readable. */
function titleCase(s: string): string {
	return s
		.toLowerCase()
		.replace(/\b[a-z]/g, (c) => c.toUpperCase())
		.replace(/\bMrt\b/g, 'MRT')
		.replace(/\bLrt\b/g, 'LRT')
		.replace(/\bHdb\b/g, 'HDB');
}
