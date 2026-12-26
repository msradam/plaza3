import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check } from './check.ts';
import { addressOf, gate, visitors } from './visitor.ts';

test('the address comes without its port, and anything odd falls back to the connection', () => {
	assert.equal(addressOf('203.0.113.7:46532', '10.0.0.1'), '203.0.113.7');
	for (const none of [null, '', 'nonsense', '1.1.1.1, 203.0.113.7:80', ':80']) assert.equal(addressOf(none, '10.0.0.1'), '10.0.0.1');
});
test('one IPv6 network is one visitor, however it is written', () => {
	const a = addressOf('2001:db8:1:2:aaaa:0:0:1:46532', '');
	assert.equal(a, '2001:db8:1:2');
	for (const same of ['2001:0DB8:0001:0002:0:0:0:9:80', '[2001:db8:1:2::5]:443', '2001:db8:1:2:aaaa::1:443']) assert.equal(addressOf(same, ''), a);
	assert.notEqual(a, addressOf('2001:db8:1:3:0:0:0:1:80', ''));
	assert.equal(addressOf('::ffff:203.0.113.7:80', ''), '203.0.113.7');
});
test('a visitor hash needs the secret, changes each day, and gives nothing away', () => {
	const day = new Date('2026-12-21T12:00:00Z'), next = new Date('2026-12-22T00:00:01Z');
	const [today, before] = visitors('s'.repeat(32), '203.0.113.7', day);
	assert.match(today, /^[0-9a-f]{64}$/);
	assert.notEqual(today, before);
	assert.equal(visitors('s'.repeat(32), '203.0.113.7', next)[1], today);
	assert.notEqual(visitors('t'.repeat(32), '203.0.113.7', day)[0], today);
	assert.notEqual(gate('s'.repeat(32)), today);
});

const story = { kind: 'story', id: '11111111-1111-4111-8111-111111111111', place_id: 'n1', moment: 'other', body: 'Somebody made room for me.', quote: 'made room' };
const ask = { kind: 'request', id: story.id, story_id: story.id, reason: 'wrote' };
test('a good story passes and brings nothing extra with it', () => {
	const got = check({ ...story, status: 'approved', example: true, started: 'I asked to sit.', day: 0, part: 'late' });
	assert.ok('entry' in got && !('status' in got.entry) && !('example' in got.entry) && got.entry.day === 0);
	assert.ok('entry' in check(ask) && 'entry' in check({ kind: 'request', id: story.id, place_id: 'n1', reason: 'closed', note: 'x' }));
});
test('anything malformed is refused', () => {
	for (const change of [{ id: 'x' }, { place_id: "n1'" }, { moment: 'toString' }, { body: 'short' }, { body: 'x'.repeat(401), quote: 'xx' }, { quote: 'not there' }, { body: 'Somebody made room\0 for me.' },
		{ body: 'Somebody made room \ud800 for me.' }, { joins: 'x' }, { started: 'abc' }, { day: 7 }, { day: '1' }, { day: 1.5 }, { part: 'constructor' }, { kind: 'admin' }, { body: 'Somebody made room, a@b.com' }, { body: ['x'] }])
		assert.ok('wrong' in check({ ...story, ...change }), JSON.stringify(change));
	for (const change of [{ reason: 'closed' }, { reason: 'toString' }, { place_id: 'n1' }, { note: 'x'.repeat(301) }, { note: 4 }, { story_id: 'x' }, { story_id: null }]) assert.ok('wrong' in check({ ...ask, ...change }), JSON.stringify(change));
	for (const junk of [null, 1, 'x', [], {}]) assert.ok('wrong' in check(junk));
});
