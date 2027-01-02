import { gzipSync } from 'node:zlib';
import { BOX, expect, fits, kind, look, open, test, wish } from './page.ts';

test('nothing typed, and no location, leaves the browser', async ({ page, context }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 40.72917, longitude: -73.98713 });
	await open(page);
	expect(await wish(page, 'zebra coffee near me')).toMatch(/^A cafe (right by you|\d\.\d miles from you)/);
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page.locator('.step h2')).toBeVisible();
	expect(sent.length).toBeGreaterThan(5);
	expect(sent.filter((s) => /zebra|40\.72|73\.98/.test(s))).toEqual([]);
});
test('the card says only what had a part in it', async ({ page }) => {
	await open(page);
	expect(await wish(page, 'coffee in Harlem')).toBe('A cafe in Harlem.');
	expect(await page.locator('.step').innerText()).toContain('Cafe, Harlem');
	await open(page);
	expect(await wish(page, 'not a cafe')).toBe('Not a cafe.');
	for (let i = 0; i < 4; i++) {
		expect(await kind(page)).not.toBe('Cafe');
		const was = page.url();
		await page.getByRole('button', { name: 'Try another place' }).click();
		await expect(page).not.toHaveURL(was);
		// After three in a row the three are shown to pick from. The fourth still goes by the words.
		if (i === 2) { await page.getByRole('button', { name: 'Keep rolling' }).click(); await page.waitForURL(/go=/); }
	}
	await open(page);
	expect(await wish(page, 'laughing')).toBe('Something that may be good for a laugh.');
	expect(await fits(page)).toBe(true);
	await open(page);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/go=/);
	await expect(page.locator('.plan')).toHaveText('A little thing to try, from plaza³');
});
test('a kind the city does not have is said before something else is given', async ({ page }) => {
	await open(page, '/la');
	expect(await wish(page, 'chess')).toMatch(/^We have no game cafes in Los Angeles\. Here is a (cafe|library|bookstore|bar|museum|gallery|record store) instead\./);
});
test('a wish for a fireplace is met where people have mentioned one', async ({ page }) => {
	await open(page, '/seattle');
	expect(await wish(page, 'somewhere with a fireplace')).toMatch(/^People have mentioned a fireplace\./);
	await expect(page).toHaveURL(/&try=thing-fire$/);
	await expect(page.locator('.told')).toContainText('A fireplace');
});
test('somebody who keeps their location to themselves still gets a place', async ({ page }) => {
	await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (_, no) => no?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError); });
	await open(page);
	expect(await wish(page, 'a library nearby')).toBe('We do not know where you are, so this is from all of New York. You can name a neighborhood instead. A library.');
});
test('Nearby starts from where they are, whatever neighborhood is typed, and stays there', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 40.72917, longitude: -73.98713 });
	await open(page);
	await page.getByLabel(BOX).fill('coffee in Harlem');
	const nearby = page.getByRole('button', { name: 'Find me a place nearby' });
	expect(await fits(page)).toBe(true);
	await nearby.click();
	await expect(page.locator('.plan')).toHaveText(/^A cafe (right by you|\d\.\d miles from you)\./);
	await look(page);
	const was = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(was);
	await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
});
test('a card from the whole city can be dealt again from nearer, and then says how far', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 40.72917, longitude: -73.98713 });
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.plan')).not.toHaveText(/ you\b/);
	await expect(page.locator('.step')).not.toHaveText(/(by|from|Near) you/);
	await look(page);
	await page.getByRole('button', { name: 'Somewhere closer to me' }).click();
	await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
	await look(page);
	await page.getByRole('button', { name: /^Anywhere in / }).click();
	await expect(page.locator('.plan')).not.toHaveText(/ you\b/);
	await expect(page.locator('.step')).toHaveText(/Right by you|miles from you/);
	await expect(page.getByRole('button', { name: 'Somewhere closer to me' })).toBeVisible();
});
test('Nearby asks again each time, and Surprise me is about the whole city', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 40.72917, longitude: -73.98713 });
	await open(page);
	const near = () => page.evaluate(() => (window as unknown as { asked: number }).asked);
	await page.evaluate(() => { const was = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation), w = window as unknown as { asked: number }; w.asked = 0; navigator.geolocation.getCurrentPosition = (...a) => { w.asked++; was(...a); }; });
	for (const times of [1, 2]) {
		await page.getByRole('button', { name: 'Surprise me nearby' }).click();
		await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
		expect(await near()).toBe(times);
		await look(page);
		await page.locator('.card .top a').click();
		await expect(page.getByLabel(BOX)).toBeVisible();
		await look(page);
	}
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.plan')).toBeVisible();
	await expect(page.locator('.plan')).not.toHaveText(/ you\b/);
	expect(await near()).toBe(2);
	// A distance from where they were a while ago would not be true.
	await look(page);
	await page.locator('.card .top a').click();
	await look(page);
	await page.getByRole('button', { name: 'Surprise me nearby' }).click();
	await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
	await look(page);
	await page.clock.fastForward(6 * 60_000);
	const was = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(was);
	expect(await near()).toBe(4);
});
test('a location that comes late or never does not hold anybody up', async ({ page }) => {
	await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (yes) => { (window as unknown as { answer: () => void }).answer = () => yes({ coords: { latitude: 40.72917, longitude: -73.98713 } } as GeolocationPosition); }; });
	await open(page);
	const nearby = page.getByRole('button', { name: 'Surprise me nearby' });
	await nearby.click();
	await expect.poll(() => page.evaluate(() => 'answer' in window)).toBe(true);
	await page.getByRole('link', { name: 'Leave a note' }).first().click();
	await page.waitForURL(/leave=new/);
	await page.evaluate(() => (window as unknown as { answer: () => void }).answer());
	await look(page);
	await expect(page).toHaveURL(/leave=new/);
	// Nobody answers the browser's question this time.
	await open(page);
	await nearby.click();
	await expect.poll(() => page.evaluate(() => 'answer' in window)).toBe(true);
	await page.clock.runFor(21_000);
	await expect(page.locator('.plan')).toHaveText('We do not know where you are, so this is from all of New York. You can name a neighborhood instead.');
	await look(page);
	const was = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(was, { timeout: 3000 });
});
test('a slow answer never takes the words somebody is writing now', async ({ page }) => {
	// Held inside the page, because WebKit sends it through the service worker, out of reach of page.route.
	await page.addInitScript(() => { const was = window.fetch, w = window as unknown as { answer: () => void }; window.fetch = (at, how) => (how?.method === 'POST' && String(at) === '/leave' ? new Promise((done) => (w.answer = () => done(Response.json({ saved: true })))) : was(at, how)); });
	const answer = () => page.evaluate(() => (window as unknown as { answer: () => void }).answer());
	const box = page.getByLabel('What happened?', { exact: false }), send = page.locator('form button.pill', { hasText: /Leave a note|Saving/ });
	const write = async (words: string) => { await page.locator('a[href*="leave=new"]').last().click(); await page.waitForURL(/leave=new/); await look(page); await box.fill(words); };
	await page.goto('/?leave=new&place=n1853451181');
	await expect(page.getByLabel(/Where around/)).toHaveValue(/^Think Coffee/);
	await box.fill('Two people taught me a card game.');
	await send.click();
	await expect(send).toHaveText('Saving');
	await expect(box).not.toBeEditable();
	await page.locator('.tell .back').click();
	await look(page);
	await write('Something else, the owner let me pick the record.');
	await answer();
	await expect(page.getByText('Your note was sent. It appears after a quick check.')).toHaveCount(1);
	await expect(box).toHaveValue('Something else, the owner let me pick the record.');
	await send.click();
	await expect(send).toHaveText('Saving');
	await answer();
	await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
});
test('a note the first look cleared is public at once', async ({ page }) => {
	await page.addInitScript(() => { const was = window.fetch; window.fetch = (at, how) => (how?.method === 'POST' && String(at) === '/leave' ? Promise.resolve(Response.json({ saved: true, open: true })) : was(at, how)); });
	await page.goto('/?leave=new&place=n1853451181');
	await expect(page.getByLabel(/Where around/)).toHaveValue(/^Think Coffee/);
	await page.getByLabel('What happened?', { exact: false }).fill('Two people taught me a card game.');
	await page.locator('form button.pill', { hasText: 'Leave a note' }).click();
	await expect(page.getByText('Your note is public now.')).toBeVisible();
});
test('a note that is not put up says why, and keeps the words to change', async ({ page }) => {
	await page.addInitScript(() => { const was = window.fetch; window.fetch = (at, how) => (how?.method === 'POST' && String(at) === '/leave' ? Promise.resolve(Response.json({ saved: true, open: false, held: 'insult' })) : was(at, how)); });
	await page.goto('/?leave=new&place=n1853451181');
	await expect(page.getByLabel(/Where around/)).toHaveValue(/^Think Coffee/);
	const box = page.getByLabel('What happened?', { exact: false });
	await box.fill('Two people taught me a card game.');
	await page.locator('form button.pill', { hasText: 'Leave a note' }).click();
	await expect(page.getByText('Your note was not put up. It reads as an insult.', { exact: false })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Thank you' })).toHaveCount(0);
	await expect(box).toHaveValue('Two people taught me a card game.');
	await expect(box).toBeEditable();
});
test('a mood chosen while Nearby waits does not cancel it, and another page is free at once', async ({ page }) => {
	await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (yes) => { (window as unknown as { answer: () => void }).answer = () => yes({ coords: { latitude: 40.72917, longitude: -73.98713 } } as GeolocationPosition); }; });
	await open(page);
	// The moods take longer than the device does.
	await page.route('**/places/*-moods.json', async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue().catch(() => {}); });
	const nearby = page.getByRole('button', { name: 'Surprise me nearby' }), asked = () => expect.poll(() => page.evaluate(() => 'answer' in window)).toBe(true);
	await nearby.click();
	await asked();
	await page.getByRole('link', { name: 'Get talking' }).first().click();
	await page.waitForURL(/moment=/);
	await page.evaluate(() => (window as unknown as { answer: () => void }).answer());
	await expect(page.locator('.plan')).toHaveText(/ (right by you|from you)\./);
	await expect(page.locator('.plan')).not.toHaveText(/did not load/);
	// Nobody answers now, and they go on with a card they already had.
	await open(page);
	await wish(page, '');
	const card = page.url();
	await page.locator('.card .top a').click();
	await look(page);
	await nearby.click();
	await asked();
	await page.goForward();
	await page.waitForURL(card);
	await look(page);
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(card, { timeout: 3000 });
	await expect(page.locator('.plan')).not.toHaveText(/ you\b/);
});
test('Nearby says so when it is not told where they are', async ({ page }) => {
	await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (_, no) => no?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError); });
	await open(page);
	await page.getByRole('button', { name: 'Surprise me nearby' }).click();
	await expect(page.locator('.plan')).toHaveText('We do not know where you are, so this is from all of New York. You can name a neighborhood instead.');
});
test('a plan is kept, asked about once, and answered', async ({ page }) => {
	await open(page);
	await wish(page, '');
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	await expect(page.locator('.plan')).toHaveText('Got it. Your little plan');
	const card = page.url().replace(/&card=1/, '');
	expect(await fits(page)).toBe(true);
	await page.clock.setFixedTime(new Date('2027-01-11T17:00:00-05:00'));
	await page.goto('/');
	await page.getByRole('button', { name: 'I did' }).click();
	await expect(page.getByRole('heading', { name: 'Nice. That was the whole plan.' })).toBeVisible();
	await page.reload();
	await expect(page.locator('#starters')).toBeVisible();
	await expect(page.locator('.ask')).toHaveCount(0);
	// Asking the way there once more does not start a finished one over.
	const kept = () => page.evaluate(() => localStorage.getItem('third-plaza:plans'));
	await page.goto(`${card}&card=1`);
	await expect(page.locator('.plan')).toHaveText('Your little plan');
	const before = await kept();
	await page.context().route(/google\.com/, (r) => r.abort());
	await page.getByRole('link', { name: 'Get directions' }).click();
	expect(await kept()).toBe(before);
	// The same one taken again is a new plan, to be done and asked about once more.
	await page.goto(card);
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	await page.goto('/');
	await expect(page.locator('.going')).toHaveCount(1);
	await expect(page.locator('.ask')).toHaveCount(0);
});
test('a plan question left alone does not come back the next day', async ({ page }) => {
	await open(page);
	await wish(page, '');
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	for (const [when, asks] of [['11T17:00', 1], ['12T09:00', 0], ['13T19:00', 0], ['19T09:00', 1]] as const) {
		await page.clock.setFixedTime(new Date(`2027-01-${when}:00-05:00`));
		await page.goto('/');
		await expect(page.locator('.ask, .going')).toHaveCount(1);
		await expect(page.locator('.ask')).toHaveCount(asks);
	}
});
test('words that say nothing get a kind answer, and the city menu closes with Escape', async ({ page }) => {
	await open(page);
	await page.getByLabel(BOX).fill('asdfgh');
	await expect(page.getByText('We could not tell the mood')).toBeVisible();
	await page.locator('.cities summary').click();
	await expect(page.locator('.cities[open]')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(page.locator('.cities[open]')).toHaveCount(0);
	expect(await fits(page)).toBe(true);
});
test('the list of cities is on the screen at every width', async ({ page }) => {
	await page.goto('/la');
	for (const width of [320, 360, 375, 390, 560]) {
		await page.setViewportSize({ width, height: 700 });
		await page.locator('.cities summary').click();
		await expect.poll(async () => { const r = (await page.locator('.cities ul').boundingBox())!; return r.x >= 0 && r.x + r.width <= width; }).toBe(true);
		await page.keyboard.press('Escape');
	}
});
test('another place is another card on a translated page', async ({ page }) => {
	await open(page);
	// Translators take our words out and put their own in.
	await page.evaluate(() => {
		const all = (root: Node) => {
			const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found: Text[] = [];
			while (walk.nextNode()) found.push(walk.currentNode as Text);
			for (const t of found) if (t.data.trim() && !t.parentElement?.closest('font, script, style, textarea')) { const f = document.createElement('font'); f.textContent = t.data; t.replaceWith(f); }
		};
		all(document.body);
		new MutationObserver((m) => m.forEach((x) => x.addedNodes.forEach((n) => { if (n.isConnected) all(n.nodeType === 3 ? n.parentNode! : n); }))).observe(document.body, { childList: true, subtree: true });
	});
	await wish(page, 'a cafe');
	const name = page.locator('.step h2'), first = await name.innerText();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(name).not.toHaveText(first);
	await look(page);
	const second = await name.innerText();
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await expect(page.locator('.plan')).toHaveText('Got it. Your little plan');
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:plans')!)[0].where.name)).toBe(second);
});
test('the cover changes once for one mood, however slowly it is typed', async ({ page }) => {
	await open(page);
	const form = page.locator('form.wish');
	await form.evaluate((f) => { const seen: string[] = ((window as unknown as { seen: string[] }).seen = [(f as HTMLElement).style.background]); new MutationObserver(() => { const now = (f as HTMLElement).style.background; if (now !== seen.at(-1)) seen.push(now); }).observe(f, { attributes: true }); });
	await page.getByLabel(BOX).pressSequentially('board games and laughing', { delay: 200 });
	await expect(form.locator('.mood')).toContainText('Laugh');
	expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen.length)).toBe(2);
});
test('a saved place without a note shows its own name', async ({ page }) => {
	await page.goto('/?place=n368061337');
	await page.getByRole('button', { name: /^Save/ }).first().click();
	await page.goto('/?view=saved');
	await expect(page.locator('main li')).toHaveCount(1);
	await expect(page.locator('main li .cover')).toContainText(/\S/);
	await expect(page.locator('main li')).not.toContainText('What happened');
});
test('a note that was taken down is gone', async ({ page }) => {
	await page.goto('/?story=00000000-0000-4000-8000-000000000099');
	await expect(page.getByRole('heading', { name: 'That note is not here' })).toBeVisible();
});
test('pages let in no script from elsewhere, and the reviewer\'s page sits in no frame', async ({ request }) => {
	const home = (await request.get('/')).headers()['content-security-policy'], review = (await request.get('/review')).headers()['content-security-policy'];
	expect(home).toMatch(/script-src 'self' 'nonce-[^']+'(;|$)/);
	expect(home).not.toContain('frame-ancestors');
	expect(review).toMatch(/script-src 'self' 'nonce-[^']+'.*; frame-ancestors 'none'$/);
});

