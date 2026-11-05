import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Environment variables, set in `.env` locally and in Vercel's project settings when deployed.
 * Private (non-public) values are only importable on the server via `$app/env/private`.
 * Every key is optional: with none set, the app runs on mock routes and OpenStreetMap parking.
 */
const optional = (value: string | undefined) => value?.trim() || undefined;

export const variables = defineEnvVars({
	ONEMAP_TOKEN: {
		description:
			'OneMap access token pasted from your OneMap account page (expires every 3 days). ' +
			'Prefer ONEMAP_EMAIL + ONEMAP_PASSWORD so the server can renew it itself.',
		schema: optional
	},
	ONEMAP_EMAIL: {
		description:
			'OneMap account email. With ONEMAP_PASSWORD, enables real Singapore cycling routes.',
		schema: optional
	},
	ONEMAP_PASSWORD: {
		description: 'OneMap account password (goes with ONEMAP_EMAIL).',
		schema: optional
	},
	ORS_API_KEY: {
		description: 'OpenRouteService API key. Used for routes when OneMap is not configured.',
		schema: optional
	},
	LTA_ACCOUNT_KEY: {
		description: 'LTA DataMall AccountKey. Enables official bicycle-parking data.',
		schema: optional
	}
});
