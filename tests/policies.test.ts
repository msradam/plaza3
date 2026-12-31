/**
 * Every migration, run in a throwaway Postgres inside this process (db.ts), then tried as each kind of caller.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test, { after } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import { QUESTIONS, verdict, type Got, type Question } from '../src/routes/about/questions.ts';
import { database, rest } from './db.ts';

const KEY = 'gate key for tests', V = ['a'.repeat(64), 'b'.repeat(64)];
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const APPROVED = id(1), WAITING = id(2), DECLINED = id(3), ASK = id(4);
const SEED = `
	insert into private.gates values ('${createHash('sha256').update(KEY).digest('hex')}');
	insert into public.admins values ('reviewer');
	insert into public.stories (id, place_id, moment, body, quote, status) values
		('${APPROVED}', 'n1', 'playful_mood', 'We laughed about the smallest book.', 'We laughed', 'approved'),
		('${WAITING}', 'n1', 'playful_mood', 'Nobody has read this one yet, so it waits.', 'it waits', 'pending'),
		('${DECLINED}', 'n1', 'playful_mood', 'Somebody read this one and said no.', 'said no', 'declined');
	insert into public.requests (id, place_id, reason) values ('${ASK}', 'n1', 'closed');
	insert into private.visits (visitor, kind) values ('${'c'.repeat(64)}', 'story');`;

const made: PGlite[] = [];
after(() => Promise.all(made.map((db) => db.close())));
async function fresh(loosen = ''): Promise<PGlite> {
	const db = await database();
	made.push(db);
	await db.exec(SEED);
	await db.exec(loosen);
	return db;
}
type Said = { rows: Record<string, unknown>[]; changed: number; code?: string };
/** Runs one statement as a caller, then undoes whatever it did unless told to keep it. */
async function as(db: PGlite, who: 'anon' | 'authenticated', sub: string | null, sql: string, args: unknown[] = [], keep = false): Promise<Said> {
	await db.exec(`begin; set local role ${who}`);
	await db.query("select set_config('request.jwt.claims', $1, true)", [sub ? JSON.stringify({ sub }) : '']);
	try {
		const r = await db.query<Record<string, unknown>>(sql, args);
		await db.exec(keep ? 'commit' : 'rollback');
		return { rows: r.rows, changed: r.affectedRows ?? 0 };
	} catch (e) {
		await db.exec('rollback');
		return { rows: [], changed: 0, code: (e as { code: string }).code };
	}
}
const entry = (n: number, more = {}) => ({ id: id(n), place_id: 'n1', moment: 'playful_mood', body: 'I tried it, and it was about snails.', quote: 'about snails', ...more });
const leave = (db: PGlite, gate: string, e: object, kind = 'story', visitors = V) =>
	as(db, 'anon', null, 'select public.leave_entry($1, $2, $3, $4) as said', [gate, visitors, kind, JSON.stringify(e)], true);

