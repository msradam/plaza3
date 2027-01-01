import type { Page } from '@playwright/test';
import { AFTERNOON, expect, look, open, test } from './page.ts';

const RESERVOIR = { latitude: 40.7855, longitude: -73.9625 };
/** The counts in the panel beside the map, a line each. */
const lines = (page: Page) => page.locator('.panel ol li').evaluateAll((all) => all.map((li) => li.textContent!.replace(/\s+/g, ' ').trim()));
/** The counts under "How this was picked" on a card, a line each, without their full stops. */
const counts = async (page: Page) => (await page.locator('.steps').evaluate((p) => p.textContent!)).split('\n').map((l) => l.replace(/\s+/g, ' ').trim().replace(/\.$/, '')).filter(Boolean);

test('a deal can be watched on the map, with the counts the card has, and dealt again with other minutes', async ({ page }) => {
	// With less motion asked for, the deal is shown finished, and every step is still there to go through.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const sent: string[] = [];
	page.on('request', (r) => sent.push(r.url()));
	await open(page);
	await page.getByLabel('Start from').selectOption('NoHo');
	await page.getByLabel('I have').selectOption('60');
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await page.waitForURL(/[?&]go=/);
	const name = await page.locator('.step h2').innerText();
	await page.locator('.step summary').click();
	const said = await counts(page);
	expect(said[0]).toBe('3,419 places in New York');
	expect(said.at(-1)).toBe('One drawn');
	await look(page);
	await page.getByRole('link', { name: 'Watch it on the map' }).click();
	await expect(page).toHaveURL(/[?&]view=draw/);
	await expect(page.getByRole('heading', { name: 'How this was picked' })).toBeFocused();
	// The same lines, from the same deal.
	expect(await lines(page)).toEqual(said);
	await expect(page.locator('.panel .one')).toHaveText(name);
	await expect(page.locator('.panel li[aria-current]')).toHaveText(/One\s*drawn/);
	// One step back is the last count before the draw, and the place is not named yet.
	await look(page);
	await page.getByRole('button', { name: 'Back a step' }).click();
	expect(await lines(page)).toEqual(said.slice(0, (await lines(page)).length));
	await expect(page.locator('.panel .one')).toHaveCount(0);
	await expect(page.locator('.panel [role=status]')).toHaveText(`${(await lines(page)).at(-1)}.`);
	for (const back = page.getByRole('button', { name: 'Back a step' }); !(await back.isDisabled()); ) await back.click();
	expect(await lines(page)).toEqual([said[0]]);
	await page.getByRole('button', { name: 'Next step' }).click();
	expect(await lines(page)).toEqual(said.slice(0, 2));
	// Other minutes deal the same draw again: the same seed and minute, so the first counts are the same and the time line is new.
	await look(page);
	await page.locator('.panel').getByLabel('I have').selectOption('30');
	await expect(page.locator('.panel li').filter({ hasText: 'that fit in your 30 minutes' })).toHaveCount(1);
	const fewer = await lines(page);
	expect(fewer.slice(0, 2)).toEqual(said.slice(0, 2));
	expect(fewer.at(-1)).toBe('One drawn');
	expect(await page.evaluate(() => localStorage.getItem('third-plaza:spare'))).toBe('[30]');
	// The card it goes back to is the card of that deal.
	const now = await page.locator('.panel .one').innerText();
	await look(page);
	await page.getByRole('link', { name: 'Back to the card' }).click();
	await expect(page.locator('.step h2')).toHaveText(now);
	await page.locator('.step summary').click();
	expect(await counts(page)).toEqual(fewer);
	// Nothing about the deal left the page: no address that was asked for carries the start or the minutes.
	expect(sent.filter((u) => /NoHo|spare|seed/i.test(new URL(u).search + new URL(u).pathname.replace(/^\/(src|node_modules|@|\.svelte-kit)\/.*/, '')))).toEqual([]);
});

test('a deal that finds nothing shows where the places went, and claims no draw', async ({ page, context }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(RESERVOIR);
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByLabel('I have').selectOption('30');
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing open fits in your 30 minutes, with the walk there and back.');
	// How many an hour would leave is the deal's own count.
	await expect(page.locator('.empty')).toContainText(/With an hour, (one place fits|[\d,]+ places fit)\./);
	await look(page);
	await page.getByRole('link', { name: 'See where the places went' }).click();
	await expect(page.getByRole('heading', { name: 'Where the places went' })).toBeFocused();
	const said = await lines(page);
	expect(said[0]).toBe('3,419 places in New York');
	expect(said.at(-1)).toMatch(/^0 that fit in your 30 minutes/);
	expect(said.join('\n')).not.toContain('One drawn');
	await expect(page.locator('.panel .one')).toHaveCount(0);
});

