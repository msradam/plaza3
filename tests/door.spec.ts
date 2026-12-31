import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Place } from '../src/lib/data.ts';
import { another } from '../src/lib/door.ts';
import { AFTERNOON, expect, look, open, test } from './page.ts';

const places = (JSON.parse(readFileSync('static/places/nyc.json', 'utf8')) as { places: Place[] }).places;
const at = (page: Page) => new URL(page.url()).searchParams;
/** The place, where it is and its hours, as the card's white panel says them. */
const facts = (page: Page) => page.locator('.step h2, .step > p:not(.told, .quiet, .easy)').allInnerTexts();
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
