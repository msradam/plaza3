import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HELD } from '../person.ts';
import { firstLook, POLICY, read, type Found } from './look.ts';

const said = (text: string, stopReason = 'end_turn') => read({ stopReason, output: { message: { role: 'assistant', content: [{ reasoningContent: { reasoningText: { text: 'CLEAR' } } }, { text }] } } } as Parameters<typeof read>[0]);
test('only the one word clears a note', () => {
	assert.equal(said('CLEAR'), 'clear');
	assert.equal(said(' Person\n'), 'person');
	for (const odd of ['', 'CLEAR.', 'CLEAR PERSON', 'It is CLEAR', 'toString', 'asked', '0']) assert.equal(said(odd), null, odd);
	assert.equal(said('CLEAR', 'max_tokens'), null, 'cut short');
	assert.equal(read({ stopReason: 'end_turn', output: undefined }), null);
});
test('the rules offer every answer the site knows, first and last', () => {
	assert.equal(POLICY.split('CLEAR, PERSON, INSULT, CLAIM, SEXUAL, AD or UNSURE').length, 3);
	assert.deepEqual(Object.keys(HELD), ['person', 'insult', 'claim', 'sexual', 'ad', 'unsure']);
});
test('a note is public only after a clear answer that was kept', async (t) => {
	t.mock.method(console, 'error', () => {});
	const run = async (words: unknown, answer: Found | null | Error, { kept = true as unknown, ms = 7000 } = {}) => {
		const did: string[] = [];
		const open = await firstLook('id', 'Think Coffee', Date.now() + ms,
			async (name, args) => { did.push(name === 'ask_about' ? 'asked' : (args as { verdict: string }).verdict); if (words instanceof Error) throw words; return name === 'ask_about' ? words : kept; },
			async () => { did.push('model'); if (answer instanceof Error) throw answer; return answer; });
		return [open, ...did];
	};
	const plain = 'we laughed at Think Coffee all night.';
	assert.deepEqual(await run(plain, 'clear'), [true, 'asked', 'model', 'clear']);
	assert.deepEqual(await run(plain, 'insult', { kept: false }), [false, 'asked', 'model', 'insult']);
	assert.deepEqual(await run(plain, 'clear', { kept: false }), [false, 'asked', 'model', 'clear'], 'somebody asked us to remove it');
	assert.deepEqual(await run(plain, null), [false, 'asked', 'model']);
	assert.deepEqual(await run(plain, new Error('slow')), [false, 'asked', 'model']);
	assert.deepEqual(await run(null, 'clear'), [false, 'asked'], 'a note is asked about once');
	assert.deepEqual(await run(new Error('down'), 'clear'), [false, 'asked']);
	assert.deepEqual(await run(plain, 'clear', { ms: 2000 }), [false], 'too late to ask');
	assert.deepEqual(await run('my friend named Zed was there.', 'clear', { kept: false }), [false, 'asked', 'person'], 'our own lists cannot be overruled');
	assert.deepEqual(await run('he hits me and I came here.', 'clear', { kept: false }), [false, 'asked', 'unsure']);
});
