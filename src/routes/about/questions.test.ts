import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { did, heard, QUESTIONS, verdict } from './questions.ts';

const [open, hidden, add, keepers, call] = QUESTIONS;
const denied = (table: string, status = 401) => ({ status, code: '42501', message: `permission denied for table ${table}` });

test('every line the page quotes is in the migration it names', () => {
	// The page links to the line by its number, so the number has to be the line.
	for (const q of QUESTIONS) assert.equal(readFileSync(`migrations/${q.file}`, 'utf8').split('\n')[q.line - 1].trim(), q.sql, `${q.file} line ${q.line}`);
	// The row that is sent must be one the table refuses by itself: its own check wants fifteen letters.
	assert.match(readFileSync('migrations/20261226013000_stories.sql', 'utf8'), /check \(char_length\(btrim\(body\)\) between 15 and 400/);
	assert.ok([...(add.body as { body: string }).body].length < 15);
	// No key and no host in what is shown.
	for (const q of QUESTIONS) assert.match(q.path, /^\/rest\/(?:rpc\/)?[a-z_]+(\?[a-z0-9_=.&]+)?$/);
	// The call carries no key and an empty note, and the function's check on the key comes before anything else it does.
	assert.deepEqual(call.body, { gate: '', visitors: ['', ''], kind: 'story', entry: {} });
	assert.match(readFileSync(`migrations/${call.file}`, 'utf8'), /\nbegin\n  if not exists \(select 1 from private\.gates g where [^\n]*leave_entry\.gate[^\n]*\) then\n    raise exception 'Not allowed' using errcode = '42501';/);
});
test('the answers the database gives today are read as promises kept', () => {
	for (const rows of [0, 1]) assert.equal(verdict(open, { status: 200, rows }).is, 'kept', 'an empty site is still allowed to read');
	assert.equal(verdict(hidden, { status: 200, rows: 0 }).is, 'kept');
	assert.equal(verdict(add, denied('stories')).is, 'kept');
	assert.equal(verdict(keepers, denied('admins')).is, 'kept');
	assert.equal(verdict(keepers, denied('admins', 403)).is, 'kept', 'somebody signed in is refused with another status');
	assert.equal(verdict(call, { status: 401, code: '42501', message: 'Not allowed' }).is, 'kept');
	assert.equal(heard({ status: 401, code: '42501', message: 'Not allowed' }), 'HTTP 401, code 42501: Not allowed');
	assert.equal(heard(denied('admins')), 'HTTP 401, code 42501: permission denied for table admins');
	assert.equal(heard({ status: 200, rows: 0 }), 'HTTP 200');
});
test('rows, an empty list and a refusal are three different things, and each is read from the answer', () => {
	assert.equal(did({ status: 200, rows: 1 }), 'Answered with 1 row');
	assert.equal(did({ status: 200, rows: 2 }), 'Answered with 2 rows');
	assert.equal(did({ status: 200, rows: 0 }), 'Answered with an empty list');
	assert.equal(did(denied('admins')), 'Refused');
	assert.equal(did({ status: 404, code: 'PGRST202' }), 'Refused');
	// A write that went through is not a refusal, whatever the page hoped for.
	for (const status of [200, 201]) assert.equal(did({ status }), 'Accepted');
	for (const status of [0, 429, 500, 503]) assert.equal(did({ status }), 'Did not answer');
});
test('a rule that gave way is said loudly, and a row that was taken loudest', () => {
	assert.deepEqual(verdict(add, { status: 201 }), { is: 'broken', says: 'The database took a row from a visitor. That must never happen.' });
	assert.match(verdict(add, { status: 400, code: '23514', message: 'new row for relation "stories" violates check constraint "stories_body_check"' }).says, /only the table’s own check/);
	// The grant was gone and row level security caught it: refused, but not by the rule the page names.
	for (const g of [{ status: 401, code: '42501', message: 'new row violates row-level security policy for table "stories"' }, { status: 409, code: 'WRITE_CONFLICT' }, { status: 403, code: 'REQUEST_BLOCKED' }])
		assert.equal(verdict(add, g).is, 'broken');
	assert.deepEqual(verdict(hidden, { status: 200, rows: 1 }), { is: 'broken', says: 'Something came back that a visitor must never see.' });
	assert.equal(verdict(keepers, { status: 200, rows: 1 }).is, 'broken');
	assert.equal(verdict(keepers, { status: 200, rows: 0 }).is, 'broken', 'an empty list means the grant is there');
	assert.equal(verdict(open, denied('stories')).is, 'broken');
	// Refused, but for another table than the rule the page names.
	assert.equal(verdict(add, denied('admins')).is, 'broken');
	assert.equal(verdict(keepers, denied('stories')).is, 'broken');
	// The function took the call, or stopped for another reason than the key.
	assert.deepEqual(verdict(call, { status: 200 }), { is: 'broken', says: 'The database took a row from a visitor. That must never happen.' });
	for (const g of [{ status: 400, code: '22023', message: 'Malformed entry' }, denied('stories'), { status: 404, code: 'PGRST202' }]) assert.equal(verdict(call, g).is, 'broken');
});
test('a database that is asleep proves nothing either way', () => {
	for (const q of QUESTIONS) for (const status of [0, 429, 500, 503]) assert.equal(verdict(q, { status }).is, 'silent');
	assert.equal(heard({ status: 0 }), 'Nothing came back');
	assert.equal(heard({ status: 503 }), 'HTTP 503');
});
