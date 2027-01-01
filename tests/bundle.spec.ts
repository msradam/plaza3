import { expect, test } from '@playwright/test';

test('the server that is deployed keeps a note, asks the model, and says that it is public', async ({ request }) => {
	const words = 'We sat a while and it rained.', origin = process.env.BUNDLED ?? 'http://localhost:3000';
	const r = await request.post(`${origin}/leave`, { headers: { origin }, data: { kind: 'story', id: '11111111-1111-4111-8111-111111111111', place_id: 'n1853451181', moment: 'other', body: words, quote: words } });
	expect([r.status(), await r.text()]).toEqual([200, '{"saved":true,"open":true}']);
});
test('a note the model stops is refused at once, and sent again it gets the same answer without a second look', async ({ request }) => {
	const origin = process.env.BUNDLED ?? 'http://localhost:3000';
	const send = async (id: string, words: string) => { const r = await request.post(`${origin}/leave`, { headers: { origin }, data: { kind: 'story', id, place_id: 'n1853451181', moment: 'other', body: words, quote: words } }); return [r.status(), await r.text()]; };
	expect(await send('22222222-2222-4222-8222-222222222222', 'Two for one at my shop all week.')).toEqual([200, '{"saved":true,"open":false,"held":"ad"}']);
	expect(await send('33333333-3333-4333-8333-333333333333', 'This one was stopped before.')).toEqual([200, '{"saved":true,"open":false,"held":"insult"}']);
});
