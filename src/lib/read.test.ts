import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read } from './read.ts';

test('quotes the writer exactly and declines when unsure', () => {
	const body = 'I moved here in May. The guy at the counter remembered my exam and asked how it went! Good bagels too.';
	const r = read(body);
	assert.equal(r?.moment, 'reciprocity');
	assert.ok(r && body.includes(r.quote) && !r.quote.includes('bagels'));
	assert.equal(read('The coffee is fine and the bathroom is clean.'), null);
	assert.equal(read('Nobody there ever remembers me.')?.moment, undefined);
	assert.equal(read('We laughed')?.quote, 'We laughed');
});