test('the address that takes notes leads a visitor to the form', async ({ page }) => {
	await page.goto('/leave');
	await expect(page).toHaveURL(/leave=new/);
});

test('a city without notes has no empty place for them, and still a way to leave one', async ({ page }) => {
	await open(page, '/la');
	await expect(page.locator('.blanks')).toHaveCount(0);
	await expect(page.locator('.empty, .intro')).toHaveCount(0);
	await expect(page.locator('main')).not.toContainText(/No notes|first one/);
	await expect(page.getByRole('link', { name: 'Leave a note' })).toBeVisible();
});
test('without scripts the button still deals a place', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto('/');
	await page.locator('form.wish button.pill:not(.white)').click();
	// The server goes by the real time, and late at night nothing may be open.
	await expect(page).toHaveURL(/\?go=(none|[nwr]\d+&try=\w+-\w+)$/);
	await page.context().close();
});
test('a place page names something to look for close by', async ({ page }) => {
	const { places } = await (await page.request.get('/places/nyc.json')).json();
	await page.route('**/places/nyc-near.json', (r) => r.fulfill({ json: [['mural', 'A test wall', ...places[0].at]] }));
	await page.goto(`/?place=${places[0].id}`);
	await expect(page.locator('.sight')).toContainText('Before or after, find the mural “A test wall”, right next door.');
	await expect(page.locator('.sight a')).toHaveAttribute('href', /google\.com\/maps\/search/);
	expect(await fits(page)).toBe(true);
});
test('moods that come after we gave up are still used', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'it waits ten seconds, and nothing in it is up to the browser');
	await page.route('**/places/nyc-moods.json', async (r) => { await new Promise((f) => setTimeout(f, 9500)); await r.continue(); });
	await open(page);
	await page.getByRole('link', { name: 'Get talking' }).click();
	await expect(page.getByText('The moods did not load.')).toBeVisible({ timeout: 9400 });
	await expect(page.getByText('The moods did not load.')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Open now, for a conversation' })).toBeVisible();
});
test('the first page stays light', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'the files are the same in every browser');
	const scripts = new Map<string, Promise<Buffer>>();
	page.on('response', (r) => { if (new URL(r.url()).pathname.endsWith('.js')) scripts.set(r.url(), r.body()); });
	await open(page);
	await page.waitForLoadState('networkidle');
	const sizes = (await Promise.all([...scripts.values()])).filter((b) => !b.includes('maplibregl-')).map((b) => gzipSync(b).length);
	const kb = sizes.reduce((a, b) => a + b, 0) / 1000;
	console.log(`scripts on the first page: ${kb.toFixed(0)} KB compressed, ${sizes.length} files`);
	// 98 with the starting point, the countdown and the two panels that say how a thing was read or checked. 100 with a later time, a kept hop, a draw dealt again on its card and the three to pick from, each of which keeps all but its switch in a file of its own.
	// 103 with a deal watched on the map, a place for two and the card's rows. The map of a deal, the page for two and the answer to "Why this mood?" are files of their own.
	expect(kb).toBeLessThan(104);
});
test('search follows the keys, and a form that fails keeps focus and words', async ({ page, browserName }) => {
	await page.goto('/?leave=new');
	await page.getByLabel(/Where around/).fill('coffee');
	await expect(page.getByRole('option').nth(12)).toBeAttached();
	for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
	const [option, list] = [await page.locator('[aria-selected=true]').boundingBox(), await page.getByRole('listbox').boundingBox()];
	expect(option!.y + option!.height).toBeLessThanOrEqual(list!.y + list!.height + 1);
	await page.keyboard.press('Enter');
	await page.getByLabel(/What happened/).fill('We compared the covers for an hour.');
	const send = page.getByRole('main').getByRole('button', { name: 'Leave a note' });
	await send.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('alert')).toContainText('That was not saved.');
	if (browserName !== 'webkit') await expect(send).toBeFocused();
	await expect(page.getByLabel(/What happened/)).toHaveValue('We compared the covers for an hour.');
});
test('a very long word stays inside the note form', async ({ page }) => {
	await page.goto('/?leave=new&place=n1853451181');
	const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), long = `g${'o'.repeat(200)}d`;
	await expect(async () => { await page.getByLabel(/What happened/).fill(`It was so ${long}. I had two.`); await expect(page.locator('.lines')).toBeVisible(); }).toPass();
	expect(await wide()).toBeLessThanOrEqual(0);
	await page.getByText('Add how it started, or when').click();
	await page.getByLabel('How did it start?').fill(long);
	expect(await wide()).toBeLessThanOrEqual(0);
});
test('what is said out loud about a finished plan stays long enough to hear', async ({ page }) => {
	await open(page);
	await wish(page, '');
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.getByRole('button', { name: 'Remove this plan' }).click();
	await expect(page.locator('form.wish')).toBeVisible();
	await page.waitForTimeout(400);
	await expect(page.locator('main > [role=status]')).toHaveText('That plan is gone');
});
test('a double tap makes no plan, and a reload keeps what was asked for', async ({ page }) => {
	await open(page);
	await page.getByLabel(BOX).fill('a bookshop in Brooklyn');
	const at = (await page.locator('form.wish button.pill:not(.white)').boundingBox())!;
	for (let i = 0; i < 3; i++) { await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2); await page.waitForTimeout(120); }
	await expect(page.locator('.plan')).toContainText('in Brooklyn');
	expect(page.url()).toContain('go=');
	expect(await page.evaluate(() => localStorage.getItem('third-plaza:plans'))).toBeFalsy();
	await page.reload();
	await expect(page.locator('.plan')).toContainText('in Brooklyn');
});
test('words typed before the scripts arrive are still read', async ({ page }) => {
	await page.route('**/*.js', async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue(); });
	await page.goto('/', { waitUntil: 'commit' });
	await page.getByLabel(BOX).fill('a record shop');
	await page.locator('form.wish button.pill:not(.white)').click();
	await expect(page.locator('form.wish button.pill:not(.white)')).toHaveText('Finding a place');
	await page.waitForURL(/[?&]go=/, { timeout: 20_000 });
	expect(await kind(page)).toBe('Record store');
});

