import { BOX, expect, open, test, wish } from './page.ts';

const mode = (to: string) => fetch(`http://127.0.0.1:9099/mode/${to}`);
test.afterAll(() => mode('up'));

for (const how of ['refuse', 'hang']) test(`with a database that does ${how === 'hang' ? 'not answer' : 'refuse'}, places still work and nothing is lost`, async ({ page }) => {
	await mode(how);
	await page.goto('/');
	await expect(page.getByText('Notes are temporarily unavailable.')).toBeVisible({ timeout: 15_000 });
	expect(await page.locator('main').innerText()).not.toMatch(/Made-up|What people could leave/);
	expect(await wish(page, 'coffee in Harlem')).toBe('A cafe in Harlem.');
	const place = new URL(page.url()).searchParams.get('go');
	await page.goto(`/?leave=new&place=${place}`);
	const words = 'I tried it and the smallest one was about snails.', box = page.getByLabel(/What happened/);
	await expect(box).toBeVisible({ timeout: 15_000 });
	await page.waitForLoadState('load');
	await box.fill(words);
	await page.locator('form').getByRole('button', { name: 'Leave a note' }).click();
	await expect(page.locator('form > .wrong:not([hidden])')).toBeVisible({ timeout: 15_000 });
	await expect(box).toHaveValue(words);
	expect(await page.locator('main').innerText()).not.toContain('Thank you');
	await page.reload();
	await expect(box).toHaveValue(words);
});
test('without the mood files a place is still dealt, and no mood is claimed', async ({ page }) => {
	await mode('up');
	await page.route('**/places/*-moods.json', (r) => r.abort());
	await open(page);
	expect(await wish(page, 'laughing with friends')).toBe('The moods did not load, so this is a guess in the dark.');
});
/** The script that holds the word model, told by the name of one of its parts, however the build writes it down. */
const LIST = /"spread"|spread:\[|\bas spread\b/;
test('without the word list a place is still dealt', async ({ page }) => {
	await page.route(/immutable.*\.js/, async (r) => { const got = await r.fetch(); return LIST.test(await got.text()) ? r.abort() : r.fulfill({ response: got }); });
	await open(page);
	expect(await wish(page, 'coffee in Harlem')).toBe('A cafe in Harlem.');
});
test('a word list that never comes does not hold the button', async ({ page }) => {
	await page.route(/immutable.*\.js/, async (r) => { const got = await r.fetch(), text = await got.text(); if (!LIST.test(text)) await r.fulfill({ response: got, body: text }); });
	await open(page);
	await page.getByLabel(BOX).fill('I want to laugh');
	await page.locator('form.wish button.pill:not(.white)').click();
	await expect(page.getByText('The moods did not load, so this is a guess in the dark.')).toBeVisible({ timeout: 14_000 });
	// A script still being held when the page closes is not a failure.
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});
test('trying the map again with no connection keeps the page', async ({ page, context }) => {
	await open(page);
	await context.setOffline(true);
	await page.getByRole('link', { name: 'Map' }).first().click();
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByText('There is no connection right now.')).toBeVisible();
	await expect(page.getByLabel('Find a place or neighborhood')).toBeVisible();
	await context.setOffline(false);
});
test('without the map company the map says so and search still works', async ({ page }) => {
	await page.goto('/?view=map');
	const box = page.getByLabel('Find a place or neighborhood');
	await expect(box).toBeVisible();
	await page.waitForTimeout(1000);
	await box.pressSequentially('strand book');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await page.waitForURL(/place=/);
	await page.goto('/');
	await expect(page.getByLabel(BOX)).toBeVisible();
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/go=[nwr]/);
});

// The note form is fetched when first needed, to keep the first page light.
test('the note form says so when it cannot load', async ({ page, context }) => {
	await open(page);
	await context.setOffline(true);
	await page.getByRole('link', { name: 'Leave a note' }).first().click();
	await expect(page.getByRole('heading', { name: 'There is no connection right now.' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Back to plaza³' })).toBeVisible();
	await context.setOffline(false);
});
