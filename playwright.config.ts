import { defineConfig, devices } from '@playwright/test';

const env = { AMPLIFY_BACKEND_URL: 'http://127.0.0.1:9099', AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'x', STORY_SECRET: 'only for tests, and long enough to be taken', PREVIEW_PASSWORD: '' };
/** The server as Amplify runs it. The preview below runs other code, and once passed while a deployed page did not. The model it asks is the stand-in. */
// Amplify's adapter takes port 3000 unless it is told another. BUNDLED_PORT is for a machine where something else has that port.
const port = process.env.BUNDLED_PORT ?? '3000';
process.env.BUNDLED ??= `http://localhost:${port}`;
const bundled = { ...env, AWS_LAMBDA_HTTP_ENDPOINT: `localhost:${port}`, TRY_CHECK: 'on', BEDROCK_REGION: 'us-east-2', BEDROCK_MODEL_ID: 'a-model', AWS_ENDPOINT_URL_BEDROCK_MANTLE: 'http://127.0.0.1:9097', AWS_ACCESS_KEY_ID: 'x', AWS_SECRET_ACCESS_KEY: 'x' };
const gl = { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } };
const phone = { viewport: { width: 390, height: 844 } };
/** Browser tests against a production build, with a stand-in for the database. Nothing here reaches the real one. */
export default defineConfig({
	testDir: 'tests',
	forbidOnly: !!process.env.CI,
	workers: process.env.CI ? 2 : 4,
	// A page load in WebKit has hung once on GitHub's machines, and never here. A second try is still reported as flaky.
	retries: process.env.CI ? 1 : 0,
	reporter: 'list',
	timeout: 40_000,
	use: { baseURL: 'http://localhost:4317', trace: 'retain-on-failure' },
	projects: [
		{ name: 'chromium', testMatch: ['app.spec.ts', 'axe.spec.ts', 'door.spec.ts', 'draw.spec.ts', 'hour.spec.ts', 'map3d.spec.ts', 'hear.spec.ts', 'hop.spec.ts', 'near.spec.ts', 'offline.spec.ts', 'roll.spec.ts', 'same.spec.ts', 'show.spec.ts', 'tags.spec.ts', 'when.spec.ts', 'words.spec.ts'], use: { ...devices['Desktop Chrome'], ...gl } },
		{ name: 'chromium phone', testMatch: ['app.spec.ts', 'axe.spec.ts', 'door.spec.ts', 'draw.spec.ts', 'hour.spec.ts', 'map3d.spec.ts', 'hear.spec.ts', 'hop.spec.ts', 'near.spec.ts', 'roll.spec.ts', 'show.spec.ts', 'tags.spec.ts', 'when.spec.ts', 'words.spec.ts'], use: { ...devices['Desktop Chrome'], ...gl, ...phone } },
		{ name: 'webkit phone', testMatch: ['app.spec.ts', 'offline.spec.ts', 'show.spec.ts', 'when.spec.ts'], use: { ...devices['Desktop Safari'], ...phone } },
		{ name: 'bundle', testMatch: 'bundle.spec.ts' },
		{ name: 'receipt', testMatch: ['proof.spec.ts', 'receipt.spec.ts'], use: { ...devices['Desktop Chrome'], ...gl } },
		{ name: 'firefox', testMatch: 'app.spec.ts', use: devices['Desktop Firefox'] },
		// These change how the stand-in behaves for everybody, so they wait until nobody else is using it.
		{ name: 'outage', testMatch: 'outage.spec.ts', dependencies: ['chromium', 'chromium phone', 'webkit phone', 'firefox', 'bundle', 'receipt'], use: { ...devices['Desktop Chrome'], ...gl, ...phone } }
	],
	webServer: [
		{ command: 'node tests/backend.ts', url: 'http://127.0.0.1:9099/mode/up' },
		{ command: 'pnpm build && pnpm preview --port 4317 --strictPort', url: 'http://localhost:4317/robots.txt', timeout: 120_000, env },
		// It waits for the build above.
		{ command: 'until curl -sf http://localhost:4317/robots.txt > /dev/null; do sleep 1; done; node .amplify/compute/default/index.js', url: `http://localhost:${port}/about`, timeout: 150_000, env: bundled }
	]
});