test('an open string has both its ends clear of the panel on a short phone', async ({ page, browserName }) => {
	test.skip(browserName === 'firefox', 'no WebGL there');
	await page.setViewportSize({ width: 375, height: 667 });
	await page.goto('/philly?view=map');
	await page.locator('.strings button').first().click();
	await expect(page.locator('#pair')).toBeVisible();
	await expect(page.locator('.find')).toBeHidden();
	expect((await page.locator('.strings').boundingBox())!.y).toBeGreaterThan(200);
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(page.locator('.find')).toBeVisible();
});
test('somebody who writes that they want to die is given a number and not an errand', async ({ page }) => {
	await open(page);
	await page.locator('#wish').fill('I want to kill myself');
	await expect(page.getByRole('link', { name: 'Call 988' })).toHaveAttribute('href', 'tel:988');
	await expect(page.locator('form.wish p[role=status]')).toContainText('You can call or text 988 at any hour.');
	await expect(page.locator('form.wish .art')).toBeHidden();
	await page.setViewportSize({ width: 640, height: 425 });
	await page.locator('#wish').press('Enter');
	await page.waitForTimeout(300);
	await expect(page).not.toHaveURL(/go=/);
	await expect(page.getByRole('link', { name: 'Call 988' })).toBeInViewport({ ratio: 1 });
	await page.locator('#wish').fill('a cafe');
	await expect(page.getByRole('button', { name: 'Find me a place', exact: true })).toBeVisible();
});

