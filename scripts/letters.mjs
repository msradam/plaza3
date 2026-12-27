// Draws src/lib/server/letters.json, the letters that src/lib/server/picture.ts writes with. Needs Playwright: node scripts/letters.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { chromium } from '@playwright/test';
const SIZES = [[76, 800], [56, 800], [40, 800], [28, 600]];
const font = (part) => `data:font/woff2;base64,${readFileSync(`node_modules/@fontsource-variable/gabarito/files/gabarito-${part}-wght-normal.woff2`, 'base64')}`;
// Every Latin letter in the open place data, and all of plain ASCII. Others are written without their marks, or left out.
const used = readdirSync('static/places').map((f) => readFileSync(`static/places/${f}`, 'utf8')).join('').normalize('NFC');
const letters = [...new Set([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...'‘’“”…éáíóúñüöäçèàâêîôû', ...used])].filter((c) => /[\x20-\x7e\u00a1-\u017f‘’“”…]/.test(c)).sort();
const b = await chromium.launch(), p = await b.newPage();
const drawn = await p.evaluate(async ({ files, letters, SIZES }) => {
	for (const f of files) document.fonts.add(await new FontFace('G', `url(${f})`, { weight: '400 900' }).load());
	const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
	c.width = c.height = 200;
	return SIZES.map(([size, weight]) => letters.map((letter) => {
		x.font = `${weight} ${size}px G`;
		const m = x.measureText(letter), left = Math.floor(-m.actualBoundingBoxLeft) - 1, top = Math.floor(-m.actualBoundingBoxAscent) - 1;
		const w = letter === ' ' ? 0 : Math.ceil(m.actualBoundingBoxRight) + 1 - left, h = w && Math.ceil(m.actualBoundingBoxDescent) + 1 - top;
		x.clearRect(0, 0, 200, 200); x.fillText(letter, -left, -top);
		return { letter, box: [+m.width.toFixed(2), left, top, w, h], ink: w ? [...x.getImageData(0, 0, w, h).data].filter((_, i) => i % 4 === 3) : [] };
	}));
}, { files: [font('latin-ext'), font('latin')], letters, SIZES });
await b.close();
let at = 0;
const sizes = Object.fromEntries(drawn.map((all, i) => [SIZES[i][0], Object.fromEntries(all.map(({ letter, box, ink }) => { const from = at; at += ink.length; return [letter, [...box, from]]; }))]));
// Sixteen shades are plenty, and pack far smaller.
const ink = deflateSync(Buffer.from(drawn.flat().flatMap((d) => d.ink.map((v) => Math.round(v / 17) * 17))), { level: 9 }).toString('base64');
writeFileSync('src/lib/server/letters.json', JSON.stringify({ sizes, ink }));
console.log(letters.length, 'letters', letters.join(''), Math.round(ink.length / 1024), 'KB of ink');
