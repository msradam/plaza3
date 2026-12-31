import { expect, test } from './page.ts';

/** The server as Amplify runs it, which has a model to ask: the stand-in in backend.ts, which clears rain and stops talk of a shop. */
const BUNDLED = process.env.BUNDLED ?? 'http://localhost:3000';
const TIME = String.raw`(?:under 1|[\d,]+) ms`;
/** Leaves a note at Think Coffee through the form and gives back the steps it shows. */
async function send(page: import('@playwright/test').Page, words: string) {
	await page.goto(`${BUNDLED}/?leave=new&place=n1853451181`);
	await expect(page.getByLabel(/Where around/)).toHaveValue(/^Think Coffee/);
	await page.getByLabel('What happened?', { exact: false }).fill(words);
	await page.locator('form button.pill', { hasText: 'Leave a note' }).click();
	return page.locator('.checked li');
}

test('a note that goes up shows how it was checked, with the time each step took', async ({ page }) => {
	const steps = await send(page, 'We sat a while and it rained.');
	await expect(page.getByText('Your note is public now.')).toBeVisible();
	await expect(page.getByText('How this was checked')).toBeVisible();
	await expect(steps).toHaveText(['Contact details looked for: none.', new RegExp(`^Kept where no visitor can see it: ${TIME}\\.$`), new RegExp(`^Marked so that it is read only once: ${TIME}\\.$`),
		new RegExp(`^Read by a safety model on Amazon Bedrock: ${TIME}\\. It said: clear\\.$`), new RegExp(`^Made public: ${TIME}\\.$`)]);
});
test('a note that is refused shows the same steps under the reason, and no more than the reason says', async ({ page }) => {
	const steps = await send(page, 'Two for one at my shop all week.');
	await expect(page.getByRole('alert')).toContainText('Your note was not put up. It reads as an ad.');
	await expect(steps).toHaveCount(5);
	await expect(steps.nth(3)).toHaveText(new RegExp(`^Read by a safety model on Amazon Bedrock: ${TIME}\\. It reads as an ad\\.$`));
	await expect(steps.nth(4)).toHaveText(new RegExp(`^Declined, and kept out of view: ${TIME}\\.$`));
	await expect(page.locator('.checked')).not.toContainText(/\bAD\b|reasoning|Nothing here/);
	// Changing the words takes the old answer away with its steps.
	await page.getByLabel('What happened?', { exact: false }).fill('We sat a while.');
	await expect(steps).toHaveCount(0);
});
test('a note our own word lists stop says that the model was not asked', async ({ page }) => {
	const steps = await send(page, 'My friend named Zed sat here while it rained.');
	await expect(page.getByRole('alert')).toContainText('It seems to be about a particular person.');
	await expect(steps.nth(3)).toHaveText('Before any model, our own word lists stopped it, so the safety model was not asked.');
	await expect(page.locator('.checked')).not.toContainText('Read by');
});
