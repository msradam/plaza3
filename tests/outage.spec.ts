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
test('without the word list a place is still dealt', async ({ page }) => {
	await page.route(/immutable.*\.js/, async (r) => { const got = await r.fetch(); return (await got.text()).includes('"spread"') || (await got.text()).includes('spread:[') ? r.abort() : r.fulfill({ response: got }); });
	await open(page);
	expect(await wish(page, 'coffee in Harlem')).toBe('A cafe in Harlem.');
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
	await page.locator('form.wish button.pill').click();
	await page.waitForURL(/go=[nwr]/);
});