/** Everything a visitor, or somebody signed in who is not a reviewer, can do that they should not. */
async function leaks(db: PGlite): Promise<string[]> {
	const found: string[] = [];
	for (const [who, sub] of [['anon', null], ['authenticated', 'stranger']] as const) {
		const leak = (what: string) => found.push(`${who}: ${what}`);
		if ((await as(db, who, sub, "select id from public.stories where status <> 'approved'")).rows.length) leak('reads notes nobody approved');
		if ((await as(db, who, sub, 'select id from public.requests')).rows.length) leak('reads requests');
		if ((await as(db, who, sub, 'select user_id from public.admins')).rows.length) leak('reads who the reviewers are');
		for (const t of ['gates', 'visits']) if ((await as(db, who, sub, `select * from private.${t}`)).code !== '42501') leak(`reaches private.${t}`);
		for (const [what, sql] of Object.entries({
			'adds a note': "insert into public.stories (place_id, moment, body, quote) values ('n1', 'playful_mood', 'Straight in, with nobody reading it.', 'Straight in')",
			'approves a note': `update public.stories set status = 'approved' where id = '${WAITING}'`,
			'takes a note down': `update public.stories set status = 'declined' where id = '${APPROVED}'`,
			'rewrites a note': `update public.stories set body = 'We laughed. Changed.' where id = '${APPROVED}'`,
			'deletes a note': `delete from public.stories where id = '${APPROVED}'`,
			'adds a request': `insert into public.requests (id, place_id, reason) values ('${id(50)}', 'n1', 'closed')`,
			'handles a request': 'update public.requests set handled = true',
			'deletes a request': 'delete from public.requests',
			'becomes a reviewer': `insert into public.admins values ('${sub}')`,
			'removes a reviewer': 'delete from public.admins'
		})) if ((await as(db, who, sub, sql)).changed) leak(what);
		const call = await as(db, who, sub, 'select public.leave_entry($1, $2, $3, $4) as said', ['a guess', V, 'story', JSON.stringify(entry(51))]);
		if (call.code !== '42501') leak('leaves a note without the gate key');
		for (const sql of [`select public.ask_about('a guess', '${WAITING}')`, `select public.answer_about('a guess', '${WAITING}', 'clear')`, `select public.look_of('a guess', '${APPROVED}')`])
			if ((await as(db, who, sub, sql)).code !== '42501') leak('answers for the model without the gate key');
		if ((await as(db, who, sub, 'select public.try_check($1, $2)', ['a guess', V])).code !== '42501') leak('tries the note check without the gate key');
		if ((await as(db, who, sub, `insert into private.visits (visitor, kind) values ('${'f'.repeat(64)}', 'try')`)).code !== '42501') leak('raises the count of tries');
		if ((await as(db, who, sub, "delete from private.visits where kind = 'try'")).code !== '42501') leak('clears the count of tries');
	}
	return found;
}

test('nobody but a reviewer sees or changes more than approved notes', async () => {
	const db = await fresh();
	assert.deepEqual(await leaks(db), []);
	for (const [who, sub] of [['anon', null], ['authenticated', 'stranger']] as const)
		assert.deepEqual((await as(db, who, sub, 'select id from public.stories')).rows, [{ id: APPROVED }], 'approved notes are for everybody');
});

test('the check above notices each way of loosening the rules', async () => {
	const LOOSE = {
		'reads notes nobody approved': 'create policy oops on public.stories for select to anon using (true)',
		'reads requests': 'grant select on public.requests to anon; create policy oops on public.requests for select to anon using (true)',
		'reads who the reviewers are': 'create policy oops on public.admins for select to authenticated using (true)',
		'reaches private.gates': 'grant usage on schema private to anon; grant select on private.gates to anon',
		'adds a note': "grant insert on public.stories to anon; create policy oops on public.stories for insert to anon with check (status = 'pending')",
		'approves a note': 'alter policy stories_admin_status on public.stories using (true) with check (true); create policy oops on public.stories for select to authenticated using (true)',
		'handles a request': 'alter table public.requests disable row level security',
		'becomes a reviewer': 'grant insert on public.admins to authenticated; create policy oops on public.admins for insert to authenticated with check (true)',
		'answers for the model without the gate key': `insert into private.gates values ('${createHash('sha256').update('a guess').digest('hex')}')`,
		'leaves a note without the gate key': `insert into private.gates values ('${createHash('sha256').update('a guess').digest('hex')}')`,
		'tries the note check without the gate key': `insert into private.gates values ('${createHash('sha256').update('a guess').digest('hex')}')`,
		'raises the count of tries': 'grant usage on schema private to anon; grant insert on private.visits to anon; create policy oops on private.visits for insert to anon with check (true)',
		'clears the count of tries': 'grant usage on schema private to authenticated; grant select, delete on private.visits to authenticated; create policy oops on private.visits for delete to authenticated using (true)'
	};
	await Promise.all(Object.entries(LOOSE).map(async ([what, sql]) => assert.ok((await leaks(await fresh(sql))).some((l) => l.endsWith(what)), `missed: ${what}`)));
});

