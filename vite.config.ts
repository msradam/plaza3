import adapter from '@aws-amplifygen3/adapter-sveltekit';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const backend = process.env.AMPLIFY_BACKEND_URL ?? '';

export default defineConfig({
	// Both values are safe in the browser; row level security guards the data.
	define: {
		'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(backend),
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

			adapter: adapter(),
			// Scripts run only from this site. A note is plain text everywhere it is shown, and this is the second lock on that door.
			// The map draws with a worker and pictures made in the page, and asks OpenFreeMap for streets. Notes are read from the backend.
			csp: {
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:'],
					'connect-src': ['self', 'https://tiles.openfreemap.org', ...(URL.canParse(backend) ? [new URL(backend).origin as `${string}.${string}`] : [])],
					'worker-src': ['self', 'blob:'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			}
		})
	]
});
