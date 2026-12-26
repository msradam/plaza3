import { createRequire } from 'node:module';
import type axe from 'axe-core';
import { expect, test } from './page.ts';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const PLACE = 'n3233791134', NOTE = '00000000-0000-4000-8000-000000000000';
for (const [name, path] of Object.entries({
	home: '/', 'a mood': '/?moment=playful_mood', card: `/?go=${PLACE}&try=game-1`, 'a plan': `/?go=${PLACE}&try=game-1&card=1`, 'a note as a card': `/?story=${NOTE}&do=1`, 'the note form': `/?leave=new&place=${PLACE}`,
	'nothing open': '/?go=none', note: `/?story=${NOTE}`, map: '/?view=map', 'near me': '/?view=near', saved: '/?view=saved', about: '/about', 'a plan with no connection': '/plan.html', 'another city': '/la'
})) test(`axe finds nothing wrong: ${name}`, async ({ page }) => {
	await page.goto(path);
	await page.waitForLoadState('load');
	if (name === 'another city') await page.locator('.cities summary').click();
	await expect(page.locator('h1').first()).toBeAttached();
	await page.waitForTimeout(name === 'map' ? 2000 : 500);
	// Sizes and colors are wrong halfway through an animation.
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
	await page.addScriptTag({ path: AXE });
	const { violations } = await page.evaluate(() => (window as unknown as { axe: typeof axe }).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
});