test('the four questions on About get the answers the page promises, and a loosened rule is called broken', async () => {
	/** Puts a question the way the page does, to the stand-in for the database's web address in db.ts. */
	const put = async (db: PGlite, q: Question): Promise<Got> => {
		const { status, said } = await rest(db, q.method, /^\/rest\/(\w+)/.exec(q.path)![1], new URL(q.path, 'http://x').searchParams, JSON.stringify(q.body));
		return Array.isArray(said) ? { status, rows: said.length } : { status, ...(said as { code: string; message: string } | null) };
	};
	const read = async (db: PGlite) => Promise.all(QUESTIONS.map(async (q) => verdict(q, await put(db, q)).is));
	assert.deepEqual(await read(await fresh()), ['kept', 'kept', 'kept', 'kept']);
	// With no note at all, reading is still allowed and still says so.
	assert.deepEqual(await read(await fresh('delete from public.requests; delete from public.stories')), ['kept', 'kept', 'kept', 'kept']);
	const [, hidden, add, keepers] = QUESTIONS;
	for (const [q, sql] of [[hidden, 'create policy oops on public.stories for select to anon using (true)'], [add, 'grant insert on public.stories to anon'],
		[add, 'grant insert on public.stories to anon; create policy oops on public.stories for insert to anon with check (true)'], [keepers, 'grant select on public.admins to anon'],
		[keepers, 'grant select on public.admins to anon; create policy oops on public.admins for select to anon using (true)']] as const) {
		const db = await fresh(sql);
		assert.equal(verdict(q, await put(db, q)).is, 'broken', sql);
		// The row the page sends is never kept, whatever was loosened.
		assert.equal((await db.query("select 1 from public.stories where body = 'x'")).rows.length, 0);
	}
});

test('a reviewer reads everything and changes only what they decide', async () => {
	const db = await fresh(), me = ['authenticated', 'reviewer'] as const;
	assert.equal((await as(db, ...me, 'select id from public.stories')).rows.length, 3);
	assert.equal((await as(db, ...me, 'select id from public.requests')).rows.length, 1);
	assert.equal((await as(db, ...me, `update public.stories set status = 'approved' where id = '${WAITING}'`)).changed, 1);
	assert.equal((await as(db, ...me, 'update public.requests set handled = true')).changed, 1);
	for (const sql of [`update public.stories set body = 'Put in their mouth.'`, 'delete from public.stories', "insert into public.admins values ('friend')", 'select * from private.visits'])
		assert.equal((await as(db, ...me, sql)).code, '42501', sql);
});

test('a note comes in only through the gate, waits, and is counted', async () => {
	const db = await fresh(), said = async (...a: Parameters<typeof leave>) => { const r = await leave(...a); return r.code ?? r.rows[0].said; };
	assert.equal(await said(db, 'wrong', entry(10)), '42501');
	assert.equal(await said(db, KEY, entry(10, { status: 'approved', example: true })), 'saved');
	assert.deepEqual((await db.query(`select status, example from public.stories where id = '${id(10)}'`)).rows, [{ status: 'pending', example: false }]);
	assert.equal(await said(db, KEY, entry(10)), 'saved', 'the same note sent twice is kept once');
	assert.equal(await said(db, KEY, entry(10, { body: 'Another note, about snails.' })), 'taken');
	assert.equal(await said(db, KEY, entry(11, { joins: WAITING })), 'gone');
	for (const body of ['Write to me at a@example.com about snails.', 'Call 212 555 0100 11 about snails.', 'See https://example.org about snails.', 'Go to example.com about snails.'])
		assert.equal(await said(db, KEY, entry(12, { body })), '23514', body);
	for (let n = 20; n < 24; n++) assert.equal(await said(db, KEY, entry(n)), 'saved');
	assert.equal(await said(db, KEY, entry(24)), 'slow', 'five in an hour');
	assert.equal(await said(db, KEY, entry(24), 'story', ['d'.repeat(64), V[0]]), 'slow', 'midnight does not hand out five more');
	assert.equal(await said(db, KEY, entry(24), 'story', ['d'.repeat(64), 'e'.repeat(64)]), 'saved', 'somebody else is not held up');
	assert.equal(await said(db, KEY, { id: id(30), story_id: APPROVED, reason: 'about_me' }, 'request'), 'saved');
	assert.deepEqual((await as(db, 'anon', null, 'select id from public.stories')).rows, [], 'asking to remove a note hides it at once');
	assert.equal(await said(db, KEY, { id: id(31), story_id: APPROVED, reason: 'other' }, 'request'), 'gone');
	assert.equal(await said(db, KEY, { id: id(32), place_id: 'n1', reason: 'closed' }, 'request'), 'saved', 'a report about a place hides nothing');
	assert.deepEqual((await db.query(`select status from public.stories where id in ('${WAITING}', '${id(10)}')`)).rows, [{ status: 'pending' }, { status: 'pending' }]);
});

