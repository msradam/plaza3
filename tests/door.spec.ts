import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Place } from '../src/lib/data.ts';
import { another, around, REACH, spare } from '../src/lib/door.ts';
import { openLikely } from '../src/lib/opening.ts';
import { deal, LEFT, miles } from '../src/lib/ui.ts';
import { AFTERNOON, expect, look, open, test } from './page.ts';

const places = (JSON.parse(readFileSync('static/places/nyc.json', 'utf8')) as { places: Place[] }).places;
const at = (page: Page) => new URL(page.url()).searchParams;
/** The place, where it is and its hours, as the card's white panel says them. */
const facts = (page: Page) => page.locator('.step h2, .step > p:not(.told, .quiet), .step .facts > div:not(.told)').allInnerTexts();
const door = (page: Page) => page.getByRole('button', { name: 'If the door is shut' });
/** A name as it stands, inside a pattern. */
const plain = (name: string) => name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const HERE = { latitude: 40.72917, longitude: -73.98713 };
const swap = (page: Page) => page.getByRole('button', { name: 'Something else to try here' });
/** Every name that fits a place on that afternoon, found by pressing on until one comes back. */
function fitting(place: Place, first: string): string[] {
	const seen = [first];
	for (let shown = [first]; ;) { const to = another(place, AFTERNOON, null, shown); if (seen.includes(to.name)) return seen; seen.push(to.name); shown = to.shown; }
}

test('something else to try keeps the place, and none comes back before the rest have had a turn', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Surprise me', exact: true }).click();
	await page.waitForURL(/[?&]go=/);
	const id = at(page).get('go')!, first = at(page).get('try')!, place = places.find((p) => p.id === id)!, all = fitting(place, first);
	const was = await facts(page), drawn = await page.locator('main h1').innerText(), names = [first], lines = [drawn];
	expect(was[0]).toBe(place.name);
	expect(was.join()).toMatch(/Open now|open until/);
	// By keyboard: Enter on the link swaps the line, and the new one is where reading starts.
	for (let i = 1; i < all.length; i++) {
		await look(page);
		await swap(page).focus();
		await page.keyboard.press('Enter');
		await expect(page.locator('main h1')).not.toHaveText(lines.at(-1)!);
		await expect(page.locator('main h1')).toBeFocused();
		names.push(at(page).get('try')!); lines.push(await page.locator('main h1').innerText());
		expect(at(page).get('go')).toBe(id);
		expect(await facts(page)).toEqual(was);
	}
	// Each one that fits this place was shown once, and nothing else.
	expect([...names].sort()).toEqual([...all].sort());
	expect(new Set(lines).size).toBe(all.length);

	// Sharing, the picture of the link and the plan all carry what is on the card now.
	const now = names.at(-1)!, text = lines.at(-1)!;
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`/card\\.png\\?go=${id}&try=${now}$`));
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`\\?go=${id}&try=${now}$`));
	expect((await page.request.get(`/card.png?go=${id}&try=${now}`)).headers()['content-type']).toBe('image/png');
	// The draw can still be run again, and the card says that it gave another line.
	await page.locator('.step summary').click();
	await expect(page.locator('.again')).toHaveText(new RegExp(`^Anybody can run this draw again and get the same place and the same counts\\.\\nSeed [^]+\\nWhat to try was swapped afterwards\\. The draw gave “${drawn.replace(/[.?*+()]/g, '\\$&')}”$`));

	// Once round, they start over, and not with the one on the screen.
	await look(page);
	await swap(page).click();
	await expect(page.locator('main h1')).not.toHaveText(text);
	expect(names).toContain(at(page).get('try'));
	// Back on the line the draw gave, the card has nothing to add.
	const round = at(page).get('try')!;
	await page.goto(`/?go=${id}&try=${round}`);
	const kept = await page.locator('main h1').innerText();
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await expect(page).toHaveURL(new RegExp(`go=${id}&try=${round}&card=1$`));
	await expect(page.locator('main h1')).toHaveText(kept);
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:plans')!).map((p: { id: string; text: string }) => `${p.id} ${p.text}`))).toEqual([`${round}@${id} ${kept}`]);
	// A plan is a plan: nothing to swap once it is taken along.
	await expect(swap(page)).toHaveCount(0);
});
test('a card rolled together, and what somebody did, have nothing to swap', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Roll together' }).click();
	await page.getByRole('button', { name: 'Roll', exact: true }).click();
	await expect(page.locator('.plan')).toHaveText(/^Rolled together/);
	await expect(page.getByRole('button', { name: 'Roll again' })).toBeVisible();
	await expect(swap(page)).toHaveCount(0);
	// The same card without the roll is anybody's to change.
	await page.goto(page.url().split('#')[0]);
	await expect(swap(page)).toBeVisible();
	// What somebody did there is their line, and not ours to change.
	await page.goto('/?story=00000000-0000-4000-8000-000000000000&do=1');
	await expect(page.locator('.plan')).toHaveText('What they did');
	await expect(page.getByRole('button', { name: 'Try another place' })).toBeVisible();
	await expect(swap(page)).toHaveCount(0);
});

