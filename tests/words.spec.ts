import list from '../src/lib/words.json' with { type: 'json' };
import { BOX, expect, fits, open, test } from './page.ts';

test('the line under the mood box shows how the words were read, and none of them leave', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await open(page);
	const box = page.getByLabel(BOX), how = page.locator('form.wish details'), line = how.locator('summary');
	await expect(how).toHaveCount(0);
	await box.pressSequentially('zebra quiet corner to read alone');
	await expect(page.locator('form.wish .mood > p')).toHaveText('Sounds like Take a break');
	// One quiet line until somebody opens it, and the keyboard can.
	await expect(how.locator('.how')).toBeHidden();
	await line.focus();
	await page.keyboard.press('Enter');
	await expect(page).not.toHaveURL(/[?&]go=/);
	await expect(how.locator('.pulls li').first()).toHaveText('quiet toward Take a break');
	expect(await how.locator('.pulls li').count()).toBeLessThanOrEqual(5);
	await expect(how).toContainText('It settled on Take a break.');
	await expect(how).toContainText(/Read on this device in (under a millisecond|\d+ ms)\./);
	// The number is counted from the list that was loaded.
	await expect(how).toContainText(`holds ${Object.keys(list.words).length.toLocaleString('en-US')} words and pairs`);
	await expect(how).toContainText('Nothing you typed in this box was sent anywhere.');
	// Every address it lists is one the browser really asked for, and the list says how many.
	const listed = await how.locator('.sent li').allInnerTexts();
	for (const address of listed) expect(sent.some((s) => s.includes(address.replace(/, \d+ times$/, '')))).toBe(true);
	const times = listed.reduce((n, a) => n + Number(/, (\d+) times$/.exec(a)?.[1] ?? 1), 0);
	await expect(how).toContainText(times ? `it lists ${times}:` : 'it lists none.');

	// It follows the words and stays open. A named kind and a "no" are said in the site's own words.
	await box.fill('a bookstore with a window seat, no live music');
	await expect(how.locator('dl')).toHaveText(/Kind\s*a bookstore\s*Wants\s*window seats or big windows\s*Does not want\s*live music/);
	await expect(how).toContainText('It could not tell a mood.');
	await box.fill('qwxz zzzk');
	await expect(how).toContainText('No word here says a mood to the word model.');
	await expect(how).toHaveAttribute('open');
	expect(await fits(page)).toBe(true);
	await box.fill('');
	await expect(how).toHaveCount(0);

	expect(sent.length).toBeGreaterThan(5);
	expect(sent.filter((s) => /zebra|quiet corner|read alone|bookstore|window seat|live music|qwxz|zzzk/i.test(s))).toEqual([]);
	expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toMatch(/zebra|quiet|bookstore|qwxz/i);
});
test('without scripts nothing is read, so no line says how', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto('/');
	await expect(page.locator('form.wish')).toBeVisible();
	await expect(page.locator('form.wish details')).toHaveCount(0);
	await page.context().close();
});
