import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Kind } from './data.ts';
import { markOf } from './marks.ts';
import { KINDS, PAINT } from './ui.ts';

test('every kind has a sign of its own on every paint, and a quiet one for when it is closed', () => {
	const names = (Object.keys(KINDS) as Kind[]).flatMap((kind) => [...PAINT, null].map((paint) => markOf(kind, paint)));
	assert.equal(new Set(names).size, 9 * 7);
	assert.equal(markOf('cafe', null), 'mark-cafe-shut');
	assert.equal(markOf('bar', PAINT[0]), `mark-bar-${PAINT[0]}`);
});
