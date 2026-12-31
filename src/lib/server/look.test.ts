import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HELD } from '../person.ts';
import { asks, firstLook, look, POLICY, read, RULES, WORDS, type Found } from './look.ts';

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
test('About prints the rules, their code and the request from the constants the server sends', async (t) => {
	assert.equal(RULES, createHash('sha256').update(POLICY, 'utf8').digest('hex').slice(0, 8));
	assert.match(RULES, /^[0-9a-f]{8}$/);
	// What is sent to the model for a note is `asks`, to the letter.
	process.env.AWS_ACCESS_KEY_ID = process.env.AWS_SECRET_ACCESS_KEY = 'x';
	const sent = t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'CLEAR' } }] }));
	assert.equal(await look('We sat a while.', { region: 'us-east-2', model: 'a-model', ms: 1000 }), 'clear');
	assert.equal(sent.mock.calls[0].arguments[1]?.body, asks('a-model', 'We sat a while.'));
	assert.deepEqual(JSON.parse(asks('a-model', WORDS)), { model: 'a-model', temperature: 0, max_tokens: 1000, messages: [{ role: 'system', content: POLICY }, { role: 'user', content: WORDS }] });
	// The page takes all of it from those constants and writes none of it out by hand, so it cannot drift from the code.
	const [server, page] = ['+page.server.ts', '+page.svelte'].map((f) => readFileSync(`src/routes/about/${f}`, 'utf8'));
	assert.ok(server.includes('rules: POLICY, code: RULES, model: BEDROCK_MODEL_ID, words: WORDS, sent: asks(BEDROCK_MODEL_ID, WORDS)'));
	for (const shown of ['<pre>{data.rules}</pre>', '<pre>{data.sent}</pre>', '{data.code}', '{data.model}', '{data.words}']) assert.ok(page.includes(shown), shown);
	assert.ok(!page.includes(POLICY.split('\n')[0]) && !page.includes(RULES), 'no copy of the rules or their code is typed into the page');
	// It promises the same rules and the same open model, and never the same answer.
	assert.match(page, /the same rules and the same open model, and the answer may still differ from ours\./);
	assert.doesNotMatch(page, /same answer|will match|identical/i);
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
