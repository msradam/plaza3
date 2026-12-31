import type { Browser, Page } from '@playwright/test';
import { AFTERNOON, BOX, expect, fits, look, open, test } from './page.ts';

/** A hop from NoHo at two in the afternoon that has three stops, by its seed. The other tests roll their own. */
const THREE = '/#hop=1aezsus.huw7o.0.NoHo';
const sends = (page: Page, sent: string[]) => page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
/** Another device: its own storage, and a clock that reads some minutes later. */
async function other(browser: Browser, minutes: number, sent: string[] = []): Promise<Page> {
	const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
	sends(page, sent);
	await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
	await page.clock.install({ time: new Date(AFTERNOON.getTime() + minutes * 60_000) });
	return page;
}
const stops = (page: Page) => page.locator('div.hop ol li');
/** The stops with their times and walks, and how each was picked, once the hop is there. */
async function told(page: Page): Promise<string> {
	await expect(stops(page).first()).toBeVisible();
	return [await page.locator('div.hop ol').innerText(), ...(await page.locator('div.hop .steps').allTextContents())].join('\n');
}

test('a hop from the front page is rolled once, and two devices with its link see the same places', async ({ page, browser }) => {
	const sent: string[] = [];
	sends(page, sent);
	await open(page);
	await expect(page.locator('.also')).toContainText('Roll a hop, three places in a row');
	// Each of the two says in a few words what it is.
	await expect(page.locator('.also')).toContainText('Roll together, the same card for friends');
	// What is typed in the box has no part in a hop, and goes nowhere.
	await page.getByLabel(BOX).fill('zanzibar');
	await page.getByLabel('Start from').selectOption('NoHo');
	await page.getByRole('link', { name: 'Roll a hop' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Three places in a row|Two places in a row|One place this time)\.$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
	await expect(page.locator('div.hop .plan')).toHaveText('A hop from NoHo, rolled at 2 pm');
	await expect(page).toHaveTitle(/^Roll a hop/);
	const link = page.url(), [, seed, start] = /#hop=([0-9a-z]+)\.[0-9a-z]+\.0\.(.*)$/.exec(link)!, n = await stops(page).count();
	expect(start).toBe('NoHo');
	expect(n).toBeGreaterThan(0);
	// Each stop has a thing to try, a place, a time that is called a guess, and what the hours say then. Each later one has its walk.
	await expect(stops(page).first()).toContainText(/Around 2 pm\. (Open|Probably open)/);
	await expect(page.locator('div.hop .walk')).toHaveText(Array.from({ length: n - 1 }, () => /^(About \d+ minutes on foot|About \d+ feet away|Right next door)$/));
	if (n > 1) {
		await expect(stops(page).nth(1)).toContainText('Around 2:55 pm.');
		await expect(page.locator('div.hop')).toContainText('Times are a guess: 45 minutes at each stop and about 10 to get to the next. Each walk is half a mile or less in a straight line, not a route.');
	}
	await expect(page.locator('div.hop')).toContainText('The link is good until 2:30 pm, and everybody who opens it gets the same hop.');
	expect(await fits(page)).toBe(true);
	// The counts for every stop, and then what anybody needs to deal it again.
	await page.getByText('How this was picked').click();
	await expect(page.locator('div.hop .steps')).toHaveCount(n + 1);
	await expect(page.locator('div.hop .steps').first()).toHaveText(/^Stop 1, .+\n3,419 places in New York\.\n[\s\S]+ in NoHo\.\n[\s\S]*One drawn\.$/);
	await expect(page.locator('div.hop .steps').last()).toHaveText(new RegExp(`^Anybody can run this hop again and get the same places and the same counts\\.\\nSeed ${seed}\\.\\nMinute 2027-01-11T19:00Z, which is 2 pm on January 11, 2027 in New York\\.\\nStarted from NoHo\\.\\nPlaces file with map changes up to [A-Z][a-z]+ 20\\d\\d\\.$`));

	// Somebody else opens it four minutes later, on a phone that has never been here.
	const theirs = await other(browser, 4, sent);
	await theirs.goto(link);
	expect(await told(theirs)).toBe(await told(page));
	expect(theirs.url()).toBe(link);
	// Opened again, it is the same hop, and it does not roll by itself.
	await page.reload();
	expect(await told(page)).toBe(await told(theirs));
	expect(page.url()).toBe(link);

	// "Roll again" deals another and puts its link in the place of the old one.
	await look(page);
	await page.getByRole('button', { name: 'Roll again' }).click();
	await expect(page).not.toHaveURL(link);
	await expect(page).toHaveURL(/#hop=[0-9a-z]+\.[0-9a-z]+\.0\.NoHo$/);
	expect(await told(page)).not.toBe(await told(theirs));

	// Back on the front page the link rolls once more, now that the script for it is already here.
	await page.getByRole('link', { name: 'Back to plaza³' }).click();
	await expect(page.locator('form.wish')).toBeVisible();
	await page.getByRole('link', { name: 'Roll a hop' }).click();
	await expect(page).toHaveURL(/#hop=[0-9a-z]+\.[0-9a-z]+\.0\./);
	await expect(stops(page).first()).toBeVisible();

	// What follows the # went to no server, and neither did the words in the box.
	expect(sent.length).toBeGreaterThan(10);
	expect(sent.filter((s) => s.includes(seed) || /hop=|noho|zanzibar/i.test(s))).toEqual([]);
	for (const p of [page, theirs]) {
		expect(new URL(p.url()).search).toBe('');
		expect(await p.evaluate(() => JSON.stringify(history.state) + document.cookie)).not.toContain(seed);
	}
	await theirs.context().close();
});

test('taking a hop keeps it on this device, by keyboard, its walk opens in a maps app, and a stop opens its own card', async ({ page }) => {
	const posted: string[] = [];
	page.on('request', (r) => { if (r.method() !== 'GET') posted.push(r.url()); });
	await open(page);
	await page.goto(THREE);
	await expect(page.getByRole('heading', { name: 'Three places in a row.' })).toBeFocused();
	await expect(stops(page)).toHaveCount(3);
	const names = (await page.locator('div.hop .where').allInnerTexts()).map((n) => n.replace(/[\s.]+$/, '')), tries = await page.locator('div.hop li b').allInnerTexts();
	// One link walks the whole hop: from the first stop to the last by way of the middle one, on foot. It opens as the directions of a card do.
	const ids = await stops(page).getByRole('link').evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.get('go'))), walk = page.locator('div.hop .row').getByRole('link', { name: 'Walk it' });
	const { places } = await (await page.request.get('/places/nyc.json')).json() as { places: { id: string; at: [number, number] }[] }, [a, b, c] = ids.map((id) => places.find((p) => p.id === id)!.at).map(([lng, lat]) => `${lat},${lng}`);
	await expect(walk).toHaveAttribute('href', `https://www.google.com/maps/dir/?api=1&origin=${a}&destination=${c}&waypoints=${b}&travelmode=walking`);
	await expect(walk).toHaveAttribute('target', '_blank');
	await expect(walk).toHaveAttribute('rel', 'noopener');
	// The stops are the first things Tab reaches, in their order, and then the ways on.
	for (const name of names) {
		await page.keyboard.press('Tab');
		await expect(page.locator('div.hop li a:focus')).toContainText(name);
	}
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Take this hop with me' })).toBeFocused();
	await expect(page.locator('div.hop .row').getByRole('button')).toHaveText(['Take this hop with me', 'Roll again', 'Share']);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('status').filter({ hasText: 'Got it' })).toHaveText('Got it. Your hop of 3 is under Saved, on this device. See it');
	const plans = await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:plans') ?? '[]') as { place: string; text: string; hop: string; minute: number; where: { name: string } }[]);
	expect(plans.map((p) => p.where.name)).toEqual(names);
	expect(plans.map((p) => p.text)).toEqual(tries);
	// Each is kept as a stop of this hop, with the minute of its turn.
	expect(plans.map((p) => p.hop)).toEqual(Array(3).fill(THREE.slice(6)));
	expect(plans.map((p) => p.minute - plans[0].minute)).toEqual([0, 55, 110]);
	// Taken twice, it is still three.
	await page.keyboard.press('Enter');
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:plans') ?? '[]').length)).toBe(3);
	// Keeping them sent nothing to any server.
	expect(posted).toEqual([]);
	expect(await fits(page)).toBe(true);
	await page.keyboard.press('Tab');
	await expect(walk).toBeFocused();
	// They are under Saved, in the order of the hop.
	await page.getByRole('status').getByRole('link', { name: 'See it' }).click();
	await expect(page.getByRole('heading', { name: 'Your little plans' })).toBeVisible();
	for (const text of tries) await expect(page.getByRole('main')).toContainText(text);
	// A stop is a link to the card of that place with that thing to try, and Back returns to the same hop.
	await page.goBack();
	await expect(stops(page)).toHaveCount(3);
	await stops(page).nth(1).getByRole('link').focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\?go=\w+&try=[a-z]+-\w+$/);
	await expect(page.locator('main h1')).toHaveText(tries[1]);
	await page.goBack();
	await expect(page.locator('div.hop .where')).toContainText(names);
});

