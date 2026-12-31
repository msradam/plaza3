import type { Page } from '@playwright/test';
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
