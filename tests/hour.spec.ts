import { BOX, expect, look, open, test } from './page.ts';
import type { Page } from '@playwright/test';

/** A corner in the East Village with plenty close by, and the middle of the reservoir in Central Park, a third of a mile from the nearest door. */
const HERE = { latitude: 40.72917, longitude: -73.98713 }, RESERVOIR = { latitude: 40.7855, longitude: -73.9625 };
const deal = (page: Page) => page.getByRole('button', { name: 'Surprise me', exact: true }).click();
/** Tomorrow at 10:30 am by the clock these pages open on, as a card's address carries it, and what such a card says of its hours. */
const MORNING = (Date.parse('2027-01-12T10:30:00-05:00') / 60_000).toString(36), LISTED = /Open tomorrow at 10:30 am(?:, until [\w: ]+)?, by its listed hours\. Check before you go\./;
/** The walk each way and the minutes there, as the card says them, and whether it says that the place closes first. */
async function line(page: Page) {
	const step = await page.locator('.step').innerText(), [said = '', walk, there] = /(?:About (\d+) minutes each way on foot|No walk to speak of)\. (?:That|It closes first, which) leaves (\d+) minutes there\./.exec(step) ?? [];
	expect(said, step).not.toBe('');
	// The walk is the one the card says of the distance, when it says one.
	const foot = /bout (\d+) minutes on foot/.exec(step)?.[1];
	if (foot) expect(foot).toBe(walk);
	return { walk: +(walk ?? 0), there: +there, shut: said.includes('closes first') };
}