test('a hop that was taken is one group under Saved, with one walk through it, until one stop is left', async ({ page }) => {
	await open(page);
	// A plan from before hops were kept whole.
	await page.evaluate(() => localStorage.setItem('third-plaza:plans', JSON.stringify([{ id: 'cafe-1@n4762031974', place: 'n4762031974', text: 'An older plan', at: Date.now() - 9e7 }])));
	await page.goto(THREE);
	await expect(stops(page)).toHaveCount(3);
	const tries = await page.locator('div.hop li b').allInnerTexts(), href = await page.locator('div.hop').getByRole('link', { name: 'Walk it' }).getAttribute('href');
	await page.getByRole('button', { name: 'Take this hop with me' }).click();
	await page.getByRole('status').getByRole('link', { name: 'See it' }).click();
	await expect(page.getByRole('heading', { name: 'Your little plans' })).toBeVisible();
	// The hop is one thing in the list, under a heading of its own, and the older plan is as it was.
	const rows = page.locator('ul.plans > li'), group = rows.first(), remove = group.getByRole('button', { name: /^Remove/ });
	await expect(rows).toHaveCount(2);
	await expect(group.getByRole('heading', { level: 3 })).toHaveText('A hop of 3, today from 2 pm');
	await expect(group.locator('li b')).toHaveText(tries);
	await expect(group.getByRole('link', { name: 'Leave a note' })).toHaveCount(3);
	await expect(remove).toHaveCount(3);
	await expect(page.getByRole('link', { name: 'Walk it' })).toHaveCount(1);
	const walk = group.getByRole('link', { name: 'Walk it' });
	await expect(walk).toHaveAttribute('href', href!);
	await expect(walk).toHaveAttribute('target', '_blank');
	await expect(rows.nth(1)).toContainText('An older plan');
	await expect(rows.nth(1).getByRole('heading')).toHaveCount(0);
	await expect(rows.nth(1).getByRole('button', { name: /^Remove/ })).toHaveCount(1);
	expect(await fits(page)).toBe(true);
	// It is still one hop after the page is loaded again.
	await page.reload();
	await expect(group.locator('li b')).toHaveText(tries);
	// Without its first stop it is a hop of two, from the next one, and the walk has no stop in the middle.
	await remove.first().click();
	await expect(group.getByRole('heading', { level: 3 })).toHaveText('A hop of 2, today from 2:55 pm');
	await expect(group.locator('li b')).toHaveText(tries.slice(1));
	await expect(walk).toHaveAttribute('href', `https://www.google.com/maps/dir/?api=1&origin=${/waypoints=([^&]+)/.exec(href!)![1]}&${/destination=[^&]+/.exec(href!)![0]}&travelmode=walking`);
	// With one stop left it is a plan like any other.
	await look(page);
	await remove.first().click();
	await expect(page.locator('ul.plans b')).toHaveText([tries[2], 'An older plan']);
	await expect(rows).toHaveCount(2);
	await expect(page.getByRole('main').getByRole('heading', { level: 3 })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Walk it' })).toHaveCount(0);
});

test('a hop goes by the mood that is chosen, and such a hop has no link to send', async ({ page }) => {
	const sent: string[] = [];
	sends(page, sent);
	await open(page, '/?moment=playful_mood');
	await page.getByLabel('Start from').selectOption('NoHo');
	await page.getByRole('link', { name: 'Roll a hop' }).click();
	await expect(page.locator('div.hop .plan')).toHaveText('A hop from NoHo, rolled at 2 pm');
	await expect(page).toHaveURL(/\?moment=playful_mood#hop=[0-9a-z]+\.[0-9a-z]+\.0\.NoHo$/);
	// Nobody else can deal it, so there is nothing to share and the page says why.
	await expect(page.locator('div.hop .row').getByRole('button', { name: 'Roll again' })).toBeVisible();
	await expect(page.locator('div.hop .row').getByRole('button', { name: 'Share' })).toHaveCount(0);
	await expect(page.locator('div.hop')).toContainText('This hop went by the mood you chose, so there is no link to send.');
	await expect(page.locator('div.hop')).not.toContainText('everybody who opens it gets the same hop');
	// The counts name the mood, and the end says in a card's words that it has no code.
	await page.getByText('How this was picked').click();
	await expect(page.locator('div.hop .steps').first()).toContainText('that may be good for a laugh.');
	await expect(page.locator('div.hop .steps').last()).toHaveText('Nobody else can run this hop again. It also went by the mood you chose. We leave that out of any code, so this hop has none.');
	expect(await fits(page)).toBe(true);
	// Opened again, the address deals no hop by itself, so the page rolls a fresh one by the same mood.
	const was = page.url();
	await page.reload();
	await expect(page).not.toHaveURL(was);
	await expect(page).toHaveURL(/\?moment=playful_mood#hop=[0-9a-z]+\.[0-9a-z]+\.0\.NoHo$/);
	await expect(stops(page).first()).toBeVisible();
	await expect(page.locator('div.hop')).toContainText('This hop went by the mood you chose, so there is no link to send.');
	// The seed stayed in the browser.
	const seed = /#hop=([0-9a-z]+)\./.exec(was)![1];
	expect(sent.length).toBeGreaterThan(10);
	expect(sent.filter((s) => s.includes(seed) || /hop=/.test(s))).toEqual([]);
});

test('a hop link is over after half an hour, and one that lost a part says so', async ({ page, browser }) => {
	const late = await other(browser, 31);
	await late.goto(THREE);
	await expect(late.getByRole('heading', { name: 'This hop is over.' })).toBeVisible();
	await expect(late.locator('div.hop')).toContainText('It was rolled at 2 pm, and a hop is good for 30 minutes, since places close.');
	await expect(stops(late)).toHaveCount(0);
	expect(await fits(late)).toBe(true);
	await late.getByRole('button', { name: 'Roll a fresh hop' }).click();
	await expect(late.locator('div.hop .plan')).toHaveText('A hop from NoHo, rolled at 2:31 pm');
	await late.context().close();
	await page.goto('/#hop=half.of.it');
	await expect(page.getByRole('heading', { name: 'This hop link is not whole.' })).toBeVisible();
	await page.getByRole('link', { name: 'Start from all of New York' }).click();
	await expect(page.locator('div.hop .plan')).toHaveText('A hop from all of New York, rolled at 2 pm');
	await expect(page).toHaveURL(/#hop=[0-9a-z]+\.[0-9a-z]+\.0\.$/);
});

test('a hop from where somebody is has no link to send, and where they are goes nowhere', async ({ page, context }) => {
	const sent: string[] = [];
	sends(page, sent);
	// Washington Square.
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 40.7308, longitude: -73.9973 });
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByRole('link', { name: 'Roll a hop' }).click();
	await expect(page.locator('div.hop .plan')).toHaveText('A hop from where you are, rolled at 2 pm');
	await expect(page.locator('div.hop .row').getByRole('button')).toHaveText(['Take this hop with me', 'Roll again']);
	await expect(page.locator('div.hop')).toContainText('This hop went by where you are, which is in no link, so there is none to send.');
	await page.getByText('How this was picked').click();
	await expect(page.locator('div.hop .steps').first()).toContainText('within half a mile.');
	await expect(page.locator('div.hop .steps').last()).toHaveText(/^Nobody else can run this hop again\. It also went by where you are.*\. We leave that out of any code, so this hop has none\.$/);
	// The address says only that it started from where somebody was, never where.
	await expect(page).toHaveURL(/#hop=[0-9a-z]+\.[0-9a-z]+\.0\.me$/);
	expect(sent.length).toBeGreaterThan(10);
	expect(sent.filter((s) => /40\.73|73\.99|hop=/.test(s))).toEqual([]);
	expect(await fits(page)).toBe(true);
	// Opened anywhere else, that address deals nothing and asks where from.
	const was = page.url();
	await context.clearPermissions();
	await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (_, no) => no?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError); });
	await page.goto('about:blank');
	await page.goto(was);
	await expect(page.getByRole('heading', { name: 'Where from?' })).toBeVisible();
	await expect(stops(page)).toHaveCount(0);
});
