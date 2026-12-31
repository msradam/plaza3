import { BOX, expect, look, open, test } from './page.ts';

/** Every change of the cover and the ghost in the box, with the time it came. */
const watch = (page: import('@playwright/test').Page) => page.addInitScript(() => {
	const log: [number, string, string][] = []; let was = '';
	Object.assign(window, { log });
	const see = () => { const f = document.querySelector<HTMLElement>('form.wish'), now = f ? `${getComputedStyle(f).backgroundColor}|${f.querySelector('.ghost')?.textContent ?? ''}` : ''; if (f && now !== was) { was = now; log.push([performance.now(), f.style.background, f.querySelector('.ghost')?.textContent ?? '']); } requestAnimationFrame(see); };
	requestAnimationFrame(see);
});
const log = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { log: [number, string, string][] }).log);
const ghost = 'form.wish .ghost';

test('the empty box shows two wishes once, within eight seconds, and leaves everything as it was', async ({ page }) => {
	await watch(page);
	await open(page);
	const box = page.getByLabel(BOX), where = () => page.evaluate(() => ['form.wish textarea', 'form.wish .go', 'nav[aria-label=Moods]', '#starters, #fits'].map((q) => { const r = document.querySelector(q)!.getBoundingClientRect(); return [r.top, r.height]; }).concat([[scrollY, document.documentElement.scrollHeight]]));
	const before = await where(), said = await page.locator('form.wish [role=status]').allInnerTexts();
	await expect(page.locator(ghost)).toHaveText('Somewhere quiet, but not lonely');
	await expect(page.locator(ghost)).toHaveAttribute('aria-hidden', 'true');
	expect(await where()).toEqual(before);
	await expect(box).toHaveValue('');
	expect(await page.locator('form.wish [role=status]').allInnerTexts()).toEqual(said);
	await expect(page.locator(ghost)).toHaveText('Meet someone');
	expect(await where()).toEqual(before);
	await expect(page.locator(ghost)).toHaveCount(0);
	await expect(box).toHaveValue('');
	expect(await where()).toEqual(before);
	const seen = await log(page), first = seen.findIndex(([, , t]) => t), last = seen.findLastIndex(([, , t]) => t) + 1;
	expect(seen[last][1]).toBe(seen[0][1]);
	expect(seen[last][0] - seen[first][0]).toBeLessThan(8000);
	expect(new Set(seen.map(([, c]) => c)).size).toBe(3);
	// Once in each tab.
	await page.reload();
	await expect(page.locator('#starters, #fits')).toBeVisible();
	await page.waitForTimeout(2500);
	expect((await log(page)).filter(([, , t]) => t)).toEqual([]);
});
for (const [how, act] of [['a tap', (p) => p.locator('h1').first().click()], ['a key', (p) => p.keyboard.press('Shift')], ['focus', (p) => p.getByLabel(BOX).evaluate((b) => b.focus())], ['a scroll', (p) => p.evaluate(() => scrollBy(0, 40))]] as [string, (p: import('@playwright/test').Page) => Promise<unknown>][]) test(`${how} ends the show at once`, async ({ page }) => {
	await open(page);
	await expect(page.locator(ghost)).toHaveText(/^Somewhere/);
	await act(page);
	await expect(page.locator(ghost)).toHaveCount(0, { timeout: 300 });
	await page.waitForTimeout(1500);
	await expect(page.locator(ghost)).toHaveCount(0);
	await expect(page.getByLabel(BOX)).toHaveValue('');
});
test('nothing plays for somebody who asked for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await watch(page);
	await open(page);
	await page.waitForTimeout(3000);
	expect((await log(page)).filter(([, , t]) => t)).toEqual([]);
});
test('a card dealt here says how it was picked, and a card from a link does not', async ({ page }) => {
	await open(page);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	await look(page);
	const how = page.locator('details', { hasText: 'How this was picked' });
	await expect(how.locator('p').first()).toBeHidden();
	await how.locator('summary').click();
	await expect(how.locator('p')).toHaveText(/^3,\d{3} places in New York\.\s[\d,]+ open long enough\.\s.+\.\sOne drawn\.$/s);
	// Anybody can run this draw, so the card deals it again where it stands and says what came out.
	const sent: string[] = [];
	page.on('request', (r) => sent.push(r.url()));
	await expect(how.getByRole('status')).toBeEmpty();
	await look(page);
	await how.getByRole('button', { name: 'Deal it again here' }).click();
	await expect(how.getByRole('status')).toHaveText(`Dealt again in this browser just now: ${await page.locator('.step h2').innerText()}, with the same counts.`);
	expect(sent).toEqual([]);
	await page.goto(page.url());
	await expect(page.locator('.take')).toBeVisible();
	// The same tab still knows. A new one, which was only sent the link, does not.
	const link = page.url(), other = await page.context().newPage();
	await other.goto(link);
	await expect(other.locator('.take')).toBeVisible();
	await expect(other.getByText('How this was picked')).toHaveCount(0);
	await page.goto('/?moment=playful_mood');
	await expect(page.locator('#fits')).toBeVisible();
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	await look(page);
	await how.locator('summary').click();
	await expect(how).toContainText(/that may be good for a laugh\..+One drawn\./s);
	// A mood had a part in this one, so nobody else could run it, and it offers no deal to check.
	await expect(how.locator('.again')).toHaveText(/^Nobody else can run this draw again\./);
	await expect(how.getByRole('button', { name: 'Deal it again here' })).toHaveCount(0);
	await expect(how).toContainText('A small model we trained read reviews up to 2021, once.');
	await expect(how.getByRole('link')).toHaveAttribute('href', '/about#guess');
});
