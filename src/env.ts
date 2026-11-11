import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Environment variables, set in `.env` locally and in Vercel's project settings when deployed.
 * Private (non-public) values are only importable on the server via `$app/env/private`.
 */
export const variables = defineEnvVars({
	ORS_API_KEY: {
		description: 'OpenRouteService API key. Leave unset to use the mock router.',
		// returning undefined makes it optional
		schema: (value) => value || undefined
	},
	ONEMAP_KEY: {
		description:
			'OneMap API token (JWT) for real Singapore cycling routes. Leave unset to use the mock router.',
		schema: (value) => value || undefined
	},
	LTA_KEY: {
		description:
			'LTA DataMall AccountKey for the Bicycle Parking dataset. Leave unset to use mock parking spots.',
		schema: (value) => value || undefined
	}
});
