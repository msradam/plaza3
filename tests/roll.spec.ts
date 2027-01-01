import type { Browser, Page } from '@playwright/test';
import { AFTERNOON, expect, look, open, test } from './page.ts';
import { unqr } from './unqr.ts';

/** Another device: its own storage, and a clock that reads some minutes later. */
async function other(browser: Browser, minutes: number, sent: string[] = []): Promise<Page> {
	const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
	await page.clock.install({ time: new Date(AFTERNOON.getTime() + minutes * 60_000) });
	return page;
}
/** The place, the thing to try, and how it was picked, once the card is there. */
async function card(page: Page): Promise<string> {
	await expect(page.locator('.plan')).toHaveText(/^Rolled together at 2 pm\. Everybody with the link gets this card\.$/);
	return [await page.locator('.step h2').innerText(), await page.locator('main h1').innerText(), ...(await page.locator('.steps, .again').allTextContents())].join('\n');
}
const roll = (page: Page) => page.getByRole('button', { name: 'Roll', exact: true });
/** What the QR code on the page says, read from the squares it is drawn with and not from a picture of them. */
async function scan(page: Page): Promise<string> {
	const svg = page.locator('.qr svg'), n = Number((await svg.getAttribute('viewBox'))!.split(' ')[2]) - 8, m = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
	for (const [, x, y] of (await svg.locator('path').getAttribute('d'))!.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) m[+y - 4][+x - 4] = true;
	return unqr(m);
}