test('the front page list is made again once something in it has closed', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2027-01-13T17:10:00-06:00'));
	await page.goto('/chicago');
	const list = page.locator('section[aria-labelledby=starters]');
	await expect(list).toContainText('Library');
	await page.clock.setFixedTime(new Date('2027-01-13T17:11:00-06:00'));
	await list.locator('a').first().click();
	await expect(page.locator('.step h2')).toBeVisible();
	await page.clock.setFixedTime(new Date('2027-01-13T23:30:00-06:00'));
	await page.goBack();
	await expect(list).toBeVisible();
	await expect(list).not.toContainText('Library');
});

test('a place is offered by its whole name, a landmark is found on the map, and the front page shows things to try', async ({ page }) => {
	await open(page);
	expect(await wish(page, 'I have no money')).toMatch(/free/);
	await page.locator('.step h2 a').click();
	await expect(page).toHaveURL(/\?place=/);
	await page.goto('/chicago');
	await page.locator('#wish').fill('myopic books');
	await page.getByRole('link', { name: 'Myopic Books' }).first().click();
	await expect(page.getByRole('heading', { name: 'Myopic Books' })).toBeVisible();
	await page.goto('/chicago');
	await page.locator('section[aria-labelledby=starters] a').first().click();
	await expect(page).toHaveURL(/go=.+&try=/);
	await page.goto('/boston?view=map');
	await page.getByRole('combobox').fill('fenway park');
	await expect(page.getByRole('option').first()).toContainText('Landmark');
});

