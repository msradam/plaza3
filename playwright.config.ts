import { defineConfig, devices } from '@playwright/test';

const env = { AMPLIFY_BACKEND_URL: 'http://127.0.0.1:9099', AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'x', STORY_SECRET: 'only for tests, and long enough to be taken', PREVIEW_PASSWORD: '' };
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
		{ name: 'chromium', testMatch: ['app.spec.ts', 'axe.spec.ts', 'offline.spec.ts', 'same.spec.ts', 'show.spec.ts', 'when.spec.ts'], use: { ...devices['Desktop Chrome'], ...gl } },
		{ name: 'chromium phone', testMatch: ['app.spec.ts', 'axe.spec.ts', 'show.spec.ts', 'when.spec.ts'], use: { ...devices['Desktop Chrome'], ...gl, ...phone } },
		{ name: 'webkit phone', testMatch: ['app.spec.ts', 'offline.spec.ts', 'show.spec.ts', 'when.spec.ts'], use: { ...devices['Desktop Safari'], ...phone } },
		{ name: 'firefox', testMatch: 'app.spec.ts', use: devices['Desktop Firefox'] },
		// These change how the stand-in behaves for everybody, so they wait until nobody else is using it.
		{ name: 'outage', testMatch: 'outage.spec.ts', dependencies: ['chromium', 'chromium phone', 'webkit phone', 'firefox'], use: { ...devices['Desktop Chrome'], ...gl, ...phone } }
	],
	webServer: [
		{ command: 'node tests/backend.ts', url: 'http://127.0.0.1:9099/mode/up' },
		{ command: 'pnpm build && pnpm preview --port 4317 --strictPort', url: 'http://localhost:4317/robots.txt', timeout: 120_000, env }
	]
});