test('a first deal says how to run it again, and the next says what else had a part', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await page.locator('.step summary').click();
	await expect(page.locator('.again')).toHaveText(/^Anybody can run this draw again and get the same place and the same counts\.\nSeed [0-9a-z]{1,7}\.\nMinute 2027-01-11T19:00Z, which is 2 pm on January 11, 2027 in New York\.\nStarted from all of New York\.\nPlaces file with map changes up to [A-Z][a-z]+ 20\d\d\.$/);
	// What it says can be checked on the spot: the same seed, minute and start are dealt again in the page.
	const again = page.getByRole('button', { name: 'Deal it again here' });
	await look(page);
	await again.click();
	await expect(page.locator('details [role=status]')).toHaveText(`Dealt again in this browser just now: ${await page.locator('.step h2').innerText()}, with the same counts.`);
	await look(page);
	const was = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(was);
	await page.locator('.step summary').click();
	// The second card left out the first, which only this device knows of, so it gives no code that would deal another card.
	await expect(page.locator('.again')).toHaveText('Nobody else can run this draw again. It also went by the places this device was dealt before. We leave that out of any code, so this draw has none.');
	await expect(again).toHaveCount(0);
});
test('two devices with one roll link get the same card and roll on in step, and nothing of the link is sent', async ({ page, browser }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await open(page);
	await page.getByLabel('Start from').selectOption('NoHo');
	await page.getByRole('button', { name: 'Roll together' }).click();
	await expect(page.getByRole('heading', { name: 'One roll. The same card for everybody.' })).toBeFocused();
	await expect(page.locator('div.roll')).toContainText('It starts from NoHo, as things stood at 2 pm.');
	const link = page.url(), [, seed, start] = /#roll=([0-9a-z]+)\.[0-9a-z]+\.0\.(.*)$/.exec(link)!;
	expect(start).toBe('NoHo');
	// One button, and nothing else to press but a way to send the link and a way out.
	await expect(page.getByRole('main').getByRole('button')).toHaveText(['Roll', 'Send the link']);

	// Somebody else opens it four minutes later, on a phone that has never been here.
	const theirs = await other(browser, 4, sent);
	await theirs.goto(link);
	await roll(theirs).click();
	await roll(page).click();
	expect(await card(theirs)).toBe(await card(page));
	expect(theirs.url()).toBe(page.url());
	await expect(page.locator('.again')).toHaveText(new RegExp(`^Anybody with the link gets the same place and the same counts\\.\\nSeed ${seed}\\.\\nMinute 2027-01-11T19:00Z, .+\\nStarted from NoHo\\.`));

	// One rolls again twice, the other once and then once more. Neither tells the other, and they meet on the same card.
	const again = async (p: Page) => { const was = p.url(); await look(p); await p.getByRole('button', { name: 'Roll again' }).click(); await expect(p).not.toHaveURL(was); return card(p); };
	const first = await card(page), second = await again(page), third = await again(page);
	expect(new Set([first, second, third]).size).toBe(3);
	expect(await again(theirs)).toBe(second);
	expect(await again(theirs)).toBe(third);
	await expect(page.locator('.again')).toContainText(`Seed ${seed}, rolled on 2 times.`);
	// Either phone can deal a rolled card again where it stands, however far it was rolled on.
	for (const p of [page, theirs]) {
		await p.locator('.step summary').click();
		await look(p);
		await p.getByRole('button', { name: 'Deal it again here' }).click();
		await expect(p.locator('details [role=status]')).toHaveText(`Dealt again in this browser just now: ${await p.locator('.step h2').innerText()}, with the same counts.`);
	}
	// The card's own address is enough: opened afresh, it is the same card and still rolls on.
	await theirs.reload();
	expect(await card(theirs)).toBe(third);
	await expect(theirs.getByRole('button', { name: 'Roll again' })).toBeVisible();

	// What follows the # went to no server, and was copied nowhere that could be sent.
	expect(sent.length).toBeGreaterThan(10);
	expect(sent.filter((s) => s.includes(seed) || /roll=|noho/i.test(s))).toEqual([]);
	for (const p of [page, theirs]) {
		expect(new URL(p.url()).search).toMatch(/^\?go=\w+&try=[a-z]+-\w+$/);
		expect(await p.evaluate(() => JSON.stringify(history.state) + document.cookie)).not.toContain(seed);
		expect(await p.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('input, select, textarea')].map((f) => f.value).join() + [...document.forms].map((f) => f.action + new URLSearchParams(new FormData(f) as never)).join())).not.toContain(seed);
	}
	await theirs.context().close();
});
test('a roll link is over after half an hour, and a fresh one takes its place', async ({ page, browser }) => {
	await open(page);
	await page.getByRole('button', { name: 'Roll together' }).click();
	await expect(roll(page)).toBeVisible();
	await expect(page.locator('div.roll')).toContainText('It starts from all of New York, as things stood at 2 pm.');
	await expect(page.locator('div.roll')).toContainText('Good until 2:30 pm.');
	const link = page.url();
	const late = await other(browser, 31);
	await late.goto(link);
	await expect(late.getByRole('heading', { name: 'This roll is over.' })).toBeVisible();
	await expect(late.locator('div.roll')).toContainText('It was made at 2 pm, and is good for 30 minutes. A place from it may have closed since.');
	await expect(roll(late)).toHaveCount(0);
	await late.getByRole('button', { name: 'Start a fresh roll' }).click();
	await expect(late.locator('div.roll')).toContainText('as things stood at 2:31 pm.');
	expect(late.url()).not.toBe(link);
	// Roll is now where the last button was, and a second press on the same spot is taken for a slip until they have had time to look.
	await look(late);
	await roll(late).click();
	await expect(late.locator('.plan')).toHaveText(/^Rolled together at 2:31 pm\./);
	// A card from the old link is still a card, and says nothing of a roll that nobody could join now.
	await roll(page).click();
	await card(page);
	await late.goto(page.url());
	await expect(late.locator('.plan')).toHaveText('A little thing to try, from plaza³');
	await expect(late.getByRole('button', { name: 'Try another place' })).toBeVisible();
	// A link that lost a part on the way says so, and "where I am" is never the start of one.
	await late.goto('/#roll=half');
	await expect(late.getByRole('heading', { name: 'This roll link is not whole.' })).toBeVisible();
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByRole('button', { name: 'Roll together' }).click();
	await expect(page).toHaveURL(/#roll=[0-9a-z]+\.[0-9a-z]+\.0\.$/);
	await expect(page.locator('div.roll')).toContainText('It starts from all of New York');
	await late.context().close();
});
test('a card on a wide screen opens on a phone from its QR code, with the plan made there and the time picked', async ({ page, browser }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(r.url()));
	await page.setViewportSize({ width: 1280, height: 720 });
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	const phone = page.locator('.phone button'), name = await page.locator('.step h2').innerText(), text = await page.locator('main h1').innerText();
	// Nothing that draws the code is fetched until it is asked for.
	await look(page);
	const before = sent.length;
	// By keyboard: it is the next stop after Back, Enter opens it, and Escape shuts it and stays on the card.
	await page.locator('.top a').first().focus();
	await page.keyboard.press('Tab');
	await expect(phone).toBeFocused();
	await expect(phone).toHaveText('Open on your phone');
	await expect(phone).toHaveAttribute('aria-expanded', 'false');
	await page.keyboard.press('Enter');
	await expect(page.locator('.qr svg')).toHaveAccessibleName('QR code for the link below');
	expect(sent.slice(before).filter((u) => u.endsWith('.js')).length).toBeGreaterThan(0);
	const link = await scan(page);
	expect(link).toBe(page.url());
	// The same link in words, for anybody who cannot point a camera at it.
	await expect(page.locator('.qr a')).toHaveText(link);
	await expect(page.locator('.qr a')).toHaveAttribute('href', link);
	await page.keyboard.press('Escape');
	await expect(page.locator('.qr')).toHaveCount(0);
	await expect(phone).toHaveAttribute('aria-expanded', 'false');
	await expect(phone).toBeFocused();
	expect(page.url()).toBe(link);

	// A phone that has never been here opens what the code says.
	const theirs = await other(browser, 1, sent);
	await theirs.goto(link);
	await expect(theirs.locator('.step h2')).toHaveText(name);
	await expect(theirs.locator('main h1')).toHaveText(text);
	// A phone is the phone already, so it is offered no code and fetches none.
	await expect(theirs.locator('.phone')).toBeHidden();
	await page.setViewportSize({ width: 899, height: 720 });
	await expect(phone).toBeHidden();
	await page.setViewportSize({ width: 1280, height: 720 });

	// With a plan and a time, the code carries the time after the #, and the phone has the same plan.
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await expect(page).toHaveURL(/card=1$/);
	await page.getByRole('button', { name: 'Another day' }).click();
	const coming = page.waitForEvent('download'), said = page.locator('.when [role=status]'), day = /^[A-Z][^.]*\d [ap]m/;
	await page.locator('.times button').first().click();
	await coming;
	await expect(said).toHaveText(day);
	const picked = day.exec(await said.innerText())![0], plans = () => JSON.parse(localStorage.getItem('third-plaza:plans')!).map((p: { at: number }) => ({ ...p, at: 0 }));
	await phone.click();
	const planned = await scan(page);
	expect(planned).toMatch(new RegExp(`^${link.replace(/[?]/g, '\\?')}#plan=[0-9a-z]+$`));
	const mark = sent.length;
	await theirs.goto(planned);
	await expect(theirs).toHaveURL(/&card=1$/);
	await expect(theirs.locator('.plan')).toHaveText('Got it. Your little plan');
	await expect(theirs.locator('main h1')).toHaveText(text);
	await expect(theirs.locator('.when [role=status]')).toContainText(`You picked ${picked}.`);
	// All of it but when it was taken, which is each device's own.
	expect(await theirs.evaluate(plans)).toEqual(await page.evaluate(plans));
	// The time went to no server, and the # is gone from the address once it is read.
	expect(sent.slice(mark).filter((u) => u.includes('plan=') || u.includes(planned.split('=').pop()!))).toEqual([]);
	await theirs.context().close();
});
