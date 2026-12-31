import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leaveNote, line, SAID, STEPS, tried, type Step } from './checked.ts';
import { Held, NOT_UP, REFUSED, UNSURE } from './data.ts';
import { HELD } from './person.ts';

test('each step is one plain sentence with the time that was measured', () => {
	const says = (steps: Step[]) => steps.map(line).join(' ');
	assert.equal(says([{ did: 'contact' }, { did: 'kept', ms: 38 }, { did: 'handed', ms: 9.4 }, { did: 'model', ms: 812, said: 'clear' }, { did: 'put', ms: 11, open: true }]),
		'Contact details looked for: none. Kept where no visitor can see it: 38 ms. Marked so that it is read only once: 9 ms. Read by a safety model on Amazon Bedrock: 812 ms. It said: clear. Made public: 11 ms.');
	assert.equal(says([{ did: 'model', ms: 1204, said: 'ad' }, { did: 'put', ms: 7, open: false }]), 'Read by a safety model on Amazon Bedrock: 1,204 ms. It reads as an ad. Declined, and kept out of view: 7 ms.');
	assert.equal(line({ did: 'put', ms: 0, open: false }), 'Declined, and kept out of view: under 1 ms.');
	assert.equal(line({ did: 'model' }), 'The safety model on Amazon Bedrock was not reached, so that step did not happen.');
	assert.match(line({ did: 'model', ms: 300, said: null }), /300 ms\. It gave no answer we could use\.$/);
	assert.match(line({ did: 'lists' }), /our own word lists stopped it, so the safety model was not asked\.$/);
	assert.notEqual(line({ did: 'again', kept: true }), line({ did: 'again', kept: false }));
	assert.equal(line({ did: 'rules', code: '0a1b2c3d', model: 'openai.gpt-oss-safeguard-20b' }), 'The rules it was given have the code 0a1b2c3d, and the model is openai.gpt-oss-safeguard-20b.');
});
test('what a look found is said in the words of the refusal, and in no others', () => {
	assert.deepEqual(Object.keys(SAID), ['clear', ...Object.keys(HELD)]);
	for (const rule of ['person', 'insult', 'claim', 'sexual', 'ad']) assert.ok(NOT_UP[rule].includes(SAID[rule]), rule);
	// A rule's own name, or anything the model thought, has no place in a sentence for a visitor.
	for (const [rule, says] of Object.entries(SAID)) assert.ok(rule === 'clear' || !new RegExp(`\\b${rule.toUpperCase()}\\b`).test(says), rule);
	assert.match(line({ did: 'model', ms: 5, said: 'something new' }), /It is not clear that this is fine to publish\.$/);
});
test('the try box says what was found, how long Bedrock took, and when the model was not asked', () => {
	assert.equal(tried({ said: 'ad', ms: 790 }), 'It reads as an ad. 790 ms on Amazon Bedrock.');
	assert.equal(tried({ said: 'clear', ms: 640.2 }), 'Clear. This would go up. 640 ms on Amazon Bedrock.');
	assert.match(tried({ said: 'clear', ms: 640, names: true }), /^The safety model said: clear\. 640 ms on Amazon Bedrock\. As a real note our own word lists might still stop it/);
	assert.doesNotMatch(tried({ said: 'ad', ms: 5, names: true }), /word lists/);
	assert.equal(tried({ said: 'unsure' }), 'It is not clear that this is fine to publish. Here our own word lists stopped it, so the safety model was not asked.');
	assert.match(tried({ said: null }), /could not be reached/);
	assert.match(tried({ said: null, ms: 90 }), /no answer we could use\. 90 ms on Amazon Bedrock/);
});
test('a note is sent asking for its steps, and they are handed over as they come', async (t) => {
	const lines = (...all: object[]) => all.map((o) => `${JSON.stringify(o)}\n`).join('');
	const answer = (r: Response | null) => t.mock.method(globalThis, 'fetch', async (_: string, how: RequestInit) => { assert.equal(new Headers(how.headers).get('accept'), STEPS); if (!r) throw new TypeError('offline'); return r; });
	const send = async () => { const steps: Step[] = []; return [await leaveNote({}, (s) => steps.push(s)).catch((e) => e), steps]; };
	// Cut in the middle of a line, as a network would.
	const text = lines({ did: 'contact' }, { did: 'kept', ms: 3 }, { saved: true, open: true }), cut = new TextEncoder().encode(text);
	answer(new Response(new ReadableStream({ start(to) { to.enqueue(cut.slice(0, 25)); to.enqueue(cut.slice(25)); to.close(); } })));
	assert.deepEqual(await send(), [true, [{ did: 'contact' }, { did: 'kept', ms: 3 }]]);
	answer(new Response(lines({ did: 'model', ms: 5, said: 'ad' }, { saved: true, open: false, held: 'ad' })));
	const [held, steps] = await send();
	assert.ok(held instanceof Held && held.why === 'ad');
	assert.deepEqual(steps, [{ did: 'model', ms: 5, said: 'ad' }]);
	answer(Response.json({ saved: true, open: false }));
	assert.deepEqual(await send(), [false, []], 'an answer with no steps');
	for (const [response, says] of [[new Response('<!DOCTYPE HTML>', { status: 403 }), REFUSED], [Response.json({ error: 'Ours' }, { status: 429 }), 'Ours'], [new Response(lines({ did: 'contact' })), UNSURE], [null, UNSURE]] as const) {
		answer(response);
		assert.equal((await send())[0].message, says);
	}
});