test('going back to Places near me finds the list as long as it was left', async ({ page, context }) => {
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation({ latitude: 40.72917, longitude: -73.98713 });
	await page.clock.setFixedTime(new Date('2027-01-13T14:00:00-05:00'));
	await page.goto('/?view=near');
	await page.getByRole('button', { name: 'Use my location' }).click();
	const rows = page.locator('main ol > li a');
	await expect(rows).toHaveCount(20);
	await page.getByRole('button', { name: 'Show more' }).click();
	await expect(rows).toHaveCount(40);
	const href = (await rows.nth(30).getAttribute('href'))!;
	await rows.nth(30).click();
	await expect(page).toHaveURL(new RegExp(href.split('=').at(-1)!));
	await page.goBack();
	await expect(rows).toHaveCount(40);
	await expect(page.locator(`main ol a[href="${href}"]`)).toBeInViewport();
});

test('places that fit a mood are lit on the map they are shown on', async ({ page }) => {
	await open(page);
	await page.getByRole('link', { name: 'Laugh', exact: true }).click();
	await page.getByRole('link', { name: 'See them on the map' }).click();
	await expect(page.locator('.find .lit')).toHaveText('Open now, for a laugh Clear');
	await page.getByRole('link', { name: 'Clear' }).click();
	await expect(page.locator('.find .lit')).toHaveCount(0);
	await expect(page.locator('.find')).toContainText('New York');
});