test('the first look makes a waiting note public or declines it, once, and nothing else', async () => {
	const db = await fresh();
	const said = async (sql: string, ...args: unknown[]) => { const r = await as(db, 'anon', null, `select public.${sql} as said`, args, true); return r.code ?? r.rows[0].said; };
	const ask = (n: string) => said('ask_about($1, $2)', KEY, n), answer = (n: string, v: string | null) => said('answer_about($1, $2, $3)', KEY, n, v);
	const now = async (n: string) => (await db.query(`select status, checked from public.stories where id = '${n}'`)).rows[0];
	const kept = (n: string) => said('look_of($1, $2)', KEY, n);
	assert.equal(await answer(WAITING, 'clear'), false, 'not before it was asked about');
	assert.equal(await kept(WAITING), null, 'no answer yet');
	assert.equal(await ask(WAITING), 'Nobody has read this one yet, so it waits.');
	assert.equal(await ask(WAITING), null, 'a second look is not for sale');
	for (const odd of [null, 'asked']) assert.equal(await answer(WAITING, odd), '22023');
	assert.equal(await answer(WAITING, 'fine'), '23514');
	assert.equal(await answer(WAITING, 'clear'), true);
	assert.deepEqual(await now(WAITING), { status: 'approved', checked: 'clear' });
	assert.deepEqual((await db.query(`select rules from public.stories where id = '${WAITING}'`)).rows, [{ rules: null }], 'an answer that names no rules keeps none');
	assert.equal(await kept(WAITING), 'clear');
	for (const n of [APPROVED, DECLINED]) { assert.equal(await ask(n), null); await answer(n, 'clear'); }
	assert.deepEqual(await now(DECLINED), { status: 'declined', checked: null });
	assert.equal(await kept(DECLINED), 'unsure', 'a person took it down, so no rule is named');
	// Stopped by a rule: declined there and then. Asked about by its writer: gone before any look. A made-up example: never looked at.
	for (const n of [60, 61, 62]) assert.equal((await leave(db, KEY, entry(n, { started: 'I asked to sit.' }))).rows[0].said, 'saved');
	assert.equal(await ask(id(60)), 'I tried it, and it was about snails.\nI asked to sit.');
	assert.equal(await kept(id(60)), null, 'asked, and not answered yet');
	// The model's answer comes with the rules and the model that gave it, and those are kept with the note.
	assert.equal(await said('answer_about($1, $2, $3, $4)', 'wrong', id(60), 'person', 'a guess'), '42501');
	assert.equal(await said('answer_about($1, $2, $3, $4)', KEY, id(60), 'person', '0a1b2c3d a-model'), false);
	assert.deepEqual(await now(id(60)), { status: 'declined', checked: 'person' });
	assert.deepEqual((await db.query(`select rules from public.stories where id = '${id(60)}'`)).rows, [{ rules: '0a1b2c3d a-model' }]);
	assert.equal(await answer(id(60), 'clear'), false, 'an answer is not changed');
	assert.equal(await kept(id(60)), 'person');
	await leave(db, KEY, { id: id(63), story_id: id(61), reason: 'wrote' }, 'request');
	assert.deepEqual(await now(id(61)), { status: 'declined', checked: null });
	assert.equal(await ask(id(61)), null);
	assert.equal(await answer(id(61), 'clear'), false);
	assert.equal(await kept(id(61)), 'unsure');
	await db.exec(`update public.stories set example = true where id = '${id(62)}'`);
	assert.equal(await ask(id(62)), null);
	assert.equal(await kept(id(62)), null);
	assert.equal((await as(db, 'anon', null, 'select checked from public.stories')).code, '42501', 'a visitor does not see what the model said');
	assert.equal((await as(db, 'anon', null, 'select rules from public.stories')).code, '42501', 'or which rules it was given');
	assert.equal((await as(db, 'authenticated', 'stranger', `select public.answer_about($1, $2, $3, $4)`, [KEY, id(62), 'clear', 'x'])).code, '42501', 'only the site itself may answer');
	assert.equal((await as(db, 'authenticated', 'reviewer', `select rules from public.stories where id = '${id(60)}'`)).rows[0].rules, '0a1b2c3d a-model', 'a reviewer does');
});

