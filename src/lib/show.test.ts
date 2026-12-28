import assert from 'node:assert/strict';
import test from 'node:test';
import raw from './words.json' with { type: 'json' };
import { CALM, settle, type Words } from './mood.ts';
import { lean } from './read.ts';
import { SHOW } from './show.ts';
import { MOOD_LOOK } from './ui.ts';

test('the covers that the empty box shows are the ones the real reader gives', () => {
	assert.equal(SHOW.length, 2);
	for (const [wish, mood] of SHOW) { const now = lean(wish, raw as unknown as Words, []); assert.equal(settle(settle(CALM, now), now).mood, mood, wish); }
	assert.equal(new Set(SHOW.flatMap(([, m]) => [MOOD_LOOK[m].paint, MOOD_LOOK[m].drawing])).size, 4, 'and they do not look alike');
});
