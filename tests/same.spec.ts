import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { CITIES, rootOf, visit } from '../src/lib/city.ts';
import type { Place } from '../src/lib/data.ts';
import { cityTime, openFor } from '../src/lib/opening.ts';
import { parts } from '../src/lib/server/png.ts';
import { deal } from '../src/lib/ui.ts';

test('two hundred cards say the same on the page, without scripts and in the shared picture', async ({ page, request, browserName }) => {
	test.skip(browserName !== 'chromium', 'nothing in it is up to the browser');
	test.setTimeout(180_000);
	let seed = 11, sights = 0;
	const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647, plain = (s: string) => s.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"').trim();
	const cards = CITIES.flatMap((city, i) => {
		const { slug } = city, path = rootOf(city);
		visit(slug);
		const { places } = JSON.parse(readFileSync(`static/places/${slug}.json`, 'utf8')) as { places: Place[] }, noon = new Date('2027-01-06T20:00:00Z');
		expect(cityTime(noon).minute).toBeGreaterThan(660);
		const open = places.filter((p) => (openFor(p.hours, noon) ?? 0) >= 45);
		return Array.from({ length: i < 4 ? 29 : 28 }, () => ({ path, ...deal(open, noon, { random })! }));
	});
	expect(cards.length).toBe(200);
	let at = '';
	for (const { path, place, name } of cards) {
		const query = `?go=${place.id}&try=${name}`, [html, drawn] = await Promise.all([request.get(path + query).then((r) => r.text()), request.get(`/card.png${query}`).then((r) => r.body())]);
		const bare = plain(/<h1[^>]*data-focus[^>]*>([^<]*)/.exec(html.replace(/<!--.*?-->/gs, ''))![1]);
		expect(bare.length, query).toBeGreaterThan(10);
		expect(parts(drawn).iTXt.toString().split('\0').at(-1), query).toBe(bare);
		if (at !== path) { await page.goto(path); at = path; }
		// A link in the page, so that the browser makes the card itself.
		await expect(async () => {
			await page.evaluate((to) => { const a = document.createElement('a'); a.href = to; document.querySelector('main')!.append(a); a.click(); a.remove(); }, path + query);
			await expect(page.locator('main h1')).toHaveText(bare, { timeout: 2000 });
		}).toPass({ timeout: 20_000 });
		if (name.startsWith('near-')) { sights++; await expect(page.locator('main')).not.toContainText('Before or after'); await expect(page.locator('main .spot a')).toHaveAttribute('href', /google\.com\/maps\/search/); }
	}
	expect(sights).toBeGreaterThan(30);
});
