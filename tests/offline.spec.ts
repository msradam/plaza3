import { expect, look, open, test } from './page.ts';

const ready = (page: import('@playwright/test').Page) => page.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50)); });
test('a plan opens with the network cut, and nothing else is kept', async ({ page, context }) => {
	await open(page);
	await ready(page);
	await page.locator('form.wish button.pill:not(.white)').click();
	await page.waitForURL(/go=/);
	const what = await page.locator('.card h1').innerText(), where = await page.locator('.step h2').innerText();
	await look(page);
	await page.getByRole('link', { name: 'Take this with me' }).click();
	await page.waitForURL(/card=1/);
	const kept = await page.evaluate(async () => { const out: [string, number][] = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) out.push([new URL(r.url).pathname, (await (await c.match(r))!.blob()).size]); } return out; });
	expect(kept.map((k) => k[0]).sort()).toEqual(['/plan-letters.woff2', '/plan.html']);
	expect(kept.reduce((n, k) => n + k[1], 0)).toBeLessThan(150_000);
	await context.setOffline(true);
	await page.reload();
	await expect(page.getByText('There is no connection right now.')).toBeVisible();
	await expect(page.getByRole('listitem')).toContainText(where);
	await expect(page.getByRole('listitem')).toContainText(what);
	// Words from a note stay off this page, since the note may be gone.
	await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('third-plaza:plans')!); p[0].story = 'x'; localStorage.setItem('third-plaza:plans', JSON.stringify(p)); });
	await page.reload();
	await expect(page.getByRole('listitem')).toContainText('Something from a note');
	await expect(page.getByRole('listitem')).not.toContainText(what);
	await context.setOffline(false);
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(page.locator('.step h2')).toHaveText(where);
});
for (const status of [401, 500]) test(`an answer of ${status} never brings out the plan`, async ({ page, context }) => {
	await open(page);
	await ready(page);
	await context.route('**/about', (r) => r.fulfill({ status, body: 'The server said no.' }));
	await page.goto('/about');
	await expect(page.getByText('The server said no.')).toBeVisible();
	await expect(page.getByText('There is no connection')).toHaveCount(0);
});