test('if the door is shut, the nearest place a deal could pick is one press away, and nothing about them is sent', async ({ page, context }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await context.grantPermissions(['geolocation']);
	await context.setGeolocation(HERE);
	await open(page);
	await page.getByLabel('Start from').selectOption('me');
	await page.getByLabel('What are you in the mood for?').fill('somewhere hushed, no bars');
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	const first = places.find((p) => p.id === at(page).get('go'))!, why = await page.locator('.plan').innerText(), href = page.url();
	// The link ends the line about the hours, on the card and on the plan made from it.
	await expect(page.locator('.step .open dd', { has: door(page) })).toHaveText(/(Open now|open until)[\s\S]*If the door is shut\s*$/);
	await look(page);
	const before = sent.length;
	// By keyboard: Enter goes to the spare, and reading starts at what to try there.
	await door(page).focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('.plan')).toHaveText(`In case the door at ${first.name} is shut.`);
	await expect(page.locator('main h1')).toBeFocused();
	const to = places.find((p) => p.id === at(page).get('go'))!, far = miles(first.at, to.at);
	// The same one the picker gives in a test with no browser: open for 45 minutes or more, within half a mile, no bar, and no other branch.
	expect(to.id).toBe(spare(places, first, AFTERNOON, { refused: ['bar'] })!.place);
	expect(far).toBeLessThanOrEqual(REACH);
	expect(openLikely(to, AFTERNOON)).toBeGreaterThanOrEqual(LEFT);
	expect(to.kind).not.toBe('bar');
	expect(to.name).not.toBe(first.name);
	// Its own thing to try, its hours, and how far it is from the first door. A straight line is no walk, so none is promised.
	expect(await page.locator('main h1').innerText()).not.toBe('');
	expect(at(page).get('try')).not.toBe(new URL(href).searchParams.get('try'));
	const line = far < 0.05 ? `Right by ${first.name}` : `${far.toFixed(1)} miles from ${first.name} in a straight line`;
	await expect(page.locator('.step')).toContainText(line);
	await expect(page.locator('.step')).not.toContainText(/on foot|from you/);
	await expect(page.locator('.step')).toContainText(/Open now|open until/);
	// Chance had no part in the place, so no cube is thrown and no seed is given.
	await expect(page.locator('.die')).toHaveCount(0);
	await page.locator('.step summary').click();
	await expect(page.locator('.steps')).toHaveText(new RegExp(`^${places.length.toLocaleString('en-US')} places in New York\\.\\n\\d+ others within half a mile of ${plain(first.name)} in a straight line\\.\\n\\d+ left after every check a deal makes, such as staying open for 45 minutes after the walk over\\.\\n(\\d+ after leaving out hours that nobody has looked at for two years\\.\\n)?1 that is the nearest\\.$`));
	await expect(page.locator('.again')).toHaveText('Nothing was drawn to pick this place, so it has no seed. Only what to try there was picked at random.');
	// It was worked out here: the press asked no server for anything but a drawing.
	expect(sent.slice(before).filter((s) => !/\/(art|_app)\//.test(s))).toEqual([]);

	// A card like any other: it is shared as itself, its line can be swapped, and it can be taken along.
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`go=${to.id}&try=`));
	await expect(swap(page)).toBeVisible();
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await expect(page).toHaveURL(/&card=1$/);
	await expect(page.locator('.plan')).toHaveText('Got it. Your little plan');
	expect(await page.evaluate(() => JSON.parse(localStorage.getItem('third-plaza:plans')!).map((p: { place: string }) => p.place))).toEqual([to.id]);
	await expect(page.locator('.step')).toContainText(line);
	// The plan has the link too. Its spare is a third place, since the first door is known to be shut.
	await look(page);
	await door(page).click();
	await expect(page.locator('.plan')).toHaveText(`In case the door at ${to.name} is shut.`);
	expect([first.id, to.id]).not.toContain(at(page).get('go'));
	// Back at the first card, what it said of itself is still there.
	await page.goBack();
	await page.goBack();
	await page.goBack();
	await expect(page).toHaveURL(href);
	await expect(page.locator('.plan')).toHaveText(why);

	// Where they are and what they typed went to no server, and neither did any of the places.
	expect(sent.length).toBeGreaterThan(10);
	expect(sent.filter((s) => /hushed|40\.729|73\.987/i.test(decodeURIComponent(s)))).toEqual([]);
});
test('with nothing close by, the card offers no link, and one pressed before that was known says so', async ({ page }) => {
	// A cafe that is open on that afternoon with no other place within half a mile.
	const lone = places.find((p) => p.kind === 'cafe' && deal([p], AFTERNOON) && !around(places, p).length)!;
	await open(page);
	// Come to from inside the site, the card knows, and the line about the hours ends as it always has.
	await page.evaluate((to) => { const a = Object.assign(document.createElement('a'), { href: to, textContent: 'A card' }); document.querySelector('main')!.append(a); a.click(); }, `/?go=${lone.id}&try=cafe-1`);
	await expect(page.locator('.step h2')).toHaveText(lone.name);
	await expect(door(page)).toHaveCount(0);
	await expect(page.locator('.step')).not.toContainText('If the door');
	await expect(page.locator('.step [role=status]')).toHaveText('');
	// Opened afresh on a slow line, the places are not here yet, so the link is. Pressed, it waits for them and answers, and stays under the finger.
	await page.route(/\/places\/nyc\.json$/, async (r) => { await new Promise((done) => setTimeout(done, 1500)); await r.continue(); });
	await page.goto(`/?go=${lone.id}&try=cafe-1`);
	// The page may not be listening at the first press, and a second one does no harm.
	await expect(async () => { await door(page).press('Enter'); await expect(page.locator('.step [role=status]')).toHaveText('Nothing close by is open now.', { timeout: 2500 }); }).toPass();
	await expect(door(page)).toBeFocused();
	await expect(page.locator('.step h2')).toHaveText(lone.name);
});
