// Stands in for the database's web address in browser tests. POST /mode/up, /mode/refuse or /mode/hang changes how it behaves.
import http from 'node:http';

const note = (n: number, place: string, body: string, quote: string) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, place_id: place, moment: 'playful_mood', body, quote, joins: null, example: true, created_at: '2026-12-20T12:00:00Z', started: 'I asked what everyone was playing.', day: 5, part: 'evening' });
const NOTES = [note(0, 'n3233791134', 'I asked what everyone was playing. We laughed all night.', 'We laughed all night'),
	// Two in Philadelphia that are not examples, joined by a string.
	{ ...note(1, 'w633059617', 'Somebody taught me the rules and lost.', 'Somebody taught me the rules and lost'), example: false },
	{ ...note(2, 'n1479235296', 'We played one more, and then one more.', 'We played one more, and then one more'), example: false, joins: '00000000-0000-4000-8000-000000000001' }];
let mode = 'up';
const free = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
http.createServer(({ url = '' }, r) => {
	const to = /^\/mode\/(up|refuse|hang)$/.exec(url)?.[1];
	if (to) { mode = to; r.writeHead(200, free).end('{}'); return; }
	if (mode === 'hang') return;
	if (mode === 'refuse') { r.writeHead(503, free).end('{"message":"paused"}'); return; }
	const id = /[?&]id=eq\.([^&]+)/.exec(url)?.[1];
	r.writeHead(200, free).end(url.includes('/stories') ? JSON.stringify(id ? NOTES.filter((n) => n.id === id) : NOTES) : '{}');
}).listen(9099, '127.0.0.1');
