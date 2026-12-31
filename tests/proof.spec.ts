import { expect, fits, test } from './page.ts';

/** The server as Amplify runs it, which knows the model's name. The stand-in in backend.ts answers from a real Postgres with every migration in it. */
const BUNDLED = process.env.BUNDLED ?? 'http://localhost:3000';
const ASK = 'Ask the database yourself';

test('About asks the database four things from the visitor’s own browser, and each rule answers as promised', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (r) => { const at = new URL(r.url()); if (at.pathname.startsWith('/rest/') && r.method() !== 'OPTIONS') sent.push(`${r.method()} ${at.host} ${at.pathname}${at.search} ${r.postData() ?? ''}`.trim()); });
	await page.goto(`${BUNDLED}/about`);
	const answers = page.locator('.asked [role=status]');
	await expect(answers.locator('p')).toHaveCount(0);
	await page.getByRole('button', { name: ASK }).click();
	await expect(answers).toHaveText(['Your browser got: HTTP 200. A list of one. As promised.', 'Your browser got: HTTP 200. An empty list. As promised.',
		'Your browser got: HTTP 401. The database says 42501: permission denied for table stories. As promised.', 'Your browser got: HTTP 401. The database says 42501: permission denied for table admins. As promised.']);
	// Straight to the database's own address, and not through the site.
	expect(sent).toEqual(['GET 127.0.0.1:9099 /rest/stories?select=id&status=eq.approved&limit=1', 'GET 127.0.0.1:9099 /rest/stories?select=id&status=neq.approved&limit=1',
		'POST 127.0.0.1:9099 /rest/stories {"place_id":"n1","moment":"other","body":"x","quote":"x"}', 'GET 127.0.0.1:9099 /rest/admins?select=user_id&limit=1']);
	await expect(page.locator('.broken')).toHaveCount(0);
	// What is printed names the request and never the key or the host.
	await expect(page.locator('.asked code').nth(0)).toHaveText('GET /rest/stories?select=id&status=eq.approved&limit=1');
	await expect(page.locator('.asked')).not.toContainText(/apikey|127\.0\.0\.1/);
	expect(await fits(page)).toBe(true);
});
test('a database that took the row, or showed a hidden note, is called out loudly', async ({ page }) => {
	const open = { 'access-control-allow-origin': '*' };
	await page.route('**/rest/stories**', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 201, headers: open, body: '' })
		: r.request().url().includes('neq.approved') ? r.fulfill({ status: 200, headers: open, json: [{ id: 'one' }] }) : r.fallback()));
	await page.goto(`${BUNDLED}/about`);
	await page.getByRole('button', { name: ASK }).click();
	await expect(page.locator('.broken')).toHaveText(['Your browser got: HTTP 200. A list of one. Something came back that a visitor must never see.', 'Your browser got: HTTP 201. The database took a row from a visitor. That must never happen.']);
});
test('with the database asleep the page says that nothing can be told, and blames no rule', async ({ page }) => {
	await page.route('**/rest/**', (r) => r.abort());
	await page.goto(`${BUNDLED}/about`);
	await page.getByRole('button', { name: ASK }).click();
	await expect(page.locator('.asked [role=status] p')).toHaveText(Array(4).fill(/^Your browser got: No answer\. The database did not answer just now/));
	await expect(page.locator('.broken')).toHaveCount(0);
});
test('without scripts About lists the same four with the answers to expect, and no button that does nothing', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	await page.goto(`${BUNDLED}/about`);
	await expect(page.getByRole('button', { name: ASK })).toBeHidden();
	await expect(page.getByText('Asking needs JavaScript.')).toBeVisible();
	await expect(page.locator('.asked li')).toHaveCount(4);
	await expect(page.locator('.asked li p:first-of-type')).toHaveText(['It should answer: HTTP 200 and a list. The list is empty when nobody has left a note yet.', 'It should answer: HTTP 200 and an empty list.',
		'It should answer: HTTP 401, and the database says 42501: permission denied for table stories.', 'It should answer: HTTP 401, and the database says 42501: permission denied for table admins.']);
	await expect(page.locator('.asked li').nth(2)).toContainText('revoke insert on public.stories from anon, authenticated;');
	await page.context().close();
});
