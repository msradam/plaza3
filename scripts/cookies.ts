// Says which cookies a visitor's browser holds after opening the site, and whether two separate browsers get the same value.
// node scripts/cookies.ts [address]
import { chromium } from '@playwright/test';

const site = process.argv[2] ?? 'https://third-plaza.amplify.app';
const browser = await chromium.launch(), seen: string[] = [];
for (let n = 0; n < 2; n++) {
	const visitor = await browser.newContext(), page = await visitor.newPage();
	for (const path of ['/', '/about']) await page.goto(site + path, { waitUntil: 'networkidle' });
	const cookies = await visitor.cookies();
	if (!n) console.log(`${site} set ${cookies.length} ${cookies.length === 1 ? 'cookie' : 'cookies'} on a visit to / and /about.`);
	if (!n) for (const c of cookies) console.log(`${c.name}: ${c.value.length} characters, ${c.httpOnly ? 'HttpOnly' : 'readable by scripts'}, ${c.secure ? 'Secure' : 'not Secure'}, SameSite ${c.sameSite}, gone after ${Math.round((c.expires - Date.now() / 1000) / 3600)} hours.`);
	seen.push(cookies.map((c) => `${c.name}=${c.value}`).join('; '));
	await visitor.close();
}
// The same value for two strangers names something about the site, and nothing about either of them.
console.log(seen[0] === seen[1] ? 'A second, separate browser got the same value, so it does not tell visitors apart.' : 'A second, separate browser got another value.');
await browser.close();
