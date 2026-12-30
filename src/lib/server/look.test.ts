import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HELD } from '../person.ts';
import { firstLook, POLICY, read, type Found } from './look.ts';

const said = (content: string | null, finish_reason = 'stop') => read({ choices: [{ finish_reason, message: { content, reasoning: 'CLEAR' } as { content: string | null } }] });
test('only the one word clears a note', () => {
	assert.equal(said('CLEAR'), 'clear');
	assert.equal(said(' Person\n'), 'person');
	for (const odd of ['', 'CLEAR.', 'CLEAR PERSON', 'It is CLEAR', 'toString', 'asked', '0']) assert.equal(said(odd), null, odd);
	assert.equal(said('CLEAR', 'length'), null, 'cut short');
	for (const empty of [null, {}, { choices: [] }]) assert.equal(read(empty), null);
	assert.equal(said(null), null, 'reasoning alone is no answer');
});
test('the rules offer every answer the site knows, first and last', () => {
	assert.equal(POLICY.split('CLEAR, PERSON, INSULT, CLAIM, SEXUAL, AD or UNSURE').length, 3);
	assert.deepEqual(Object.keys(HELD), ['person', 'insult', 'claim', 'sexual', 'ad', 'unsure']);
});
test('a note is public only after a clear answer that was kept, and is told what stopped it', async (t) => {
	t.mock.method(console, 'error', () => {});
	const run = async (words: unknown, answer: Found | null | Error, { kept = true as unknown, was = null as unknown, ms = 7000 } = {}) => {
		const did: string[] = [];
		const said = await firstLook('id', 'Think Coffee', Date.now() + ms,
			async (name, args) => { did.push(name === 'ask_about' ? 'asked' : name === 'look_of' ? 'looked up' : (args as { verdict: string }).verdict); if (words instanceof Error) throw words; return name === 'ask_about' ? words : name === 'look_of' ? was : kept; },
			async () => { did.push('model'); if (answer instanceof Error) throw answer; return answer; });
		return [said, ...did];
	};
	const plain = 'we laughed at Think Coffee all night.';
	assert.deepEqual(await run(plain, 'clear'), ['clear', 'asked', 'model', 'clear']);
	assert.deepEqual(await run(plain, 'insult', { kept: false }), ['insult', 'asked', 'model', 'insult']);
	assert.deepEqual(await run(plain, 'clear', { kept: false }), ['unsure', 'asked', 'model', 'clear'], 'somebody asked us to remove it');
	assert.deepEqual(await run(plain, null), [null, 'asked', 'model']);
	assert.deepEqual(await run(plain, new Error('slow')), [null, 'asked', 'model']);
	assert.deepEqual(await run(null, 'clear'), [null, 'asked', 'looked up'], 'a note is asked about once, and this one has no answer yet');
	assert.deepEqual(await run(null, 'clear', { was: 'ad' }), ['ad', 'asked', 'looked up'], 'sent again, it gets the answer that was kept');
	assert.deepEqual(await run(null, 'insult', { was: 'clear' }), ['clear', 'asked', 'looked up']);
	assert.deepEqual(await run(null, 'clear', { was: 'approved' }), [null, 'asked', 'looked up'], 'only the answers the site knows');
	assert.deepEqual(await run(new Error('down'), 'clear'), [null, 'asked']);
	assert.deepEqual(await run(plain, 'clear', { ms: 2000 }), [null], 'too late to ask');
	assert.deepEqual(await run('my friend named Zed was there.', 'clear', { kept: false }), ['person', 'asked', 'person'], 'our own lists cannot be overruled');
	assert.deepEqual(await run('he hits me and I came here.', 'clear', { kept: false }), ['unsure', 'asked', 'unsure']);
});