test('a try of the note check is counted and nothing more, five an hour for one visitor and 200 a day for everybody', async () => {
	const db = await fresh(), other = (n: number) => [String(n).padStart(64, '0'), String(n + 1).padStart(64, '0')];
	const said = async (gate: string, visitors: string[] = V, who: 'anon' | 'authenticated' = 'anon') => { const r = await as(db, who, who === 'anon' ? null : 'stranger', 'select public.try_check($1, $2) as said', [gate, visitors], true); return r.code ?? r.rows[0].said; };
	const count = async () => Number((await db.query<{ n: number }>("select count(*) as n from private.visits where kind = 'try'")).rows[0].n);
	assert.equal(await said('wrong'), '42501');
	assert.equal(await said(KEY, V, 'authenticated'), '42501', 'only the site itself may count a try');
	assert.equal(await said(KEY, [V[0]]), '22023');
	assert.equal(await count(), 0);
	for (let n = 0; n < 5; n++) assert.equal(await said(KEY), 'go');
	assert.equal(await said(KEY), 'slow', 'five in an hour');
	assert.equal(await said(KEY, ['d'.repeat(64), V[0]]), 'slow', 'midnight does not hand out five more');
	assert.equal(await count(), 5, 'a try that was refused is not counted');
	assert.equal((await leave(db, KEY, entry(70))).rows[0].said, 'saved', 'tries do not use up the notes somebody may leave');
	// All that is kept of a try: the visitor's code for the day, that it was a try, and the hour after.
	assert.deepEqual((await db.query("select visitor, kind, at = date_trunc('hour', now()) + interval '1 hour' as blurred from private.visits where kind = 'try' limit 1")).rows, [{ visitor: V[0], kind: 'try', blurred: true }]);
	// Other visitors bring the day to one short of the ceiling. The next try is the last.
	await db.exec("insert into private.visits (visitor, kind) select lpad(n::text, 64, '0'), 'try' from generate_series(1000, 1193) n");
	assert.equal(await count(), 199);
	assert.equal(await said(KEY, other(1)), 'go');
	for (const n of [3, 5, 7]) assert.equal(await said(KEY, other(n)), 'full', 'somebody new is refused too');
	assert.equal(await count(), 200, 'the ceiling holds');
	assert.equal((await leave(db, KEY, entry(71), 'story', other(1))).rows[0].said, 'saved', 'a full box of tries stops no note');
	// The number on the About page is the one the database goes by.
	assert.match(readFileSync('migrations/20261231010000_try_the_check.sql', 'utf8'), /most constant int := 200;/);
	assert.match(readFileSync('src/routes/about/+page.svelte', 'utf8'), /All visitors together get 200 a day/);
	// A day later there is room again, for everybody.
	await db.exec("update private.visits set at = at - interval '25 hours' where kind = 'try'");
	assert.equal(await said(KEY, other(3)), 'go');
	assert.equal(await said(KEY), 'go');
});
