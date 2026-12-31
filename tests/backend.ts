// Stands in for the database's web address in browser tests. POST /mode/up, /mode/refuse or /mode/hang changes how it behaves.
// POST /tries/199 says how many tries of the note check the day has had, so a test can stand one short of the 200 that try_check allows.
// GET /rules lists which rules and model each answer was kept with, as answer_about was told, so a test can tell that the receipt and the note agree.
import http from 'node:http';
import { database, rest, rpcLeave } from './db.ts';

const note = (n: number, place: string, body: string, quote: string) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, place_id: place, moment: 'playful_mood', body, quote, joins: null, example: true, created_at: '2026-12-20T12:00:00Z', started: 'I asked what everyone was playing.', day: 5, part: 'evening' });
const NOTES = [note(0, 'n3233791134', 'I asked what everyone was playing. We laughed all night.', 'We laughed all night'),
	// Two in Philadelphia that are not examples, joined by a string.
	{ ...note(1, 'w633059617', 'Somebody taught me the rules and lost.', 'Somebody taught me the rules and lost'), example: false },
	{ ...note(2, 'n1479235296', 'We played one more, and then one more.', 'We played one more, and then one more'), example: false, joins: '00000000-0000-4000-8000-000000000001' }];
// The notes are kept in a real Postgres with every migration in it and read as a visitor, so the policies that answer on Amplify answer here.
// One more note waits unread, and one person looks after the site. Neither may come out.
const db = await database();
// A millionth of a second apart, which no page can see, so that they always come out newest first in the order above.
for (const [i, n] of NOTES.entries()) await db.query("insert into public.stories (id, place_id, moment, body, quote, joins, example, created_at, started, day, part, status) values ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz - $12::int * interval '1 microsecond', $9, $10, $11, 'approved')", [...Object.values(n), i]);
await db.exec("insert into public.stories (place_id, moment, body, quote) values ('n1', 'other', 'Nobody has read this one yet, so it waits.', 'it waits'); insert into public.admins values ('keeper')");
let mode = 'up', tries = 0;
const rules: (string | null)[] = [];
/** Notes the form itself sent, by the id it made up: the words, and what the look found once there was one. */
const sent: Record<string, { words: string; said?: string }> = {};
/** What the database would answer for such a note: kept, handed over once, then public only when it was cleared. */
function real(rpc: string, { entry, note, verdict }: { entry?: { id: string; body: string }; note?: string; verdict?: string }): unknown {
	if (rpc === 'leave_entry') return entry && (sent[entry.id] ??= { words: entry.body }).words === entry.body ? 'saved' : 'taken';
	const kept = sent[note ?? ''];
	if (!kept) return null;
	if (rpc === 'ask_about') return kept.said ? null : (kept.said = 'asked', kept.words);
	if (rpc === 'answer_about') return (kept.said = verdict) === 'clear';
	return rpc === 'look_of' && kept.said !== 'asked' ? kept.said : null;
}
const free = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
http.createServer(async (q, r) => {
	const { url = '' } = q;
	const to = /^\/mode\/(up|refuse|hang)$/.exec(url)?.[1];
	if (to) { mode = to; r.writeHead(200, free).end('{}'); return; }
	const had = /^\/tries\/(\d+)$/.exec(url)?.[1];
	if (had) { tries = Number(had); r.writeHead(200, free).end('{}'); return; }
	if (url === '/rules') { r.writeHead(200, free).end(JSON.stringify(rules)); return; }
	if (mode === 'hang') return;
	if (mode === 'refuse') { r.writeHead(503, free).end('{"message":"paused"}'); return; }
	// Notes are refused, except the three from bundle.spec.ts: one the model clears, one it stops, and one sent again after it was stopped.
	// receipt.spec.ts sends notes through the form, which makes up their ids. Those are known by their words: rain, a shop, or somebody named Zed.
	const rpc = /\/rpc\/(\w+)$/.exec(url)?.[1];
	if (rpc) {
		let body = '';
		for await (const part of q) body += part;
		const args = await Promise.try(JSON.parse, body).then((a) => a ?? {}, () => ({}));
		// A call with no key is not from the site's server. The real function answers it, in the real Postgres.
		if (rpc === 'leave_entry' && !args.gate) { const { status, said } = await rpcLeave(db, args); r.writeHead(status, free).end(JSON.stringify(said)); return; }
		if (rpc === 'answer_about') rules.push(args.rules ?? null);
		if (rpc === 'try_check') { r.writeHead(200, free).end(JSON.stringify(tries >= 200 ? 'full' : (tries++, 'go'))); return; }
		const kept: Record<string, Record<string, unknown>> = {
			'11111111-1111-4111-8111-111111111111': { leave_entry: 'saved', ask_about: 'We sat a while and it rained.', answer_about: true },
			'22222222-2222-4222-8222-222222222222': { leave_entry: 'saved', ask_about: 'Two for one at my shop all week.', answer_about: false },
			'33333333-3333-4333-8333-333333333333': { leave_entry: 'saved', ask_about: null, look_of: 'insult' }
		};
		const note = Object.keys(kept).find((k) => body.includes(k));
		const ours = !note && (args.note in sent || /it rained|my shop|named Zed/.test(args.entry?.body ?? ''));
		r.writeHead(200, free).end(JSON.stringify(note ? (kept[note][rpc] ?? null) : ours ? real(rpc, args) : {}));
		return;
	}
	const [, table, query] = /\/rest\/(\w+)(?:\?(.*))?$/.exec(url) ?? [];
	// A browser asks leave first, before it sends a key of its own.
	if (!table || q.method === 'OPTIONS') { r.writeHead(200, free).end('{}'); return; }
	let body = '';
	for await (const part of q) body += part;
	const { status, said } = await rest(db, q.method ?? 'GET', table, new URLSearchParams(query), body);
	r.writeHead(status, free).end(said === null ? '' : JSON.stringify(said));
}).listen(9099, '127.0.0.1');
// Stands in for the model. It clears everything that comes signed to the right address, except talk of a shop.
// A GET lists the words it was asked to read, so a test can tell that a try stopped by a limit never got here.
const read: string[] = [];
http.createServer(async (q, r) => {
	if (q.method === 'GET') { r.writeHead(200, free).end(JSON.stringify(read)); return; }
	let sent = '';
	for await (const part of q) sent += part;
	read.push(String(await Promise.try(JSON.parse, sent).then((a) => a?.messages?.[1]?.content, () => '')));
	// A real model takes a moment, and the form shows its first steps meanwhile.
	await new Promise((done) => setTimeout(done, 300));
	const ok = q.method === 'POST' && q.url === '/v1/chat/completions' && /^AWS4-HMAC-SHA256 .*\/us-east-2\/bedrock-mantle\/aws4_request/.test(q.headers.authorization ?? '');
	r.writeHead(ok ? 200 : 403, { 'content-type': 'application/json' }).end(JSON.stringify(ok ? { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: sent.includes('my shop') ? 'AD' : 'CLEAR', reasoning: 'Nothing here.' } }] } : {}));
}).listen(9097, '127.0.0.1');
