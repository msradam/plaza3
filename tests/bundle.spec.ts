import { expect, test } from '@playwright/test';

test('the server that is deployed keeps a note, asks the model, and says that it is public', async ({ request }) => {
	const words = 'We sat a while and it rained.', origin = 'http://localhost:3000';
	const r = await request.post(`${origin}/leave`, { headers: { origin }, data: { kind: 'story', id: '11111111-1111-4111-8111-111111111111', place_id: 'n1853451181', moment: 'other', body: words, quote: words } });
	expect([r.status(), await r.text()]).toEqual([200, '{"saved":true,"open":true}']);
});
