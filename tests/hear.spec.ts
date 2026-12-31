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

type Told = { pack: string; fails?: string; old?: boolean };
/** Puts a stand-in where the browser's recognizer is. It writes down every question and what was set when `start` was called, and hears only what a test hands it. */
const standIn = (page: import('@playwright/test').Page, told: Told) => page.addInitScript((told: Told) => {
	// The page asks no browser that a test program drives, so the stand-in says that nobody does.
	Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
	const log: unknown[][] = [], w = window as unknown as Record<string, unknown>;
	class Ear {
		#here = false; lang = ''; onresult: unknown = null; onerror: ((e: { error: string }) => void) | null = null; onend: (() => void) | null = null;
		get processLocally() { return this.#here; }
		set processLocally(yes: boolean) { this.#here = yes; }
		start() {
			log.push(['start', this.#here, this.lang]);
			if (told.fails === 'throws') throw new DOMException('no', 'NotAllowedError');
			w.ear = this;
			if (told.fails) queueMicrotask(() => this.onerror?.({ error: told.fails! }));
		}
		stop() { log.push(['stop']); this.onend?.(); }
		abort() { log.push(['abort']); this.onend?.(); }
		static available = async (ask: unknown) => { log.push(['available', ask]); return told.pack; };
		static install = async (ask: unknown) => { log.push(['install', ask]); return true; };
	}
	/** As browsers had it before: no question to ask, no switch, and the sound goes to a service. */
	class Old { start() { log.push(['start', 'old']); } }
	Object.assign(w, { heard: log, SpeechRecognition: told.old ? Old : Ear, webkitSpeechRecognition: told.old ? Old : Ear });
}, told);
const log = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { heard: unknown[][] }).heard);
const HERE = { langs: ['en-US'], processLocally: true }, CANNOT = 'This browser could not listen on this device. You can type instead.';

test('said out loud, it is heard on this device, lands in the box as if typed, and no request carries it', async ({ page, browserName }) => {
	const sent: string[] = [];
	page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`));
	await standIn(page, { pack: 'available' });
	await open(page);
	const box = page.getByLabel(BOX), mic = page.getByRole('button', { name: 'Say it out loud' }), line = page.locator('form.wish .echo');
	// Nothing of it is there until the box is used.
	await expect(mic).toHaveCount(0);
	expect(await log(page)).toEqual([]);
	await box.focus();
	await expect(mic).toHaveAttribute('aria-pressed', 'false');
	expect(await log(page)).toEqual([['available', HERE]]);

	// By keyboard: it is the next stop after the box, it shows a ring, and a press starts it on the device and nowhere else.
	// Safari keeps plain Tab for fields, as its own setting has it.
	await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
	await expect(mic).toBeFocused();
	await expect(mic).toHaveCSS('outline-style', 'solid');
	await expect(mic).toHaveCSS('outline-width', '3px');
	expect((await mic.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await page.keyboard.press('Enter');
	await expect(mic).toHaveAttribute('aria-pressed', 'true');
	await expect(line).toHaveText('Listening on this device.');
	expect((await log(page)).at(-1)).toEqual(['start', true, 'en-US']);
	await expect(page).not.toHaveURL(/[?&]go=/);

	await page.evaluate(() => { const ear = (window as unknown as { ear: { onresult: (e: unknown) => void; onend: () => void } }).ear; ear.onresult({ results: [[{ transcript: 'zebra quiet corner to read alone' }]] }); ear.onend(); });
	await expect(box).toHaveValue('zebra quiet corner to read alone');
	await expect(mic).toHaveAttribute('aria-pressed', 'false');
	await expect(line).not.toContainText('Listening');
	await expect(page.locator('form.wish .mood > p')).toHaveText('Sounds like Take a break');
	const how = page.locator('form.wish details');
	await how.locator('summary').click();
	await expect(how.locator('.pulls li').first()).toHaveText('quiet toward Take a break');
	await expect(how).toContainText('Heard on this device.');
	await expect(how).toContainText('Nothing you typed in this box was sent anywhere.');
	// Typed over, it was not heard any more.
	await box.fill('a calm place to think');
	await expect(how).toContainText('It settled on');
	await expect(how).not.toContainText('Heard on this device.');

	// A second press stops it, and so does Escape.
	await mic.click();
	await expect(mic).toHaveAttribute('aria-pressed', 'true');
	await mic.click();
	await expect(mic).toHaveAttribute('aria-pressed', 'false');
	expect((await log(page)).at(-1)).toEqual(['stop']);
	await mic.click();
	await expect(mic).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('Escape');
	await expect(mic).toHaveAttribute('aria-pressed', 'false');
	expect((await log(page)).at(-1)).toEqual(['abort']);
	await expect(line).not.toContainText('Listening');

	// Every start had the switch on, and every question asked for this device only.
	const all = await log(page);
	expect(all.filter(([what]) => what === 'start')).toEqual([['start', true, 'en-US'], ['start', true, 'en-US'], ['start', true, 'en-US']]);
	expect(all.filter(([what]) => what === 'available' || what === 'install')).toEqual([['available', HERE]]);
	expect(await fits(page)).toBe(true);
	expect(sent.length).toBeGreaterThan(5);
	expect(sent.filter((s) => /zebra|quiet corner|read alone|calm place/i.test(s))).toEqual([]);
});
for (const told of [{ pack: 'unavailable' }, { pack: 'available', old: true }] as Told[]) test(`there is no button when the browser ${told.old ? 'has only the old recognizer' : 'says it cannot hear on the device'}`, async ({ page }) => {
	await standIn(page, told);
	await open(page);
	const box = page.getByLabel(BOX);
	await box.pressSequentially('quiet corner');
	// The panel comes by the same door as the button, so once it is here the button has had its turn.
	await expect(page.locator('form.wish details')).toBeVisible();
	await expect.poll(() => log(page)).toEqual(told.old ? [] : [['available', HERE]]);
	await expect(page.locator('form.wish button[aria-pressed]')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /say it/i })).toHaveCount(0);
});
for (const fails of ['throws', 'service-not-allowed', 'language-not-supported']) test(`a recognizer that ${fails === 'throws' ? 'throws' : `reports ${fails}`} gets a plain sentence and is never tried without the switch`, async ({ page }) => {
	await standIn(page, { pack: 'available', fails });
	await open(page);
	await page.getByLabel(BOX).focus();
	const mic = page.getByRole('button', { name: 'Say it out loud' });
	await mic.click();
	await expect(page.locator('form.wish .echo')).toHaveText(CANNOT);
	await expect(mic).toHaveAttribute('aria-pressed', 'false');
	// One press, one try. Nothing started by itself, and nothing started without the switch.
	expect((await log(page)).filter(([what]) => what === 'start')).toEqual([['start', true, 'en-US']]);
	await mic.click();
	await expect(page.locator('form.wish .echo')).toHaveText(CANNOT);
	// The sentence goes once they type.
	await page.getByLabel(BOX).pressSequentially('quiet');
	await expect(page.locator('form.wish .echo')).not.toContainText('could not listen');
	const all = await log(page);
	expect(all.filter(([what]) => what === 'start')).toEqual([['start', true, 'en-US'], ['start', true, 'en-US']]);
	expect(all.filter(([what]) => what === 'available' || what === 'install').every(([, ask]) => (ask as typeof HERE).processLocally === true)).toBe(true);
	expect(await fits(page)).toBe(true);
});
test('what the browser still has to fetch is asked for on a press, for this device only, before it listens', async ({ page }) => {
	await standIn(page, { pack: 'downloadable' });
	await open(page);
	await page.getByLabel(BOX).focus();
	const mic = page.getByRole('button', { name: 'Say it out loud' });
	await mic.click();
	await expect(mic).toHaveAttribute('aria-pressed', 'true');
	expect(await log(page)).toEqual([['available', HERE], ['install', HERE], ['start', true, 'en-US']]);
});
test('the real browser is never asked while a test program drives it', async ({ page }) => {
	await open(page);
	await page.getByLabel(BOX).pressSequentially('quiet corner');
	await expect(page.locator('form.wish details')).toBeVisible();
	await expect(page.locator('form.wish button[aria-pressed]')).toHaveCount(0);
});
