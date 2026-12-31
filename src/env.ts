import { defineEnvVars } from '@sveltejs/kit/env';

// Neither stops the site from starting. Without the secret people can still read stories, and leaving one says so.
export const variables = defineEnvVars({
	STORY_SECRET: {
		description: 'At least 32 random characters. Hashes visitor addresses and opens leave_entry in the database.',
		schema: (value) => (value && value.length >= 32 ? value : '')
	},
	BEDROCK_REGION: {
		description: 'Comes from the Bedrock integration. Without it no model is asked, and no new note is made public.',
		schema: (value) => value ?? ''
	},
	BEDROCK_MODEL_ID: {
		description: 'Comes from the Bedrock integration too: the one model the server may call.',
		schema: (value) => value ?? ''
	},
	TRY_CHECK: {
		description: 'Set to `on` to show the box on About that lets anybody try the note check. Each try is one paid call to the model, so it is off unless set.',
		schema: (value) => value ?? ''
	},
	PREVIEW_PASSWORD: {
		description: 'Set only on preview: visitors must type it. Leave it out of production.',
		schema: (value) => value ?? ''
	}
});
