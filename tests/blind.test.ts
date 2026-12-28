import assert from 'node:assert/strict';
import test from 'node:test';
import { key, pairs, sheet } from '../scripts/blind.ts';

test('the blind sheet has sixty fair pairs and no hint', () => {
	const all = pairs(1), paper = sheet(all), left = all.filter((p) => p.pick === 'A').length;
	assert.equal(all.length, 60);
	assert.ok(left > 20 && left < 40, String(left));
	for (const { a, b } of all) assert.ok(a.kind === b.kind && a.id !== b.id);
	assert.equal(new Set(all.flatMap(({ a, b }) => [a.name, b.name])).size, 120);
	assert.equal(paper.match(/Which would you rather go to for this\?/g)!.length, 60);
	assert.equal(key(all).match(/^\d+\. [AB]$/gm)!.length, 60);
	assert.doesNotMatch(paper, /best|random|chance|model|guess|suit|score|key|\b(?:pick|mood)\b/i);
	assert.deepEqual(pairs(1), all, 'the same seed gives the same sheet, so the key still fits');
	// The rule: 37 or more of 60 by chance alone.
	let p = 0;
	for (let k = 37; k <= 60; k++) { let c = 1; for (let i = 0; i < k; i++) c = (c * (60 - i)) / (i + 1); p += c / 2 ** 60; }
	assert.ok(p > 0.04 && p < 0.05, String(p));
});
