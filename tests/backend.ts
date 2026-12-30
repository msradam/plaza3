// Stands in for the database's web address in browser tests. POST /mode/up, /mode/refuse or /mode/hang changes how it behaves.
import http from 'node:http';

const note = (n: number, place: string, body: string, quote: string) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, place_id: place, moment: 'playful_mood', body, quote, joins: null, example: true, created_at: '2026-12-20T12:00:00Z', started: 'I asked what everyone was playing.', day: 5, part: 'evening' });
const NOTES = [note(0, 'n3233791134', 'I asked what everyone was playing. We laughed all night.', 'We laughed all night'),
	// Two in Philadelphia that are not examples, joined by a string.
	{ ...note(1, 'w633059617', 'Somebody taught me the rules and lost.', 'Somebody taught me the rules and lost'), example: false },
	{ ...note(2, 'n1479235296', 'We played one more, and then one more.', 'We played one more, and then one more'), example: false, joins: '00000000-0000-4000-8000-000000000001' }];
let mode = 'up';
const free = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
http.createServer(async (q, r) => {
	const { url = '' } = q;
	const to = /^\/mode\/(up|refuse|hang)$/.exec(url)?.[1];
	if (to) { mode = to; r.writeHead(200, free).end('{}'); return; }
	if (mode === 'hang') return;
	if (mode === 'refuse') { r.writeHead(503, free).end('{"message":"paused"}'); return; }
	// Notes are refused, except the three from bundle.spec.ts: one the model clears, one it stops, and one sent again after it was stopped.
	const rpc = /\/rpc\/(\w+)$/.exec(url)?.[1];
	if (rpc) {
		let sent = '';
		for await (const part of q) sent += part;
		const kept: Record<string, Record<string, unknown>> = {
			'11111111-1111-4111-8111-111111111111': { leave_entry: 'saved', ask_about: 'We sat a while and it rained.', answer_about: true },
			'22222222-2222-4222-8222-222222222222': { leave_entry: 'saved', ask_about: 'Two for one at my shop all week.', answer_about: false },
			'33333333-3333-4333-8333-333333333333': { leave_entry: 'saved', ask_about: null, look_of: 'insult' }
		};
		const note = Object.keys(kept).find((k) => sent.includes(k));
		r.writeHead(200, free).end(JSON.stringify(note ? (kept[note][rpc] ?? null) : {}));
		return;
	}
	const id = /[?&]id=eq\.([^&]+)/.exec(url)?.[1];
	r.writeHead(200, free).end(url.includes('/stories') ? JSON.stringify(id ? NOTES.filter((n) => n.id === id) : NOTES) : '{}');
}).listen(9099, '127.0.0.1');
// Stands in for the model. It clears everything that comes signed to the right address, except talk of a shop.
http.createServer(async (q, r) => {
	let sent = '';
	for await (const part of q) sent += part;
	const ok = q.method === 'POST' && q.url === '/v1/chat/completions' && /^AWS4-HMAC-SHA256 .*\/us-east-2\/bedrock-mantle\/aws4_request/.test(q.headers.authorization ?? '');
	r.writeHead(ok ? 200 : 403, { 'content-type': 'application/json' }).end(JSON.stringify(ok ? { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: sent.includes('my shop') ? 'AD' : 'CLEAR', reasoning: 'Nothing here.' } }] } : {}));
}).listen(9097, '127.0.0.1');
