import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('nothing we wrote for a visitor has a long dash in it', () => {
	const ours = [...readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.(?:ts|svelte|html)$/.test(f)).map((f) => `src/${f}`), 'static/plan.html', 'static/site.webmanifest', 'README.md'];
	assert.ok(ours.length > 40);
	for (const f of ours) assert.doesNotMatch(readFileSync(f, 'utf8'), /[\u2013\u2014]|&[mn]dash;|&#(?:8211|8212|x201[34]);/i, f);
});
