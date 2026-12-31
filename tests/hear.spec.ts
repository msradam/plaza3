import words from '../src/lib/words.json' with { type: 'json' };
import list from '../src/lib/neighbors.json' with { type: 'json' };
import { MOMENTS } from '../src/lib/moments.ts';
import type { Words } from '../src/lib/mood.ts';
import { strongest } from '../src/lib/read.ts';
import { BOX, expect, fits, open, test } from './page.ts';

const model = { ...(words as unknown as Words), near: list.near as Record<string, string> };
/** The first word of the table that is read as a mood word, and what the panel should say of it. No word is picked by hand. */
const word = Object.keys(model.near).find((w) => strongest(w, model)[0]?.as)!, [pull] = strongest(word, model);
const said = (p: typeof pull) => `${p.toward ? 'toward' : 'away from'} ${MOMENTS[p.mood].wants}`;

test('a word the model never learned is read as its neighbor, the panel says so, and the table comes only once somebody types', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	const scripts = new Map<string, Promise<string>>();
	page.on('response', (r) => { if (new URL(r.url()).pathname.endsWith('.js')) scripts.set(r.url(), r.text().catch(() => '')); });
	const table = async () => (await Promise.all([...scripts.values()])).filter((s) => s.includes(`"${word}":"${pull.as}"`)).length;
	await open(page);
	await page.waitForLoadState('networkidle');
	expect(await table()).toBe(0);

	const box = page.getByLabel(BOX), how = page.locator('form.wish details');
	await box.fill(word);
	await how.locator('summary').click();
	await expect(how.locator('.pulls li')).toHaveText([`${word}, read as ${pull.as}, ${said(pull)}`]);
	await expect(how).toContainText('A word the word model never learned is read as the nearest one it knows, going by how reviews use both.');
	expect(await table()).toBe(1);
	// The weight shown is the neighbor's own.
	await box.fill(pull.as!);
	await expect(how.locator('.pulls li')).toHaveText([`${pull.as} ${said(pull)}`]);
	await expect(how).not.toContainText('never learned');
	// A word outside the list and the table is still ignored.
	await box.fill('qwxz zzzk');
	await expect(how).toContainText('No word here says a mood to the word model.');
	expect(await fits(page)).toBe(true);
	expect(sent.filter((s) => s.includes(word) || /qwxz/.test(s))).toEqual([]);
});