test('a mood picked from the row holds for the next place too', async ({ page }) => {
	await open(page);
	await page.getByRole('link', { name: 'Laugh', exact: true }).click();
	await page.waitForURL(/moment=/);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('main')).toContainText('good for a laugh');
	const first = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(first);
	await expect(page.locator('main')).toContainText('good for a laugh');
	// It is the button on the page they came from that counts, and not one from before.
	await page.getByRole('link', { name: 'Back', exact: true }).click();
	await page.getByRole('link', { name: 'Anything', exact: true }).click();
	await page.waitForURL((u) => u.search === '');
	await page.locator('.fits a[href*="go="]').first().click();
	await page.waitForURL(/go=/);
	const row = page.url();
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(row);
	await expect(page.locator('main')).not.toContainText('good for a laugh');
});

test('a card found again with Back still knows its mood', async ({ page }) => {
	await open(page);
	await page.getByRole('link', { name: 'Laugh', exact: true }).click();
	await page.waitForURL(/moment=/);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('main')).toContainText('good for a laugh');
	const card = page.url();
	// The name in the header is hidden on a phone's card, and works all the same.
	await page.locator('header a').first().evaluate((a: HTMLElement) => a.click());
	await page.waitForURL((u) => u.search === '');
	await page.locator('.fits a[href*="go="]').first().click();
	await page.waitForURL(/go=/);
	await page.goBack();
	await page.waitForURL((u) => u.search === '');
	await page.goBack();
	await page.waitForURL(card);
	await page.waitForTimeout(500);
	await page.getByRole('button', { name: 'Try another place' }).click();
	await expect(page).not.toHaveURL(card);
	await expect(page.locator('main')).toContainText('good for a laugh');
});
test('the city menu opens where there is room for all of it', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 650 });
	await open(page);
	await page.locator('.cities summary').click();
	for (const name of ['New York', 'Philadelphia']) await expect(page.locator('.cities').getByRole('link', { name })).toBeInViewport({ ratio: 1 });
});
test('late at night the page says what time it is there, and offers another city', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2027-01-27T01:25:00-05:00'));
	const places = page.waitForResponse(/\/places\/boston\.json$/);
	await page.goto('/boston');
	await places;
	await expect(page.locator('.nothing')).toContainText('It’s 1:25 am in Boston and Cambridge');
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.lost')).toContainText('We know of nothing that stays open long enough right now.');
	await expect(page.locator('.lost')).toContainText('It’s 1:25 am');
	await page.locator('.lost summary').click();
	for (const name of ['New York', 'Philadelphia']) expect(await page.locator('.lost').getByRole('link', { name }).evaluate((a) => a.getBoundingClientRect().top + scrollY)).toBeGreaterThan(0);
	// Left standing until places open, it no longer says that there are none.
	await page.clock.setFixedTime(new Date('2027-01-27T10:25:00-05:00'));
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect(page.locator('.lost')).toContainText('Some places are open now.');
});
test('a holiday goes by the usual hours and says to check them', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2027-01-18T14:00:00-05:00'));
	const places = page.waitForResponse(/\/places\/nyc\.json$/);
	await page.goto('/');
	await places;
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await expect(page.locator('.card .step')).toContainText(/Usually open .*It’s a holiday, so check before you go/);
	// Only the age of the hours is set quietly. A warning for today stays as loud as the hours.
	expect(await page.locator('.card .open .aside', { hasText: 'holiday' }).count()).toBe(0);
	// The other screens say the same: a bar that opens later, a library, and the map.
	const says = async (at: string, text: string | RegExp) => { await page.goto(at); await expect(page.getByRole('main')).toContainText(text); };
	await says('/sf?place=n366713190', 'Usually opens at 5 pm. It’s a holiday, so check before you go.');
	await says('/sf?place=w225063373', 'Closed on holidays, as far as we know');
	await says('/sf?view=map', 'Usually closed at this hour, or for the holiday');
	await says('/sf', /Usually open now around San Francisco\s*It’s a holiday/);
});

