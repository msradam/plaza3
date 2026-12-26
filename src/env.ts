import { defineEnvVars } from '@sveltejs/kit/env';

// Neither stops the site from starting. Without the secret people can still read stories, and leaving one says so.
export const variables = defineEnvVars({
	STORY_SECRET: {
		description: 'At least 32 random characters. Hashes visitor addresses and opens leave_entry in the database.',
		schema: (value) => (value && value.length >= 32 ? value : '')
	},
	PREVIEW_PASSWORD: {
		description: 'Set only on preview: visitors must type it. Leave it out of production.',
		schema: (value) => value ?? ''
	}
});
