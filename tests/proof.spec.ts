import { asks, POLICY, RULES, WORDS } from '../src/lib/server/look.ts';
import { expect, fits, test } from './page.ts';

/** The server as Amplify runs it, which knows the model's name. The stand-in in backend.ts answers from a real Postgres with every migration in it. */
const BUNDLED = process.env.BUNDLED ?? 'http://localhost:3000';
const ASK = 'Ask the database yourself';

test('About asks the database five things from the visitor’s own browser, and each rule answers as promised', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (r) => { const at = new URL(r.url()); if (at.pathname.startsWith('/rest/') && r.method() !== 'OPTIONS') sent.push(`${r.method()} ${at.host} ${at.pathname}${at.search} ${r.postData() ?? ''}`.trim()); });
	await page.goto(`${BUNDLED}/about`);
	const did = page.locator('.asked .did');
	await expect(did).toHaveCount(0);
	await page.getByRole('button', { name: ASK }).click();
	// What the database did, and what it said, are read from its own answers.
	await expect(did).toHaveText(['Answered with 1 row', 'Answered with an empty list', 'Refused', 'Refused', 'Refused']);
	await expect(page.locator('.asked .heard')).toHaveText(['HTTP 200', 'HTTP 200', 'HTTP 401, code 42501: permission denied for table stories', 'HTTP 401, code 42501: permission denied for table admins', 'HTTP 401, code 42501: Not allowed']);
	await expect(page.locator('.tally')).toHaveText('5 of 5 answered as promised.');
	// Straight to the database's own address, and not through the site.
	expect(sent).toEqual(['GET 127.0.0.1:9099 /rest/stories?select=id&status=eq.approved&limit=1', 'GET 127.0.0.1:9099 /rest/stories?select=id&status=neq.approved&limit=1',
		'POST 127.0.0.1:9099 /rest/stories {"place_id":"n1","moment":"other","body":"x","quote":"x"}', 'GET 127.0.0.1:9099 /rest/admins?select=user_id&limit=1',
		'POST 127.0.0.1:9099 /rest/rpc/leave_entry {"gate":"","visitors":["",""],"kind":"story","entry":{}}']);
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
	await expect(page.locator('.broken')).toHaveText(['Something came back that a visitor must never see.', 'The database took a row from a visitor. That must never happen.']);
	await expect(page.locator('.tally')).toHaveText('2 of 5 did not answer as promised. 3 of 5 answered as promised.');
});
test('with the database asleep the page says that nothing can be told, and blames no rule', async ({ page }) => {
	await page.route('**/rest/**', (r) => r.abort());
	await page.goto(`${BUNDLED}/about`);
	await page.getByRole('button', { name: ASK }).click();
	await expect(page.locator('.asked .did')).toHaveText(Array(5).fill('Did not answer'));
	await expect(page.locator('.tally')).toHaveText(/^The database did not answer just now/);
	await expect(page.locator('.broken')).toHaveCount(0);
});
test('without scripts About lists the same five with the answers to expect, and no button that does nothing', async ({ browser }) => {
	const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
	// The styles are files, which Amplify's CDN serves. Here the preview has them.
	await page.route(`${BUNDLED}/_app/**`, (r) => r.continue({ url: r.request().url().replace(BUNDLED, 'http://localhost:4317') }));
	await page.goto(`${BUNDLED}/about`);
	await expect(page.getByRole('button', { name: ASK })).toBeHidden();
	await expect(page.getByText('Asking needs JavaScript.')).toBeVisible();
	await expect(page.locator('.asked li')).toHaveCount(5);
	await expect(page.locator('.asked li p:first-of-type')).toHaveText(['It should answer: HTTP 200 and a list. The list is empty when nobody has left a note yet.', 'It should answer: HTTP 200 and an empty list.',
		'It should answer: HTTP 401, and the database says 42501: permission denied for table stories.', 'It should answer: HTTP 401, and the database says 42501: permission denied for table admins.', 'It should answer: HTTP 401, and the database says 42501: Not allowed.']);
	await expect(page.locator('.asked li').nth(2)).toContainText('revoke insert on public.stories from anon, authenticated;');
	await page.context().close();
});

test('About prints the rules the safety model is given, word for word, with their code and the exact request', async ({ page }) => {
	await page.goto(`${BUNDLED}/about`);
	const rules = page.locator('#rules ~ pre').first();
	expect(await rules.textContent()).toBe(POLICY);
	await expect(page.getByText('The model is a-model, an open model that Amazon Bedrock runs.')).toBeVisible();
	// Anybody can work the code out from what the page shows.
	const code = await rules.evaluate(async (pre) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pre.textContent!)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 8));
	expect(code).toBe(RULES);
	await expect(page.locator('#rules ~ p b').first()).toHaveText(code);
	await page.getByText('The exact request for one note').click();
	expect(await page.locator('details pre').textContent()).toBe(asks('a-model', WORDS));
	await expect(page.getByText(`put your own words where it says ${WORDS}`)).toBeVisible();
	expect(await fits(page)).toBe(true);
});
test('a receipt names the rules by the code About shows, and the note is kept with it', async ({ page, request }) => {
	const kept = async (): Promise<(string | null)[]> => (await request.get('http://127.0.0.1:9099/rules')).json();
	const leave = async (words: string) => {
		await page.goto(`${BUNDLED}/?leave=new&place=n1853451181`);
		await expect(page.getByLabel(/Where around/)).toHaveValue(/^Think Coffee/);
		await page.getByLabel('What happened?', { exact: false }).fill(words);
		await page.locator('form button.pill', { hasText: 'Leave a note' }).click();
	};
	await leave('We sat a while and it rained.');
	await expect(page.getByText('Your note is public now.')).toBeVisible();
	await expect(page.locator('.checked li').nth(4)).toHaveText(`The rules it was given have the code ${RULES}, and the model is a-model.Read the rules`);
	expect((await kept()).at(-1)).toBe(`${RULES} a-model`);
	expect(await fits(page)).toBe(true);
	// Our own word lists stopped this one, so no model's rules are named on the receipt or kept with the note.
	await leave('My friend named Zed sat here while it rained.');
	await expect(page.getByRole('alert')).toContainText('It seems to be about a particular person.');
	await expect(page.locator('.checked')).not.toContainText('rules');
	expect((await kept()).at(-1)).toBeNull();
	await leave('We sat a while longer and it rained.');
	await page.getByRole('link', { name: 'Read the rules' }).click();
	await expect(page).toHaveURL(/\/about#rules$/);
	await expect(page.getByRole('heading', { name: 'What the safety model is told' })).toBeInViewport();
});
