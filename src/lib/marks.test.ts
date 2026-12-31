import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Kind } from './data.ts';
import { markOf, swing } from './marks.ts';
import { KINDS, PAINT } from './ui.ts';

test('every kind has a sign of its own on every paint, and a quiet one for when it is closed', () => {
	const names = (Object.keys(KINDS) as Kind[]).flatMap((kind) => [...PAINT, null].map((paint) => markOf(kind, paint)));
	assert.equal(new Set(names).size, 9 * 7);
	assert.equal(markOf('cafe', null), 'mark-cafe-shut');
	assert.equal(markOf('bar', PAINT[0]), `mark-bar-${PAINT[0]}`);
});

test('a turn sets off slowly, is half way round at half time and ends where it began', () => {
	assert.equal(swing(0), 0);
	assert.ok(Math.abs(swing(0.5) - 0.5) < 1e-9);
	assert.equal(swing(1), 1);
	// A tenth of the time in, it has not come a tenth of the way.
	assert.ok(swing(0.1) < 0.03);
	for (let t = 0; t < 1; t += 0.01) assert.ok(swing(t + 0.01) > swing(t), `still going forward at ${t}`);
	// Time before the start and after the end leaves it where it is.
	assert.equal(swing(-1), 0);
	assert.equal(swing(3), 1);
});
