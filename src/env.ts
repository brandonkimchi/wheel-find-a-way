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
	}
});
