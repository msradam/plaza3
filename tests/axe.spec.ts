import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import type axe from 'axe-core';
import { expect, look, open, test } from './page.ts';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
// The site lets no script in from outside, and axe is one. Only this file is let past, and the other files run with the rule on.
test.use({ bypassCSP: true });
const PLACE = 'n3233791134', NOTE = '00000000-0000-4000-8000-000000000000';
/** Fails when axe finds something wrong with what is on the screen now. */
async function clean(page: Page) {
	// Sizes and colors are wrong halfway through an animation.
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
	await page.addScriptTag({ path: AXE });
	const { violations } = await page.evaluate(() => (window as unknown as { axe: typeof axe }).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}
for (const [name, path] of Object.entries({
	home: '/', 'a mood': '/?moment=playful_mood', card: `/?go=${PLACE}&try=game-1`, 'a plan': `/?go=${PLACE}&try=game-1&card=1`, 'a note as a card': `/?story=${NOTE}&do=1`, 'the note form': `/?leave=new&place=${PLACE}`,
	'nothing open': '/?go=none', note: `/?story=${NOTE}`, map: '/?view=map', 'near me': '/?view=near', 'a place for two': '/#meet=', saved: '/?view=saved', about: '/about', 'a plan with no connection': '/plan.html', 'another city': '/la'
})) test(`axe finds nothing wrong: ${name}`, async ({ page }) => {
	await page.goto(path);
	await page.waitForLoadState('load');
	if (name === 'another city') await page.locator('.cities summary').click();
	await expect(page.locator('h1').first()).toBeAttached();
	await page.waitForTimeout(name === 'map' ? 2000 : 500);
	await clean(page);
});
test('axe finds nothing wrong: the box while it types by itself', async ({ page }) => {
	await open(page);
	await expect(page.locator('form.wish .ghost')).toHaveText('Somewhere quiet, but not lonely');
	await clean(page);
});
test('axe finds nothing wrong: how a card was picked', async ({ page }) => {
	await open(page, '/?moment=playful_mood');
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	await look(page);
	await page.locator('summary', { hasText: 'How this was picked' }).click();
	await clean(page);
});
test('axe finds nothing wrong: three cards to pick from, and a draw dealt again', async ({ page }) => {
	await open(page);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	await look(page);
	await page.locator('summary', { hasText: 'How this was picked' }).click();
	await look(page);
	await page.getByRole('button', { name: 'Deal it again here' }).click();
	await expect(page.locator('details [role=status]')).toHaveText(/with the same counts\.$/);
	await clean(page);
	for (let i = 0; i < 3; i++) {
		const was = page.url();
		await page.getByRole('button', { name: 'Try another place' }).click();
		await expect(page).not.toHaveURL(was);
		await look(page);
	}
	await expect(page.getByRole('heading', { name: 'Three is plenty. Pick one.' })).toBeVisible();
	await clean(page);
});
test('axe finds nothing wrong: picking a time', async ({ page }) => {
	await open(page);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/[?&]go=/);
	await look(page);
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	await page.getByRole('button', { name: 'Another day' }).click();
	await page.locator('.times button').first().click();
	await clean(page);
});
