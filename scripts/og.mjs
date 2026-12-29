// Draws static/og.png, the picture a shared link shows. Needs Playwright and the dev server: node scripts/og.mjs http://localhost:5173
import { chromium } from 'playwright';
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await p.goto(process.argv[2]); await p.waitForLoadState('networkidle');
await p.addStyleTag({ content: `body > div > :not(main), main > :not(.hero), .also, .wish > :not(.art) { display: none !important }
main.home { padding: 0 !important } .hero { height: 630px; gap: 0 !important; grid-template-columns: 1fr 460px !important } .hello { padding: 0 0 0 64px } .hello h1 { font-size: 84px !important }
.line { font-size: 25px !important; max-width: 20em !important } .wish { display: block !important; border-radius: 0 !important; min-height: 0 !important; height: 630px; padding: 0 !important; position: relative } .wish .art { position: absolute !important; inset: 150px 10px }` });
await p.evaluate(() => { const m = document.createElement('div'); m.innerHTML = 'plaza<sup style="font-size:.62em;line-height:0;vertical-align:.62em;margin-left:.06em">3</sup>'; m.style.cssText = 'font-size:44px;font-weight:800;letter-spacing:-.03em'; document.querySelector('.hello').prepend(m);
	const l = document.querySelector('.line'); l.textContent = l.textContent.replace('around City: New York', 'in seven cities'); }); // One picture for all of them.
await p.waitForTimeout(400); await p.screenshot({ path: process.argv[3] ?? 'static/og.png' }); await b.close();
