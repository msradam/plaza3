import type { Page } from '@playwright/test';
import { CITIES } from '../src/lib/city.ts';
import { expect, fits, test } from './page.ts';

/** A place's own page at a time of its own in New York, and the quiet lines under its name. The usual clock is a Monday afternoon, when no happy hour is on. */
async function lines(page: Page, id: string, time?: string) {
	if (time) await page.clock.setSystemTime(new Date(`${time}:00-05:00`));
	const places = page.waitForResponse(/\/places\/\w+\.json$/);
	await page.goto(`/?place=${id}`);
	await places;
	return page.locator('.about > p.quiet');
}
const WINNIES = 'n1948123002', NEW_MUSEUM = 'n13732385972', CORNER = 'n2724163724', DJANGO = 'n10077663950';

test('a place says one more line that the map has, and only while it is true', async ({ page }) => {
	// A Tuesday at five: the map lists a happy hour from four to eight, and 21 as the youngest.
	let said = await lines(page, WINNIES, '2027-01-12T17:00');
	await expect(said.nth(1)).toHaveText('Open now, until midnight');
	await expect(said.nth(2)).toHaveText('Happy hour until 8 pm today');
	await expect(said.nth(3)).toHaveText('21 and over. Wheelchair access');
	await expect(page.getByText('May be 21')).toHaveCount(0);
	expect(await fits(page)).toBe(true);
	// At nine it is over, and nothing takes its place.
	said = await lines(page, WINNIES, '2027-01-13T21:00');
	await expect(said.nth(2)).toHaveText('21 and over. Wheelchair access');
	await expect(page.getByText(/Happy hour|late night|Opened in/)).toHaveCount(0);
});
test('a late night is said on its day and on no other', async ({ page }) => {
	// Thursday is the one day this museum stays open until nine. The others end at six.
	let said = await lines(page, NEW_MUSEUM, '2027-01-14T14:00');
	await expect(said.nth(1)).toHaveText('Open now, until 9 pm');
	await expect(said.nth(2)).toHaveText('Tonight is its late night');
	said = await lines(page, NEW_MUSEUM, '2027-01-15T14:00');
	await expect(said.nth(1)).toHaveText('Open now, until 6 pm');
	await expect(page.getByText('late night')).toHaveCount(0);
});
test('the year a place opened, and an age that is not our guess', async ({ page }) => {
	await expect((await lines(page, CORNER)).nth(2)).toHaveText('Opened in 1978');
	const said = await lines(page, DJANGO, '2027-01-11T19:00');
	await expect(said.nth(2)).toHaveText('18 and over');
	await expect(page.getByText('May be 21')).toHaveCount(0);
});
test('a place says how we know it, and links to its own entry on the map', async ({ page }) => {
	const fetched = new Date(`${CITIES[0].asof}T00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
	// A node, a way and a relation, on a Thursday afternoon.
	for (const [id, type, map, ours] of [
		[WINNIES, 'node', 'its name, what kind of place it is, its street address, its hours, its happy hours, the youngest age it lets in, whether a wheelchair can get in, and its website.', 'such as “Open now”, is how we read the hours on the map.'],
		['w284634190', 'way', 'its hours, whether a wheelchair can get in, wifi, and its website.', '“Tonight is its late night” is worked out from those hours'],
		['r3606825', 'relation', 'that entry costs money', '“People have mentioned” is from those reviews too.']
	]) {
		await lines(page, id, '2027-01-14T14:00');
		const line = page.getByText('How we know this place');
		// By keyboard alone.
		await line.focus();
		await page.keyboard.press('Enter');
		const panel = page.locator('details', { has: line });
		for (const name of ['its entry on OpenStreetMap', 'correct the entry on OpenStreetMap']) await expect(panel.getByRole('link', { name })).toHaveAttribute('href', `https://www.openstreetmap.org/${type}/${id.slice(1)}`);
		await expect(panel).toContainText(`We fetched our copy on ${fetched}.`);
		await expect(panel).toContainText(map);
		await expect(panel).toContainText(ours);
		await expect(panel).toContainText('We cannot say when a correction would show here.');
		await expect(panel).not.toContainText('May be 21');
		expect(await fits(page)).toBe(true);
	}
});
test('a guess on the page is called a guess, and old hours are called old', async ({ page }) => {
	// Nobody has touched this bar's entry since 2019, and it gives no age.
	await lines(page, 'n6709864873', '2027-01-12T17:00');
	await page.getByText('How we know this place').click();
	const panel = page.locator('details', { has: page.getByText('How we know this place') });
	await expect(panel).toContainText('The map shows no check of those hours in two years, so we say how old they are and “probably”.');
	await expect(panel).toContainText('“May be 21 and over” is a guess, because the map does not say.');
});
