import adapter from '@aws-amplifygen3/adapter-sveltekit';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// Both values are safe in the browser; row level security guards the data.
	define: {
		'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
		'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
			process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''
		)
	},
	// Amplify's adapter cannot load Node's own modules from the older format these packages ship first, so Vite takes the newer one.
	ssr: { noExternal: [/^@aws-sdk\//, /^@smithy\//, /^@aws-crypto\//] },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			adapter: adapter()
		})
	]
});
