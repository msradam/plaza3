import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leave, REFUSED, UNSURE } from './data.ts';

test('a note that the firewall stops is said to be stopped, and only silence asks for another press', async (t) => {
	const entry = {} as Parameters<typeof leave>[1], answer = (r: Response | null) => t.mock.method(globalThis, 'fetch', async () => { if (!r) throw new TypeError('offline'); return r; });
	for (const [response, says] of [[new Response('<!DOCTYPE HTML>', { status: 403 }), REFUSED], [Response.json({ error: 'Ours' }, { status: 403 }), 'Ours'], [new Response('<html>', { status: 200 }), UNSURE], [null, UNSURE]] as const) {
		answer(response);
		await assert.rejects(leave('story', entry), { message: says });
	}
	answer(Response.json({ saved: true }));
	await leave('story', entry);
});
