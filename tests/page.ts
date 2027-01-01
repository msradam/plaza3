import { expect, test as base, type Page } from '@playwright/test';

/** A Monday afternoon in New York, with no holiday near it. */
export const AFTERNOON = new Date('2027-01-11T14:00:00-05:00');
export const BOX = 'What are you in the mood for?';
/** A page that opens on that afternoon, with the clock running from there. It never reaches the map company, and fails the test when a script throws. */
export const test = base.extend<{ page: Page }>({
	page: async ({ page }, use) => {
		const thrown: string[] = [];
		page.on('pageerror', (e) => thrown.push(e.message));
		await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
		// Amplify's own server answers pages and leaves the files to its CDN. The preview has the same files from the same build, so it stands in for the CDN.
		if (process.env.BUNDLED) await page.context().route(new RegExp(`^${process.env.BUNDLED}/(?:_app/|places/|art/|service-worker\\.js|site\\.webmanifest|[\\w-]+\\.(?:png|svg|ico)$)`), (r) => r.continue({ url: r.request().url().replace(process.env.BUNDLED!, 'http://localhost:4317') }));
		await page.clock.install({ time: AFTERNOON });
		await use(page);
		expect(thrown).toEqual([]);
	}
});
export { expect };
/** As long as anybody needs to see a new page. A press sooner than this, on the same spot, counts as the second half of a double tap. */
export const look = (page: Page) => page.waitForTimeout(450);
/** Types a wish, presses the button and returns what the card says about why, once a new place is on it. */
export async function wish(page: Page, words: string): Promise<string> {
	const box = page.getByLabel(BOX);
	await box.fill(words);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	await look(page);
	return page.locator('.plan').innerText();
}
/** Opens a page and waits until its scripts have taken over and the places are there. */
export async function open(page: Page, path = '/') {
	// The places are asked for by the page's own script, so once they come it is listening.
	const places = page.waitForResponse(/\/places\/\w+\.json$/);
	await page.goto(path);
	await places;
	await expect(page.locator('form.wish')).toBeVisible();
	await expect(page.locator('#starters, #fits')).toBeVisible();
}
export const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
export const kind = async (page: Page) => (await page.locator('.step p').first().innerText()).split(',')[0];
