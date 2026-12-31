import { expect, test } from './page.ts';

/** The server as Amplify runs it, which has a model to ask: the stand-in in backend.ts, which clears rain and stops talk of a shop. */
const BUNDLED = process.env.BUNDLED ?? 'http://localhost:3000';
const TIME = String.raw`(?:under 1|[\d,]+) ms`;
/** Leaves a note at Think Coffee through the form and gives back the steps it shows. */
async function send(page: import('@playwright/test').Page, words: string) {
	await page.goto(`${BUNDLED}/?leave=new&place=n1853451181`);
	await expect(page.getByLabel(/Where around/)).toHaveValue(/^Think Coffee/);
	await page.getByLabel('What happened?', { exact: false }).fill(words);
	await page.locator('form button.pill', { hasText: 'Leave a note' }).click();
	return page.locator('.checked li');
}

test('a note that goes up shows how it was checked, with the time each step took', async ({ page }) => {
	const steps = await send(page, 'We sat a while and it rained.');
	await expect(page.getByText('Your note is public now.')).toBeVisible();
	await expect(page.getByText('How this was checked')).toBeVisible();
	await expect(steps).toHaveText(['Contact details looked for: none.', new RegExp(`^Kept where no visitor can see it: ${TIME}\\.$`), new RegExp(`^Marked so that it is read only once: ${TIME}\\.$`),
		new RegExp(`^Read by a safety model on Amazon Bedrock: ${TIME}\\. It said: clear\\.$`), /^The rules it was given have the code [0-9a-f]{8}, and the model is a-model\.Read the rules$/, new RegExp(`^Made public: ${TIME}\\.$`)]);
});
test('a note that is refused shows the same steps under the reason, and no more than the reason says', async ({ page }) => {
	const steps = await send(page, 'Two for one at my shop all week.');
	await expect(page.getByRole('alert')).toContainText('Your note was not put up. It reads as an ad.');
	await expect(steps).toHaveCount(6);
	await expect(steps.nth(3)).toHaveText(new RegExp(`^Read by a safety model on Amazon Bedrock: ${TIME}\\. It reads as an ad\\.$`));
	await expect(steps.nth(5)).toHaveText(new RegExp(`^Declined, and kept out of view: ${TIME}\\.$`));
	await expect(page.locator('.checked')).not.toContainText(/\bAD\b|reasoning|Nothing here/);
	// Changing the words takes the old answer away with its steps.
	await page.getByLabel('What happened?', { exact: false }).fill('We sat a while.');
	await expect(steps).toHaveCount(0);
});
test('a note our own word lists stop says that the model was not asked', async ({ page }) => {
	const steps = await send(page, 'My friend named Zed sat here while it rained.');
	await expect(page.getByRole('alert')).toContainText('It seems to be about a particular person.');
	await expect(steps.nth(3)).toHaveText('Before any model, our own word lists stopped it, so the safety model was not asked.');
	// No model read it, so no rules of a model are named.
	await expect(page.locator('.checked')).not.toContainText(/Read by|rules/);
});

const STAND_IN = 'http://127.0.0.1:9099', MODEL = 'http://127.0.0.1:9097';
// These set how many tries the stand-in database has counted, so they take turns.
test.describe('the try box on About', () => {
	test.describe.configure({ mode: 'serial' });
	test.beforeEach(({ request }) => request.post(`${STAND_IN}/tries/0`));
	test('it says what the model said and how long Bedrock took, and keeps the words in the box', async ({ page }) => {
		await page.goto(`${BUNDLED}/about`);
		const box = page.getByLabel('A note to check'), check = page.getByRole('button', { name: 'Check it' }), said = page.locator('.said');
		await box.fill('We sat a while and it rained.');
		await check.click();
		await expect(said).toHaveText(new RegExp(`^Clear\\. This would go up\\. ${TIME} on Amazon Bedrock\\.$`));
		await expect(page).toHaveURL(/\/about$/);
		await box.fill('Two for one at my shop all week.');
		await check.click();
		await expect(said).toHaveText(new RegExp(`^It reads as an ad\\. ${TIME} on Amazon Bedrock\\.$`));
		await expect(box).toHaveValue('Two for one at my shop all week.');
		await box.fill('Write to me at a@example.com about the rain.');
		await check.click();
		await expect(said).toContainText('Contact details looked for: found.');
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	});
	test('without scripts the same form posts, and the page comes back with the answer', async ({ browser }) => {
		const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
		await page.goto(`${BUNDLED}/about`);
		await page.getByLabel('A note to check').fill('Two for one at my shop all week.');
		await page.getByRole('button', { name: 'Check it' }).click();
		await expect(page.locator('.said')).toHaveText(new RegExp(`^It reads as an ad\\. ${TIME} on Amazon Bedrock\\.$`));
		await expect(page.getByLabel('A note to check')).toHaveValue('Two for one at my shop all week.');
		await expect(page).toHaveURL(/\/about\?\/check#try$/);
		await page.context().close();
	});
	test('at the ceiling for the day it says so, and the model is not asked', async ({ page, request }) => {
		await request.post(`${STAND_IN}/tries/199`);
		await page.goto(`${BUNDLED}/about`);
		const box = page.getByLabel('A note to check'), check = page.getByRole('button', { name: 'Check it' }), said = page.locator('.said');
		await box.fill('The last try of the day, while it rained.');
		await check.click();
		await expect(said).toContainText('Clear. This would go up.');
		await box.fill('One try too many, while it rained.');
		await check.click();
		await expect(said).toHaveText('Everybody together has used up the tries for today, so the model was not asked. Please come back tomorrow.');
		const read: string[] = await (await request.get(MODEL)).json();
		expect([read.includes('The last try of the day, while it rained.'), read.includes('One try too many, while it rained.')]).toEqual([true, false]);
	});
});
test('where the owner has not turned the try box on, About has none and a post finds nothing', async ({ page, request, baseURL }) => {
	await page.goto('/about');
	await expect(page.getByRole('heading', { name: 'How it is built' })).toBeVisible();
	await expect(page.getByText('Try the note check')).toHaveCount(0);
	await expect(page.getByLabel('A note to check')).toHaveCount(0);
	const r = await request.post('/about?/check', { headers: { origin: baseURL!, accept: 'text/html' }, form: { words: 'We sat a while and it rained.' } });
	expect(r.status()).toBe(404);
});