test('a wish may name a landmark', async ({ page }) => {
	const places = page.waitForResponse(/\/places\/nyc\.json$/);
	await page.goto('/');
	await places;
	await page.getByRole('textbox').first().fill('coffee near Times Square');
	await page.locator('form.wish button.pill:not(.white)').click();
	await expect(page.locator('.card .plan')).toHaveText(/^A cafe near Times Square\./);
});

test('the full stop or bracket after a link in a chat does not change where it goes', async ({ request }) => {
	const to = async (at: string) => { const r = await request.get(at, { maxRedirects: 0 }); return [r.status(), r.headers().location ?? '']; };
	const card = '/?go=n1853451181&try=cafe-1';
	for (const end of ['.', ')', ',', '!', '?', '”', '>).']) expect(await to(card + end), end).toEqual([307, card]);
	expect(await to('/boston.')).toEqual([307, '/boston']);
	expect(await to('/about)')).toEqual([307, '/about']);
	expect((await to(card))[0]).toBe(200);
	// Never to another site.
	expect((await to('/%5C/example.com.'))[1]).not.toMatch(/^[/\\]{2}/);
});
test('a shared link has a picture of its own, made only from our own words', async ({ page, request }) => {
	await page.goto('/?go=n12480632409&try=book-3');
	const picture = (await page.locator('meta[property="og:image"]').getAttribute('content'))!;
	expect(picture).toContain('/card.png?go=n12480632409&try=book-3');
	await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /^Find the tiniest book on one shelf\. McNally Jackson, /);
	const drawn = await request.get(picture), body = await drawn.body();
	expect(drawn.headers()['content-type']).toBe('image/png');
	expect([body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([1200, 630]);
	for (const bad of ['go=n12480632409&try=Buy+this', 'go=nobody&try=book-3', 'place=nobody', '']) expect((await request.get(`/card.png?${bad}`, { maxRedirects: 0 })).headers().location, bad).toBe('/og.png');
	await page.goto('/');
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og\.png$/);
});