test('with no limit a card is dealt as before, and says nothing about time', async ({ page }) => {
	await open(page);
	await expect(page.getByLabel('I have')).toHaveValue('0');
	await deal(page);
	await expect(page.locator('.step h2')).toBeVisible();
	await expect(page.locator('.step')).not.toContainText(/each way|minutes there/);
	await page.locator('summary').click();
	await expect(page.locator('.steps')).toContainText('open long enough');
	await expect(page.locator('.steps')).not.toContainText('that fit in your');
	await expect(page.locator('.again')).toContainText('Anybody can run this draw again');
	await expect(page.locator('.again')).not.toContainText('Time limit');
	expect(await page.evaluate(() => localStorage.getItem('third-plaza:spare'))).toBeNull();
});
test('with half an hour from where they are every card fits, its numbers add up, and where they are goes nowhere', async ({ page, context }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(HERE);
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByLabel('I have').selectOption('30');
	await deal(page);
	const names: string[] = [];
	for (let i = 0; i < 5; i++) {
		await expect(page.locator('.step h2')).not.toHaveText(names.at(-1) ?? '');
		names.push(await page.locator('.step h2').innerText());
		const { walk, there, shut } = await line(page);
		// There and back and the stay are never more than they have, and the stay is worth going for.
		expect(2 * walk + there).toBeLessThanOrEqual(30);
		expect(there).toBeGreaterThanOrEqual(20);
		if (!shut) expect(2 * walk + there).toBe(30);
		await look(page);
		if (i < 4) await page.getByRole('button', { name: 'Try another place' }).click();
		// After three in a row the three are shown to pick from. The fourth keeps to the time they have.
		if (i === 2) await page.getByRole('button', { name: 'Keep rolling' }).click();
	}
	await page.locator('summary').click();
	await expect(page.locator('.steps')).toContainText(/\d that fit in your 30 minutes, with the walk there and back and 20 minutes or more there\./);
	// The walk was from where they are, which stays out of any code, so the card gives none.
	await expect(page.locator('.again')).toContainText('Nobody else can run this draw again. It also went by where you are');
	expect(await page.evaluate(() => localStorage.getItem('third-plaza:spare'))).toBe('[30]');
	await open(page);
	await expect(page.getByLabel('I have')).toHaveValue('30');
	expect(sent.length).toBeGreaterThan(5);
	expect(sent.filter((s) => /40\.72|73\.98|spare/i.test(s))).toEqual([]);
});
test('from a neighborhood the limit is printed with the seed, so the draw can be run again', async ({ page }) => {
	await open(page);
	await page.getByLabel('Start from').selectOption('NoHo');
	await page.getByLabel('I have').selectOption('60');
	await deal(page);
	const { walk, there, shut } = await line(page);
	expect(2 * walk + there).toBeLessThanOrEqual(60);
	if (!shut) expect(2 * walk + there).toBe(60);
	await page.locator('summary').click();
	await expect(page.locator('.again')).toContainText('Anybody can run this draw again');
	await expect(page.locator('.again')).toContainText(/Started from NoHo\.\s*Time limit 60 minutes\./);
});
test('when nothing fits the time, the page says so and offers more time or the whole city', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(RESERVOIR);
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByLabel('I have').selectOption('30');
	await deal(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing open fits in your 30 minutes, with the walk there and back.');
	await expect(page.getByRole('button', { name: 'Anywhere in New York' })).toBeVisible();
	await look(page);
	await page.getByRole('button', { name: 'I have an hour' }).click();
	const { walk, there } = await line(page);
	expect(2 * walk + there).toBeLessThanOrEqual(60);
	expect(walk).toBeGreaterThan(5);
	expect(await page.evaluate(() => localStorage.getItem('third-plaza:spare'))).toBe('[60]');
	// With the whole city there is no walk to count, and the card says that too.
	await look(page);
	await page.getByRole('button', { name: 'Anywhere in New York' }).click();
	await expect(page.locator('.step')).toContainText('No walk is counted here. It is open for all 60 of your minutes.');
});
test('a later time is dealt by listed hours, says so where "Open now" would be, and is carried by the address alone', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
	await open(page);
	const going = page.getByLabel('Going');
	await expect(going).toHaveValue('0');
	await expect(going.locator('option')).toHaveText(['Now', 'This evening', 'Tomorrow morning', 'Tomorrow afternoon', 'Saturday afternoon']);
	await going.selectOption({ label: 'Tomorrow morning' });
	await deal(page);
	const names: string[] = [];
	for (let i = 0; i < 3; i++) {
		await expect(page.locator('.step h2')).not.toHaveText(names.at(-1) ?? '');
		names.push(await page.locator('.step h2').innerText());
		await expect(page.locator('.step')).toContainText(LISTED);
		await expect(page.locator('.step')).not.toContainText(/Open now|If the door is shut/);
		expect(new URL(page.url()).searchParams.get('at')).toBe(MORNING);
		await look(page);
		if (i < 2) await page.getByRole('button', { name: 'Try another place' }).click();
	}
	// The minute is still to come, and the first card of a visit says how to deal it again.
	await page.evaluate(() => localStorage.removeItem('third-plaza:dealt'));
	await open(page);
	await going.selectOption({ label: 'Tomorrow morning' });
	await deal(page);
	await expect(page.locator('.step')).toContainText(LISTED);
	await page.locator('summary').click();
	await expect(page.locator('.again')).toContainText(/Anybody can run this draw again[\s\S]+Minute 2027-01-12T15:30Z, which is 10:30 am on January 12, 2027 in New York\.\s*Started from all of New York\.\s*Dealt ahead of time, by listed hours alone\./);
	// The choice is kept nowhere on the device, and no request has carried it.
	expect(JSON.stringify(await page.evaluate(() => ({ ...localStorage })))).not.toMatch(new RegExp(`${MORNING}|${parseInt(MORNING, 36)}`));
	expect(sent.length).toBeGreaterThan(5);
	expect(sent.filter((s) => s.includes(MORNING) || /[?&]at=/.test(s))).toEqual([]);
	// A reload reads the time from the address, and the next place is for that time too.
	await page.reload();
	await expect(page.locator('.step')).toContainText(LISTED);
	await look(page);
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page.locator('.step h2')).not.toHaveText(names.at(-1)!);
	await expect(page.locator('.step')).toContainText(LISTED);
	expect(new URL(page.url()).searchParams.get('at')).toBe(MORNING);
	// Taken along, the plan starts with that time.
	await look(page);
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	await expect(page.getByRole('group', { name: 'When?' }).getByRole('status')).toContainText('You picked Tomorrow, 10:30 am.');
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:plans')!)[0].on)).toBe(parseInt(MORNING, 36) * 60_000);
	// The next visit starts at "Now" again, and deals as ever.
	await open(page);
	await expect(page.getByLabel('Going')).toHaveValue('0');
	await deal(page);
	await expect(page.locator('.step h2')).toBeVisible();
	await expect(page.locator('.step')).not.toContainText('by its listed hours');
	expect(new URL(page.url()).searchParams.has('at')).toBe(false);
});
test('when nothing is found for a later time, the page names the time', async ({ page, context }) => {
	await open(page);
	await page.getByLabel('Going').selectOption({ label: 'Saturday afternoon' });
	await page.getByLabel(BOX).fill('no cafes, bars, libraries, museums, bookstores, galleries, record stores or game cafes');
	await page.locator('form.wish button.pill:not(.white)').click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('We know of nothing with listed hours that is open long enough Saturday at 2 pm.');
	// When the minutes they have are what leaves nothing, the time is named with them, and more minutes find a place for that time.
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(RESERVOIR);
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByLabel('I have').selectOption('30');
	await page.getByLabel('Going').selectOption({ label: 'Tomorrow morning' });
	await deal(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing open tomorrow at 10:30 am fits in your 30 minutes, with the walk there and back.');
	await look(page);
	await page.getByRole('button', { name: 'I have an hour' }).click();
	await expect(page.locator('.step')).toContainText(LISTED);
	const { walk, there } = await line(page);
	expect(2 * walk + there).toBeLessThanOrEqual(60);
});
