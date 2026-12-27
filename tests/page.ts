import { expect, test as base, type Page } from '@playwright/test';

/** A Monday afternoon in New York, with no holiday near it. */
export const AFTERNOON = new Date('2027-01-11T14:00:00-05:00');
export const BOX = 'What are you in the mood for?';
/** A page at a fixed time that never reaches the map company, and fails the test when a script throws. */
export const test = base.extend<{ page: Page }>({
	page: async ({ page }, use) => {
		const thrown: string[] = [];
		page.on('pageerror', (e) => thrown.push(e.message));
		await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
		await page.clock.setFixedTime(AFTERNOON);
		await use(page);
		expect(thrown).toEqual([]);
	}
});
export { expect };
/** Types a wish, presses the button and returns what the card says about why, once a new place is on it. */
export async function wish(page: Page, words: string): Promise<string> {
	const box = page.getByLabel(BOX);
	await box.fill(words);
	await page.locator('form.wish button.pill').click();
	await page.waitForURL(/[?&]go=/);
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