test('two people who start in different neighborhoods get one place that fits both', async ({ page, browser }) => {
	await open(page);
	await page.getByRole('link', { name: 'A place for two' }).click();
	await expect(page.getByRole('heading', { name: 'A place you can both reach.' })).toBeFocused();
	await page.getByLabel('I start from').selectOption('NoHo');
	await page.getByLabel('I have').selectOption('60');
	await page.getByRole('button', { name: 'Make the link' }).click();
	await expect(page.locator('div.meet .count')).toHaveText('Your link is ready. It says NoHo and an hour.');
	// The link is what the button would send. Here it is put together from the page's own words, since no clipboard is asked for.
	await page.evaluate(() => { (navigator as unknown as { share: undefined }).share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t: string) => ((window as unknown as { sentLink: string }).sentLink = t, Promise.resolve()) } }); });
	await page.getByRole('button', { name: 'Send the link' }).click();
	const asked = await page.evaluate(() => (window as unknown as { sentLink: string }).sentLink);
	expect(asked).toMatch(/#meet=[0-9a-z]{1,7}\.60\.NoHo$/);

	// The other person opens it on a phone that has never been here, three minutes later.
	const theirs = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(), sent: string[] = [];
	theirs.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
	await theirs.route('https://tiles.openfreemap.org/**', (r) => r.abort());
	await theirs.clock.install({ time: new Date(AFTERNOON.getTime() + 3 * 60_000) });
	await theirs.goto(asked);
	await expect(theirs.locator('div.meet')).toContainText('They start from NoHo and have an hour.');
	// Too far for half an hour, and the page says how much time would do, by dealing again.
	await theirs.getByLabel('I start from').selectOption('Chelsea');
	await theirs.getByLabel('I have').selectOption('30');
	await expect(theirs.locator('div.meet .count')).toHaveText('Nothing fits you both right now.');
	await theirs.getByRole('button', { name: /^I have (an hour|90 minutes)$/ }).click();
	await expect(theirs.locator('div.meet .count')).toHaveText(/^(One place fits|[\d,]+ places fit) you both right now\.$/);
	await theirs.getByRole('button', { name: 'Pick one for us' }).click();
	await expect(theirs.getByRole('heading', { name: 'One roll for the two of you.' })).toBeVisible();
	const link = theirs.url();
	expect(link).toMatch(/#roll=[0-9a-z]+\.[0-9a-z]+\.0\.NoHo~60~Chelsea~(60|90)~[0-9a-z]+$/);
	await theirs.getByRole('button', { name: 'Roll', exact: true }).click();
	await theirs.waitForURL(/[?&]go=/);

	// The first person opens the link that came back, and has the same card.
	await page.goto(link);
	await page.getByRole('button', { name: 'Roll', exact: true }).click();
	await page.waitForURL(/[?&]go=/);
	expect(page.url()).toBe(theirs.url());
	for (const p of [page, theirs]) {
		// The card says so once this phone has dealt the same one from the link.
		await expect(p.locator('.plan')).toHaveText(/^Rolled for two/);
		const says = await p.locator('.plan').innerText(), walks = [...says.matchAll(/(?:about (\d+) minutes each way on foot|no walk to speak of), and (\d+) minutes there/g)];
		expect(says).toMatch(/^Rolled for two at 2:03 pm\. From the middle of NoHo: .+ From the middle of Chelsea: /);
		// Each walk there and back and the time there fit in what that person has.
		expect(walks).toHaveLength(2);
		for (const [, walk = '0', there] of walks) { expect(+there).toBeGreaterThanOrEqual(20); expect(2 * +walk + +there).toBeLessThanOrEqual(90); }
	}
	expect(await page.locator('.step h2').innerText()).toBe(await theirs.locator('.step h2').innerText());
	// Neither start, nor the minutes, nor the seed went to a server from the second phone.
	const [, seed] = /#roll=([0-9a-z]+)\./.exec(link)!;
	expect(sent.filter((s) => s.includes('Chelsea') || s.includes('NoHo') || s.includes(`=${seed}`) || s.includes('meet='))).toEqual([]);
	await theirs.context().close();
});
