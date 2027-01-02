import { BOX, expect, fits, look, open, test } from './page.ts';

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
	await expect(how.locator('p')).toHaveText(/^3,\d{3} places in New York\.\s[\d,]+ open for 45 minutes or more[^.]*\.\s.+\.\sOne drawn\.$/s);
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
	await expect(how.getByRole('link', { name: 'How we guess' })).toHaveAttribute('href', '/about#guess');
});
test('three cards in a row are plenty: the fourth press shows the three, a row opens its card, and Keep rolling deals on', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await page.waitForURL(/[?&]go=/);
	const name = page.locator('.step h2'), text = page.locator('main h1'), why = page.locator('.plan'), another = page.getByRole('button', { name: 'Try another place' });
	const plenty = page.getByRole('heading', { name: 'Three is plenty. Pick one.' }), rows = page.locator('div.plenty li a'), names: string[] = [], tries: string[] = [], whys: string[] = [], kinds: string[] = [];
	/** Reads the card on the screen once it is a new one, and asks for another. */
	const next = async () => {
		await expect(name).not.toHaveText(names.at(-1) ?? '');
		names.push(await name.innerText()); tries.push(await text.innerText()); whys.push(await why.innerText()); kinds.push(await page.locator('.step p').first().innerText());
		await look(page);
		await another.click();
	};
	for (let i = 0; i < 3; i++) await next();
	// The fourth press deals nothing. It shows the three, each with what to try, the place, its kind and its neighborhood.
	await expect(plenty).toBeFocused();
	await expect(page).toHaveURL(/\?view=plenty$/);
	await expect(page).toHaveTitle('Three is plenty, plaza³');
	await expect(rows.locator('b')).toHaveText(tries);
	await expect(rows.locator('.where')).toHaveText(names.map((n) => `${n}.`));
	await expect(rows.locator('.where + span')).toHaveText(kinds);
	// Each says when it is open, as the rows of the front page do.
	await expect(rows.locator('.where + span + span')).toHaveText(Array(3).fill(/open/i));
	await expect(page.getByRole('main').getByRole('button')).toHaveText(['Keep rolling']);
	// The heading, the three and the button are all there is: no count of presses is shown, and none is kept.
	await expect(page.locator('div.plenty > *')).toHaveCount(3);
	expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]))).not.toMatch(/plenty|"hand"/);
	expect(await fits(page)).toBe(true);

	// A row opens its card as it was dealt, with its why and how it was picked.
	await look(page);
	await rows.nth(1).click();
	await expect(name).toHaveText(names[1]);
	await expect(text).toHaveText(tries[1]);
	await expect(why).toHaveText(whys[1]);
	await page.locator('.step summary').click();
	await expect(page.locator('.again')).toHaveText(/^Nobody else can run this draw again\. It also went by the places this device was dealt before\./);
	// Asked again from there, it is still the three and never a fourth by itself.
	await look(page);
	await another.click();
	await expect(plenty).toBeFocused();
	await expect(rows.locator('b')).toHaveText(tries);
	// The first of them is the one anybody can run, and it still deals again where it stands.
	await look(page);
	await rows.first().click();
	await expect(name).toHaveText(names[0]);
	await page.locator('.step summary').click();
	await look(page);
	await page.getByRole('button', { name: 'Deal it again here' }).click();
	await expect(page.locator('details [role=status]')).toHaveText(`Dealt again in this browser just now: ${names[0]}, with the same counts.`);
	await look(page);
	await another.click();
	await expect(plenty).toBeFocused();

	// "Keep rolling" always deals, and three in a row start again from that card: two more come without the list.
	await look(page);
	await page.getByRole('button', { name: 'Keep rolling' }).click();
	for (let i = 0; i < 2; i++) await next();
	await expect(name).not.toHaveText(names.at(-1)!);
	expect(new Set(names).size).toBe(5);
	// Taking a plan starts them again too, and the plan still says that it binds nobody.
	await look(page);
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await expect(page.locator('.saved')).toHaveText('Saved on this device.');
	await look(page);
	await page.getByRole('link', { name: 'Back', exact: true }).click();
	await page.waitForURL((u) => !u.searchParams.has('card'));
	const sixth = page.url();
	await look(page);
	await another.click();
	await page.waitForURL((u) => u.href !== sixth && u.searchParams.has('go'));
	// The list took the place of a card each time, so the front page is still one step back.
	await page.goBack();
	await page.waitForURL((u) => u.search === '');
	// Opened with nothing dealt, its address is the front page.
	await page.goto('/?view=plenty');
	await expect(page.getByLabel(BOX)).toBeVisible();
	await expect(plenty).toHaveCount(0);
});
test.describe('with no way to fetch the list of three', () => {
	// The worker that keeps files for a lost connection would hand the list over, so it sits this one out.
	test.use({ serviceWorkers: 'block' });
	test('a fourth card is dealt as ever', async ({ page }) => {
		await open(page);
		await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
		await page.waitForURL(/[?&]go=/);
		const name = page.locator('.step h2'), another = page.getByRole('button', { name: 'Try another place' }), names: string[] = [];
		for (let i = 0; i < 4; i++) {
			await expect(name).not.toHaveText(names.at(-1) ?? '');
			names.push(await name.innerText());
			await look(page);
			// Everything a deal needs is here by now. Only the list is still to come, and it cannot.
			if (i === 2) await page.route(/\.js$/, (r) => r.abort());
			if (i < 3) await another.click();
		}
		expect(new Set(names).size).toBe(4);
		await expect(page.getByRole('heading', { name: 'Three is plenty. Pick one.' })).toHaveCount(0);
	});
});