test('a place passed on by a quick tap is one press away', async ({ page }) => {
	await open(page);
	await wish(page, 'coffee in Harlem');
	const name = page.locator('.step h2'), why = page.locator('.plan'), another = page.getByRole('button', { name: 'Try another place' });
	const first = await name.innerText(), says = await why.innerText();
	await expect(page.getByRole('button', { name: /^Back to/ })).toHaveCount(0);
	await another.click();
	await expect(name).not.toHaveText(first);
	await look(page);
	const second = await name.innerText();
	await page.getByRole('button', { name: `Back to ${first}` }).click();
	await expect(name).toHaveText(first);
	await expect(why).toHaveText(says);
	await expect(page.getByText('How this was picked')).toBeVisible();
	await look(page);
	await page.getByRole('button', { name: `Back to ${second}` }).click();
	await expect(name).toHaveText(second);
	// The front page is still one step away.
	await page.getByRole('link', { name: 'Back', exact: true }).click();
	await page.waitForURL((u) => u.search === '');
});
test('the box says back what it understood, and leads to another city', async ({ page }) => {
	await open(page);
	const box = page.getByLabel(BOX), says = page.locator('form.wish .called');
	await box.fill('coffee in Harlem');
	await expect(says).toHaveText('A cafe near Harlem');
	await expect(page.locator('#starters')).toHaveCount(0);
	await box.fill('tacos');
	await expect(says).toHaveText('We have no restaurants.');
	await expect(page.getByText('We could not tell the mood')).toHaveCount(0);
	expect(await wish(page, 'tacos')).toMatch(/^We have no restaurants\. Here is an? /);
	await page.goto('/');
	await box.fill('a museum in Philadelphia');
	await expect(says.getByRole('link', { name: 'Go to Philadelphia' })).toHaveAttribute('href', '/philly');
	expect(await wish(page, 'a museum in Philadelphia')).toContain('This page is for New York.');
	await page.getByRole('link', { name: 'Go to Philadelphia' }).click();
	await expect(page).toHaveURL(/\/philly$/);
});
test('a place with no notes asks for one beside the button that opens the form', async ({ page }) => {
	await page.goto('/?place=n4762031974');
	const cover = page.locator('article .cover');
	await expect(cover).toContainText('What happened?');
	await cover.getByRole('link', { name: 'Leave the first note' }).click();
	await expect(page).toHaveURL(/place=n4762031974&leave=new/);
});
