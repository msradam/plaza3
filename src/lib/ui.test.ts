import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FRAMES, MARK, MARKS, SIZE, TURNS } from './sprites.ts';
import type { Area, Kind, Place, Sight, Story } from './data.ts';
import type { Eight } from './moments.ts';
import { asking } from './asks.ts';
import { pickTry, TRIES, trying } from './tries.ts';
import { cityAt, visit } from './city.ts';
import { openNow } from './opening.ts';
import { farFrom, how, onFoot, reason, timed } from './how.ts';
import { beginning, deal, due, daily, few, findAreas, findMarks, fit, followers, keepSpare, keepStart, loadSpare, loadStart, middles, miles, nearest, oneOff, pairs, planHref, sentences, together, unkind, when, type Plan } from './ui.ts';
import { around, arrive, blank, findPlaces, hasContact, headline, KINDS, look, MOOD_LOOK, openFirst, recent, string, titled, type Mine } from './ui.ts';

test('around finds the phrase, or leaves the words whole', () => {
	assert.deepEqual(around('We sat. We laughed.', 'We laughed'), ['We sat. ', 'We laughed', '.']);
	assert.deepEqual(around('We sat.', 'nope'), ['We sat.', '', '']);
});
test('search ignores accents and case, and puts name matches first', () => {
	const p = (id: string, name: string, street?: string) => ({ id, name, street, kind: 'cafe' as const, at: [0, 0] as [number, number] });
	const all = [p('1', 'Big Café'), p('2', 'Cafe Uno'), p('3', 'Joe’s', 'Cafe Street')];
	assert.deepEqual(findPlaces(all, 'cafe').map((x) => x.id), ['2', '1', '3']);
	assert.deepEqual(findPlaces(all, 'joes').map((x) => x.id), ['3']);
	assert.deepEqual(findPlaces(all, ' '), []);
});
test('string', () => {
	const s = string([0, 0], [2, 0], 4);
	assert.deepEqual([s[0], s[4]], [[0, 0], [2, 0]]);
	assert.ok(s[2][1] < 0);
});
test('headline keeps the words and adds only a capital and their own stop', () => {
	assert.equal(headline({ body: 'Lost, then we talked. Fine', quote: 'we talked' }), 'We talked.');
	assert.equal(headline({ body: 'Nobody minded, really', quote: 'Nobody minded' }), 'Nobody minded');
	assert.equal(headline({ body: 'We sat.', quote: 'We sat.' }), 'We sat.');
});
test('a cover looks the same every time, and suits its kind', () => {
	assert.deepEqual(look('game', 'x1'), look('game', 'x1'));
	// Nothing red on orange or yellow on yellow, whether the paint was asked for or not.
	for (const kind of Object.keys(KINDS) as Kind[]) for (let i = 0; i < 60; i++) for (const tint of [undefined, '#ffcf45', '#cdbbff']) {
		const { paint, drawing } = look(kind, `m${i}`, tint);
		assert.ok(!/^#ff(6a|cf)45$/.test(paint) || !/many|mugs|tall|board|pictures/.test(drawing) && !(paint === '#ffcf45' && drawing === 'cup and notebook'), `${kind}: ${drawing} on ${paint}`);
		assert.ok(paint !== '#ff6a45' || !/two seats|^dice|lamp/.test(drawing), `${kind}: ${drawing} on orange`);
	}
	for (let i = 0; i < 50; i++) assert.match(look('library', `s${i}`).drawing, /book|lamp|stack/);
});
test('open first, then unknown, then closed, newest first inside each', () => {
	const item = (id: string, hours?: string) => ({ place: { id, name: id, kind: 'cafe' as const, at: [0, 0] as [number, number], hours } });
	const feed = [item('shut1', '09:00-12:00'), item('open1', '09:00-23:00'), item('unsure1'), item('shut2', '10:00-11:00'), item('open2', '24/7'), item('unsure2', 'by chance')];
	assert.deepEqual(openFirst(feed, new Date('2026-12-21T20:00:00-05:00')).map((x) => x.place.id), ['open1', 'open2', 'unsure1', 'unsure2', 'shut1', 'shut2']);
});
test('contact details are caught, ordinary numbers are not', () => {
	for (const s of ['write to me@home.net', 'call (212) 555-0142 ok', 'call 212.555.0142', '+1 212 555 0142', 'see my-shop.nyc now', 'www.x', 'http://x', 'FOO.COM', 'bit.ly/abc', 't.me/someone', 'find me @someone'])
		assert.ok(hasContact(s), s);
	for (const s of ['212/555/0100', '212\u2013555\u20130100', '212\u00a0555\u00a00100', 'snailband.co', '212/555-0100', '030/12345678', '212 / 555 / 0100', '06/12/34/56/78']) assert.ok(hasContact(s), s);
	for (const s of ['We met @ 7.', 'From 1998 to 2004, then 2011', 'I sat down.Nobody minded.', '9 to 5, table 12', 'He commented. Community!', 'It was 50.5/50 and/or luck', 'We met 12/24/2026 10 pm', 'We got married here 10/12/1998 22 years ago', 'Open since 2019/2020/2021', 'scores 100/100 99/100 100/100', '8/10 9/10 10/10 7/10', 'J.Co donuts', 'We left.Co-workers waved.']) assert.ok(!hasContact(s), s);
});
test('a followed link sets the place, and a pick by hand survives reload and Back', () => {
	let d = arrive(blank(), null, 'A', true);
	assert.equal(d.placeId, 'A');
	d = arrive(d, null, 'B', true);
	assert.equal(d.placeId, 'B');
	d.placeId = 'Q';
	assert.equal(arrive(d, null, 'B', false).placeId, 'Q');
	d = arrive(d, null, 'A', false);
	assert.equal(d.placeId, 'A');
	assert.equal(arrive(d, null, 'B', false).placeId, 'Q');
	assert.equal(arrive(d, null, 'B', true).placeId, 'B');
});
test('copies of waiting stories last 14 days', () => {
	const at = (created_at: string) => ({ created_at }) as Mine;
	assert.equal(recent([at('2026-12-01T00:00:00Z'), at('2026-12-12T00:00:00Z')], Date.parse('2026-12-20T00:00:00Z')).length, 1);
});
test('search reads neighborhood and kind, and forgives one typo', () => {
	const p = (id: string, name: string, kind: Place['kind'], area?: string): Place => ({ id, name, kind, area, at: [0, 0] });
	const all = [p('1', 'Hex & Co.', 'game', 'Union Square'), p('2', 'Kinship', 'cafe', 'Astoria'), p('3', 'Astoria Library', 'library', 'Astoria'), p('4', 'Saraghina', 'cafe', 'Bedford-Stuyvesant')];
	const ids = (q: string) => findPlaces(all, q).map((x) => x.id).join('');
	assert.equal(ids('Astoria'), '32');
	assert.equal(ids('board games'), '1');
	assert.equal(ids('library'), '3');
	assert.equal(ids('cafe astoria'), '2');
	assert.equal(ids('Astroia'), '32');
	assert.equal(ids('bedford stuyvesent'), '4');
	assert.equal(ids('Atsroia'), '');
	assert.equal(ids('hxe'), '');
	assert.ok(oneOff('kinship', 'kinshp') && oneOff('book', 'books') && oneOff('ab', 'ba') && !oneOff('cat', 'dog') && !oneOff('abcd', 'abxy'));
});
test('a plan is asked about from two hours on, oldest first, once a week, until they say', () => {
	const hour = 3_600_000, plan = (id: string, at: number, more: Partial<Plan> = {}): Plan => ({ id, text: 't', place: 'p', at, ...more });
	assert.equal(due([plan('a', 0)], 2 * hour - 1), undefined);
	assert.equal(due([plan('a', 0)], 2 * hour)?.id, 'a');
	assert.equal(due([plan('b', hour), plan('a', 0), plan('c', 9 * hour)], 10 * hour)?.id, 'a');
	assert.equal(due([plan('a', 0)], 31 * 24 * hour), undefined);
	assert.equal(due([plan('a', 0, { asked: 3 * hour })], 170 * hour), undefined);
	assert.equal(due([plan('a', 0, { asked: 3 * hour })], 171 * hour)?.id, 'a');
	// Asked and left alone: it stays for an hour, and comes back after a week.
	assert.deepEqual([3.5, 5, 170, 172].map((h) => due([plan('a', 0, { shown: 3 * hour })], h * hour)?.id), ['a', undefined, undefined, 'a']);
	// One left alone keeps the others waiting too, an answer does not, and a clock that was ahead is forgiven.
	assert.deepEqual([[plan('a', 0, { shown: 3 * hour }), plan('b', 0)], [plan('a', 0, { shown: 3 * hour, asked: 3 * hour }), plan('b', 0)], [plan('a', 0, { shown: 9000 * hour })]].map((x) => due(x, 30 * hour)?.id), [undefined, 'b', 'a']);
	assert.equal(due([plan('a', 0, { shown: 3 * hour, asked: 3 * hour }), plan('b', 0)], 4 * hour), undefined, 'not two in one day');
	assert.equal(due([plan('a', 0, { shown: 3 * hour, asked: 3 * hour }), plan('b', 0)], 4 * hour, (p) => p.id === 'b'), undefined, 'nor one in each city');
	assert.equal(due([plan('a', 0), plan('b', hour)], 9 * hour, (p) => p.id === 'b')?.id, 'b');
	// Friday evening's plan for a museum that opens on Saturday at 11 is no question at 10.
	const friday = Date.parse('2027-01-15T20:30:00-05:00'), dogs = plan('a', friday, { where: { name: 'X', at: [0, 0], hours: 'Mo-Su 11:00-18:00' } });
	assert.deepEqual(['16T10:00', '16T11:40', '16T14:00'].map((t) => due([dogs], Date.parse(`2027-01-${t}:00-05:00`))?.id), [undefined, undefined, 'a']);
	assert.equal(due([plan('a', 0, { went: true }), plan('b', 0, { told: true })], 50 * hour), undefined);
	assert.equal(planHref(plan('book-3@n12', 0, { place: 'n12' })), '/?go=n12&try=book-3&card=1');
	assert.equal(planHref(plan('s1', 0, { story: 's1' })), '/?story=s1&card=1');
});
test('ninety-six short things to try, and only ones that suit the place', () => {
	const all = Object.values(TRIES).flat();
	assert.equal(all.length, 96);
	assert.equal(new Set(all).size, 96);
	for (const t of all) assert.ok(t.length < 60, t);
	assert.equal(trying('book-3', { kind: 'book' }), 'Find the tiniest book on one shelf.');
	assert.equal(trying('any-2', { kind: 'cafe' }), 'Count three shades of blue.');
	for (const bad of ['book-3', 'cafe-0', 'cafe-12', 'cafe-1.5', 'cafe-1-more', 'toString-1', '', null]) assert.equal(trying(bad, { kind: 'cafe' }), null, String(bad));
	for (const kind of Object.keys(KINDS) as Kind[]) for (let r = 0; r < 1; r += 0.01) assert.ok(trying(pickTry({ kind }, r), { kind }));
});
test('a line is about the place first, then a sight close by, then the kind of place', () => {
	const by: Sight = ['mural', 'Paper Chase', -74, 40.7], bare = { kind: 'cafe' } as const, all = (here: Parameters<typeof pickTry>[0], ...more: [mood?: Eight | null, things?: string[], not?: string[]]) => [...new Set(Array.from({ length: 200 }, (_, i) => pickTry(here, i / 200, ...more)))].sort();
	assert.deepEqual(all({ ...bare, by, has: ['cat'] }), ['thing-cat']);
	assert.deepEqual(all({ ...bare, by, has: ['cat'] }, null, [], ['thing-cat']), ['near-1', 'near-2'], 'what they had already gives way');
	assert.deepEqual(all({ ...bare, by }, null, [], ['near-2']), ['near-1']);
	assert.equal(trying('near-1', { ...bare, by }), 'Find the mural “Paper Chase” nearby, then one of its colors in here.');
	assert.equal(trying('near-1', { ...bare, by: ['mural', 'Jazz Mural', 0, 0] }), 'Find “Jazz Mural” nearby, then one of its colors in here.');
	for (const bad of ['near-0', 'near-3', 'near-1x', 'near-toString', 'near']) assert.equal(trying(bad, { ...bare, by }), null, bad);
	assert.equal(trying('near-1', bare), null);
	for (const kind of Object.keys(KINDS) as Kind[]) if (kind !== 'chess') {
		assert.ok(all({ kind }).every((n) => n.startsWith(`${kind}-`)), kind);
		for (const mood of ['communication_activity', 'relationship_initiation'] as const) {
			const said = all({ kind, by, has: ['cat'] }, mood);
			assert.ok(said.length >= 3, kind);
			for (const n of said) assert.match(trying(n, { kind })!, /\b(?:ask|tell|say|whisper)\b.+(?:,|\.|”) /i);
			assert.deepEqual(all({ kind, has: ['cat'] }, mood, ['cat']), ['thing-cat'], 'what they asked for comes first');
		}
		assert.ok(!all({ kind }, 'cognitive_separation').some((n) => Number(n.split('-')[1]) > 8), 'nobody is sent to talk when they want quiet');
	}
});
test('only places surely open for a while are ever dealt', () => {
	const p = (id: string, hours: string | undefined, kind: Place['kind'] = 'cafe', lng = -74): Place => ({ id, name: id, kind, at: [lng, 40.7], hours });
	const now = new Date('2026-12-21T14:00:00-05:00');
	const all = [p('shut', '09:00-12:00'), p('unknown', undefined), p('odd', 'by chance'), p('soon', '09:00-14:30'), p('yes', '09:00-20:00'), p('Food Market', '24/7'), p('books', '09:00-20:00', 'book', -73.8)];
	const seen = new Set<string>();
	for (let i = 0; i < 300; i++) seen.add(deal(all, now)!.place.id);
	assert.deepEqual([...seen].sort(), ['books', 'yes']);
	assert.equal(deal(all.slice(0, 4), now), null);
	// On a holiday the usual hours have to do, but not for a library or for a place that says it closes.
	const holiday = new Date('2027-01-18T14:00:00-05:00');
	assert.equal(deal([...all.slice(0, 4), p('open', '09:00-20:00')], holiday)!.place.id, 'open');
	assert.equal(deal([...all.slice(0, 4), p('stacks', '09:00-20:00', 'library'), { ...p('off', '09:00-20:00'), off: 1 }], holiday), null);
	for (let i = 0; i < 30; i++) {
		assert.equal(deal(all, now, { not: ['yes'] })!.place.id, 'books');
		assert.equal(deal(all, now, { from: [-74, 40.7] })!.place.id, 'yes');
		assert.equal(deal(all, now, { order: ['shut', 'books', 'odd', 'yes'] })!.place.id, 'books');
	}
	assert.ok(deal(all, now, { not: ['yes', 'books'] }), 'starts over once every place has been dealt');
});
test('a string needs two real notes, two places and one kind of moment', () => {
	const s = (id: string, place_id: string, joins: string | null, more: object = {}) => ({ id, place_id, joins, moment: 'playful_mood', example: false, ...more }) as Story;
	const a = s('a', 'p1', null), ids = (...some: (Story | Mine)[]) => pairs(some).map((x) => x.id);
	assert.deepEqual(ids(a, s('b', 'p2', 'a')), ['b']);
	assert.deepEqual(ids(a, s('b', 'p1', 'a')), []);
	assert.deepEqual(ids(a, s('b', 'p2', 'a', { moment: 'equalizer' })), []);
	assert.deepEqual(ids(a, s('b', 'p2', 'a', { example: true })), []);
	assert.deepEqual(ids({ ...a, example: true }, s('b', 'p2', 'a')), []);
	assert.deepEqual(ids(a, s('b', 'p2', 'a', { waiting: true })), []);
	assert.deepEqual(ids(s('b', 'p2', 'gone')), []);
});
test('a note that was just published is there once, as the public one', () => {
	const s = (id: string, created_at: string, more = {}) => ({ id, created_at, ...more });
	const all = together([s('a', '2', { waiting: true }), s('c', '3', { waiting: true })] as Mine[], [s('a', '2'), s('b', '1')] as Story[]);
	assert.deepEqual(all.map((x) => [x.id, 'waiting' in x]), [['c', true], ['a', false], ['b', false]]);
});
test('sentences are exact pieces of the note', () => {
	const body = 'I tried it, and laughed. “Again!” she said…\nThen we left';
	assert.deepEqual(sentences('猫が膝に乗ってきた。店の人が「またか！」と笑った。'), ['猫が膝に乗ってきた。', '店の人が「またか！」と笑った。']);
	assert.deepEqual(sentences('老板说：“你好。”然后大家都笑了。真好。'), ['老板说：“你好。”然后大家都笑了。', '真好。']);
	assert.deepEqual(sentences(body), ['I tried it, and laughed.', '“Again!”', 'she said…', 'Then we left']);
	for (const s of sentences(body)) assert.ok(body.includes(s));
	assert.deepEqual(sentences('...'), []);
	assert.deepEqual(sentences('I came at 7 p.m. and left at midnight. The tea was $4.50. Dr. Kim and J. Lee won. So did I. Then it was 9 p.m. We left.'), ['I came at 7 p.m. and left at midnight.', 'The tea was $4.50.', 'Dr. Kim and J. Lee won.', 'So did I.', 'Then it was 9 p.m.', 'We left.']);
});
test('neighborhoods are found by the start of a word, if they have places', () => {
	const areas = [['East Village', 0, 0], ['Astoria', 0, 0], ['Emptyville', 0, 0]] as Area[], all = [{ name: 'One', area: 'East Village' }, { name: 'Two', area: 'Astoria' }] as Place[];
	const names = (q: string) => findAreas(areas, all, q).map((x) => x[0]);
	assert.deepEqual(names('vill'), ['East Village']);
	assert.deepEqual(names('ast'), ['Astoria']);
	assert.deepEqual(names('empty'), []);
	assert.deepEqual(names('a'), []);
	assert.deepEqual(['Astroia', 'Eats Village', 'Astorias bar', 'Vilage'].map((q) => names(q).join()), ['Astoria', 'East Village', '', ''], 'one typo in each word');
	assert.deepEqual(findAreas(areas, [...all, { name: 'Astria Books', area: 'Astoria' } as Place], 'astria'), [], 'a place called that comes first');
});
test('landmarks are found by name, unless the place itself is here, and so is a place by its whole name', () => {
	const marks = [['The Space Needle', 0, 0, '', ['Needle']], ['Boston Common', 0, 0, '', ['The Common']], ['The Whitney Museum', 0, 0]] as Area[];
	const all = ['Whitney Museum of American Art', 'Common Ground', 'The Coffee Shop', 'Joe’s Two', 'Twin Cafe', 'Twin Cafe'].map((name, i) => ({ name, at: [0, 0], kind: i ? 'cafe' : 'museum' })) as unknown as Place[];
	all.push({ name: 'Boston Common Coffee', at: [0, 1] } as Place);
	const marked = (q: string) => findMarks(marks, all, q, findPlaces(all, q)).map((x) => x[0]).join();
	assert.deepEqual(['space nee', 'Space Neddle', 'the common', 'whitney', 'zz'].map(marked), ['The Space Needle', 'The Space Needle', 'Boston Common', '', '']);
	assert.deepEqual(['joes two', 'Common Ground!', 'the coffee shop', 'twin cafe', 'common', 'the snakes and lattes please'].map((q) => titled([...all, { name: 'Snakes & Lattes' } as Place], q)?.name ?? ''), ['Joe’s Two', 'Common Ground', '', '', '', 'Snakes & Lattes']);
});
test('followers come oldest first, through every step, even in a loop', () => {
	const s = (id: string, joins: string | null, created_at: string) => ({ id, joins, created_at });
	const all = [s('d', 'b', '4'), s('c', 'a', '3'), s('b', 'a', '2'), s('x', null, '1'), s('a', null, '1')];
	assert.deepEqual(followers('a', all).map((x) => x.id), ['b', 'c', 'd']);
	assert.deepEqual(followers('x', all), []);
	assert.deepEqual(followers('a', [s('a', 'b', '1'), s('b', 'a', '1')]).map((x) => x.id), ['b']);
});
test('near me: open places by distance, and what to do when no hours are known', () => {
	const p = (id: string, lng: number, hours?: string): Place => ({ id, name: id, kind: 'cafe', at: [lng, 40.7], hours });
	const all = [p('far', -73.9, '24/7'), p('shut', -74, '09:00-10:00'), p('close', -73.99, '24/7'), p('unsure', -74.0)];
	const monday = new Date('2026-12-21T14:00:00-05:00'), christmas = new Date('2026-12-25T14:00:00-05:00');
	assert.deepEqual(nearest(all, [-74, 40.7], monday).found.map((x) => x.place.id), ['close', 'far']);
	assert.deepEqual(nearest(all, [-74, 40.7], christmas).found.map((x) => x.place.id), ['close', 'far'], 'the usual hours on a holiday');
	const sure = nearest([p('shut', -74, '09:00-10:00'), p('unsure', -74.0)], [-74, 40.7], monday);
	assert.equal(sure.sure, false);
	assert.deepEqual(sure.found.map((x) => x.place.id), ['unsure']);
	assert.ok(Math.abs(miles([-73.9857, 40.7484], [-73.9969, 40.7061]) - 2.98) < 0.05);
});
test('how it started, in words', () => {
	const s = (started: string | null, day: number | null, part: Story['part']) => beginning({ started, day, part });
	assert.equal(s('I asked what everyone was playing.', 5, 'evening'), 'Friday evening. I asked what everyone was playing.');
	assert.equal(s('I asked', null, null), 'I asked.');
	assert.equal(s(null, 0, 'late'), 'Sunday, late at night.');
	assert.equal(s(null, null, 'morning'), 'In the morning.');
	assert.equal(s(null, null, null), '');
	assert.equal(when({ day: 0 }), 'Sunday');
});

test('a few places to start with are open, spread out and of each kind', () => {
	const make = (id: string, kind: string, hours?: string) => ({ id, name: id, kind, at: [-74, 40.7], hours }) as never;
	const open = 'Mo-Su 08:00-22:00', monday = new Date('2026-12-21T14:00:00-05:00');
	const all: Place[] = [make('shut', 'book', 'Mo-Su 02:00-03:00'), make('book', 'book', open), ...Array.from({ length: 8 }, (_, i) => make(`n${i * 37}`, 'cafe', open)), make('unsure', 'library')];
	const day = (n: number) => few(all, new Date(monday.getTime() + n * 86_400_000)).map((p) => p.id);
	assert.deepEqual([day(0).length, day(0)[0], day(0).join()], [3, 'book', few(all, new Date(monday.getTime() + 60_000)).map((p) => p.id).join()]);
	assert.ok(new Set([0, 1, 2, 3, 4].map((n) => day(n).join())).size > 2, 'others on other days');
	for (let n = 0; n < 6; n++) for (const shut of all) if (!day(n).includes(shut.id)) assert.equal(few(all.filter((p) => p !== shut), new Date(monday.getTime() + n * 86_400_000)).map((p: Place) => p.id).join(), day(n).join(), 'a shop that closes does not change the others');
	const cat = { id: 'n12', kind: 'cafe', has: ['yard'] } as Place, tries = [0, 1, 2, 3, 4, 5].map((n) => daily(cat, new Date(monday.getTime() + n * 86_400_000)));
	assert.ok(tries.every((t) => trying(t, cat) && t !== 'thing-yard') && new Set(tries).size > 2 && daily(cat, monday) === tries[0] && daily(cat, monday, null, tries) !== tries[0]);
});

test('the places on the front page do not all get the same thing to try day after day', () => {
	const all = Array.from({ length: 300 }, (_, i) => ({ id: `n${4_000_000_007 + i * 7919}`, name: `${i}`, kind: 'cafe', at: [-74, 40.7], hours: 'Mo-Su 08:00-22:00' }) as Place);
	const told = Array.from({ length: 20 }, (_, n) => new Date(Date.parse('2027-01-11T14:00:00-05:00') + n * 86_400_000)).map((at) => daily(few(all, at)[0], at));
	assert.ok(new Set(told).size > 8, told.join());
});

test('hours follow the clock of the city, and links stay in it', () => {
	const five = new Date('2026-12-21T09:30:00-05:00'); // 6:30 in Los Angeles
	assert.equal(openNow('Mo-Su 08:00-22:00', five), true);
	assert.equal(planHref({ id: 'book-3@n12', place: 'n12', text: '', at: 0 }), '/?go=n12&try=book-3&card=1');
	visit('la');
	assert.equal(openNow('Mo-Su 08:00-22:00', five), false);
	assert.equal(planHref({ id: 'book-3@n12', place: 'n12', text: '', at: 0 }), '/la?go=n12&try=book-3&card=1');
	assert.equal(visit('nowhere').slug, 'nyc');
	assert.equal(cityAt([-87.65, 41.9])?.slug, 'chicago');
	assert.equal(cityAt([-0.1, 51.5]), undefined);
});

test('what somebody names or feels like shapes what is dealt', () => {
	for (let r = 0; r < 1; r += 0.01) assert.ok(!['library-5', 'library-7'].includes(pickTry({ kind: 'library' }, r, 'playful_mood')));
	assert.equal(asking('book-3@n1', 'Unnameable Books'), 'Did you find the tiniest book at Unnameable Books?');
	assert.equal(asking('0000-1', 'X'), 'Did you make it to X?');
	const now = new Date('2026-12-21T14:00:00-05:00'), make = (id: string, kind: string) => ({ id, name: id, kind, at: [-74, 40.7], hours: 'Mo-Su 00:00-24:00' }) as never;
	const all = [make('c', 'cafe'), make('l', 'library'), make('g', 'game')];
	for (let i = 0; i < 40; i++) assert.equal(deal(all, now, { kinds: ['game'], order: ['l', 'c', 'g'] })!.place.id, 'g');
	assert.notEqual(deal(all, now, { kinds: ['game'], not: ['g'] })!.place.id, 'g', 'other kinds once those are used up');
	for (const kind of ['book', 'cafe', 'library', 'game', 'any'] as const) TRIES[kind].forEach((_, i) => assert.match(asking(`${kind}-${i + 1}@n1`, 'X'), /^Did you (?!make it).+ at X\?$/));
});

test('a deal stays close, leaves time, and never gives what was refused', () => {
	const now = new Date('2026-12-21T14:00:00-05:00'), HARLEM = ['Harlem', -73.95, 40.81] as Area;
	/** `north` is in miles from the middle of Harlem. */
	const p = (id: string, north: number, more: Partial<Place> = {}): Place => ({ id, name: id, kind: 'cafe', at: [-73.95, 40.81 + north / 69.1], hours: 'Mo-Su 09:00-22:00', ...more });
	const each = (some: Place[], want: Parameters<typeof deal>[2]) => new Set(Array.from({ length: 60 }, () => deal(some, now, want)?.place.id));
	const all = [p('in', 0.9, { area: 'Harlem' }), p('next', 0.6, { area: 'Other' }), p('two', 1.5, { area: 'Third' }), p('far', 5), p('book', 1.4, { kind: 'book' }), p('brief', 0.1, { area: 'Harlem', hours: 'Mo-Su 09:00-15:00' })];
	assert.deepEqual([...each(all, { areas: [HARLEM] })], ['in'], 'in the neighborhood before next to it, and not one about to close');
	assert.deepEqual([...each(all, { areas: [HARLEM], not: ['in'] })], ['next']);
	assert.deepEqual([...each([all[5]], { areas: [HARLEM] })], ['brief'], 'the brief one when there is no other');
	assert.deepEqual([...each(all, { areas: [HARLEM], refused: ['cafe'] })], ['book']);
	assert.equal(deal(all, now, { refused: ['cafe', 'book'] }), null);
	// A way in comes before the kind of place, before a patio, and before a place that is known to have none.
	const ramp = p('ramp', 0.3, { area: 'Harlem', chair: 'yes' }), stairs = p('stairs', 0.2, { kind: 'museum', area: 'Harlem', chair: 'no' }), yard = p('yard', 0.2, { area: 'Harlem', has: ['yard'] }), city = { city: 'New York', has: new Set(['cafe', 'museum', 'book'] as const) };
	const told = (some: Place[], want: Parameters<typeof deal>[2]) => [...new Set(Array.from({ length: 60 }, () => { const got = deal(some, now, { areas: [HARLEM], ...want })!; return `${got.place.id}: ${reason(got, { ...want, ...city })}`; }))].join(' / ');
	assert.equal(told([ramp, stairs], { kinds: ['museum'], things: ['chair'] }), 'ramp: We found no museums with wheelchair access open near Harlem. Here is a cafe in Harlem instead. The map lists wheelchair access.');
	assert.equal(told([ramp, yard], { kinds: ['cafe'], things: ['yard', 'chair'] }), 'ramp: We found no cafes open near Harlem with wheelchair access and a patio or garden together. A cafe in Harlem. The map lists wheelchair access.');
	assert.equal(told([yard, stairs], { kinds: ['museum'], things: ['chair'] }), 'yard: We found no museums, or anywhere else, with wheelchair access open near Harlem. Here is a cafe in Harlem instead.');
	// "Apart from what you said no to" is about places as near as those we looked at. The page hands over an iterator, which can be read once.
	const piano = (north: number) => deal(new Map([p('in', 0.2, { area: 'Harlem' }), p('piano', north, { kind: 'book', area: 'Other', has: ['piano'] })].map((x) => [x.id, x])).values(), now, { areas: [HARLEM], refused: ['book'], things: ['piano'] })!;
	assert.deepEqual([piano(0.5), piano(9)].map((x) => [x.nowhere.join(), x.spurned]), [['piano', true], ['piano', false]]);
	assert.deepEqual([...each([p('a1', 1, { name: 'A' }), p('a2', 1, { name: 'A' }), p('b', 1)], { not: ['a1'] })], ['b'], 'not another branch of the one they just saw');
	assert.deepEqual([...each([p('a1', 1, { name: 'A' }), p('a2', 1, { name: 'A' })], { not: ['a1'] })], ['a2'], 'unless that is all there is');
	assert.deepEqual([...each(all, { avoid: ['Harlem', 'Other'], from: [-73.95, 40.81], refused: ['book'] })], ['two'], 'and nowhere without a neighborhood, since it may be in there');
	assert.deepEqual([...each([p('late', 0.45, { hours: 'Mo-Su 09:00-14:50' })], { from: [-73.95, 40.81] })], [undefined], 'the walk has to fit too');
	assert.deepEqual([...each([p('b', 5), p('a', 4)], { areas: [HARLEM] })], ['a'], 'only the nearest beyond two miles');
	assert.deepEqual([...each([p('far off', 7, { hours: 'Mo-Su 09:00-16:30' })], { from: [-73.95, 40.81] })], ['far off'], 'nobody walks seven miles, so the walk is not counted that far');
	assert.deepEqual([...each([p('b', 5), p('a', 4), p('c', 1)], { areas: [HARLEM], not: ['c', 'a'] })], ['b'], 'and then the next nearest, not the same ones again');
	const patio = (when: string, things: string[] = [], tried: string[] = []) => Array.from({ length: 300 }, () => deal([p('x', 1, { has: ['yard'], hours: '24/7' })], new Date(when), { things, tried })!.name).filter((n) => n === 'thing-yard').length;
	assert.ok(patio('2027-01-12T17:30:00-05:00', [], [...TRIES.cafe, ...TRIES.any].map((_, i) => (i < 8 ? `cafe-${i + 1}` : `any-${i - 7}`))) < 10 && patio('2027-01-12T22:30:00-05:00') < 10 && patio('2027-01-13T00:30:00-05:00') < 10 && patio('2027-07-12T22:30:00-04:00') > 150 && patio('2027-01-12T22:30:00-05:00', ['yard']) === 300, 'no patio on a winter night, unless they asked');
	// One bookstore among forty cafes is not every third answer.
	const lone = [p('shop', 1, { kind: 'book' }), ...Array.from({ length: 40 }, (_, i) => p(`c${i}`, 1))], often = Array.from({ length: 2000 }, () => deal(lone, now)!.place.id).filter((x) => x === 'shop').length;
	assert.ok(often > 150 && often < 480, `the only bookstore came up ${often} of 2000 times`);
	const tried = TRIES.cafe.slice(1).map((_, i) => `cafe-${i + 2}`);
	assert.ok(Array.from({ length: 300 }, () => deal([p('x', 1)], now, { tried })!.name).filter((n) => tried.includes(n)).length < 30, 'a suggestion they have had gives way to one they have not');
	const old = [p('old', 0.1, { edited: '2021-03' }), p('new', 0.1, { edited: '2026-03' })];
	const many = Array.from({ length: 2000 }, () => deal(old, now)!.place.id).filter((x) => x === 'old').length;
	assert.ok(many > 300 && many < 700, `old hours come up less often, ${many} of 2000`);
	const says = (some: Place[], want: Parameters<typeof deal>[2] = {}) => reason(deal(some, now, want)!, { ...want, city: 'New York', has: new Set(['cafe', 'book', 'library']) });
	const one = [p('in', 0.2, { area: 'Harlem' })];
	assert.equal(says(one), '');
	assert.equal(says(one, { borough: { name: 'Manhattan', areas: ['Harlem'] } }), 'A cafe in Manhattan.');
	assert.equal(deal(one, now, { borough: { name: 'Queens', areas: ['Astoria'] } }), null);
	assert.equal(says(one, { kinds: ['cafe'], areas: [HARLEM], mood: 'playful_mood', order: ['in'] }), 'A cafe in Harlem. Maybe good for a laugh.');
	assert.equal(says(one, { mood: 'playful_mood', order: ['x', 'y', 'z', 'in'] }), '', 'a place that suits a mood less than most is not said to suit it');
	assert.equal(says(one, { kinds: ['game', 'library'] }), 'We have no game cafes in New York. We found no libraries open right now. Here is a cafe instead.');
	assert.equal(says(one, { from: [-73.95, 40.81] }), 'A cafe 0.2 miles from you.');
	const vague = (from: [number, number]) => reason(deal(one, now, { from })!, { city: 'New York', has: new Set(['cafe']), rough: true });
	assert.equal(vague([-73.95, 40.81]), 'A cafe near you.');
	assert.match(vague([-73.95, 40.91]), /^A cafe about [67] miles from you\.$/);
	assert.equal(says([all[4], ...one], { areas: [HARLEM], refused: ['cafe'] }), 'Not a cafe, 1.4 miles from Harlem.');
	assert.equal(says([all[4], ...one], { kinds: ['cafe'], not: ['in'] }), 'You have seen the cafes open right now. Here is a bookstore instead.');
});
test('every drawing and symbol has its sheet of frames', () => {
	const size = (name: string) => { const file = readFileSync(`static/art/${name}.png`); return [file.readUInt32BE(16), file.readUInt32BE(20)]; };
	const drawings = new Set([...Object.values(MOOD_LOOK).map((l) => l.drawing), 'seats', ...(Object.keys(KINDS) as Kind[]).flatMap((kind) => Array.from({ length: 60 }, (_, i) => look(kind, `p${i}`).drawing))]);
	assert.equal(drawings.size, 22);
	for (const d of drawings) assert.deepEqual(size(d.replaceAll(' ', '-')), [SIZE[0], SIZE[1] * FRAMES], d);
	for (const m of MARKS) assert.deepEqual(size(`mark-${m}`), [MARK, MARK * TURNS], m);
});

test('a kind we have no moods for says so, and somebody who wants a break is not sent to sing', () => {
	const bar = { id: 'b1', name: 'A', kind: 'bar', at: [0, 0], hours: '24/7', has: ['karaoke'] } as unknown as Place, now = new Date('2027-01-11T20:00:00-05:00');
	const want = { kinds: ['bar' as const], mood: 'cognitive_separation' as const, order: [] }, got = deal([bar], now, want)!;
	assert.match(reason(got, { ...want, city: 'New York', has: new Set(['bar']) }), /We cannot tell which bars suit a mood\.$/);
	assert.notEqual(got.name, 'thing-karaoke');
	assert.equal(deal([bar], now, { kinds: ['bar'], random: () => 0 })!.name, 'thing-karaoke');
});

test('a mood and a bar gives any bar, not the only one that has moods', () => {
	const bar = (id: string, more = {}) => ({ id, name: `${id} Brewing`, kind: 'bar', at: [0, 0], hours: '24/7', ...more }) as unknown as Place, now = new Date('2027-01-11T20:00:00-05:00');
	const some = ['a', 'b', 'c', 'd'].map((id) => bar(id)), want = { kinds: ['bar' as const], mood: 'playful_mood' as const, order: ['a'] };
	const got = Array.from({ length: 60 }, () => deal(some, now, want)!);
	assert.equal(new Set(got.map((g) => g.place.id)).size, 4);
	assert.ok(got.every((g) => !g.mood));
	const say = (want: Parameters<typeof deal>[2]) => reason(deal(some, now, want)!, { ...want, city: 'New York', has: new Set(['bar']) });
	assert.equal(say({ ...want, things: ['brew'] }), 'A brewery.');
	assert.equal(say({ ...want, things: ['pool'] }), 'We found no bars with a pool table open right now. A bar.');
});

test('a card says how far it is from where deals start, and the walk when it is one', () => {
	assert.equal(farFrom(0.4), '0.4 miles from you, about 10 minutes on foot');
	assert.equal(farFrom(0.04), 'Right by you');
	assert.equal(farFrom(1.2), '1.2 miles from you, about 30 minutes on foot');
	assert.equal(farFrom(1.26), '1.3 miles from you', 'past half an hour only the miles are said');
	assert.equal(farFrom(0.3, 'the middle of NoHo'), '0.3 miles from the middle of NoHo, about 8 minutes on foot');
	assert.equal(farFrom(0.02, 'the middle of NoHo'), 'Right in the middle of NoHo');
	assert.deepEqual([onFoot(0.04), onFoot(1), onFoot(3)], ['', 'about 25 minutes on foot', '']);
});
test('a neighborhood is measured from the middle of its places', () => {
	const at = (area: string | undefined, x: number, y: number) => ({ area, at: [x, y] }) as Place;
	assert.deepEqual([...middles([at('NoHo', 0, 0), at('Astoria', 2, 2), at('Astoria', 4, 0), at(undefined, 9, 9)])], [['Astoria', [3, 1]], ['NoHo', [0, 0]]]);
});
test('where deals start is kept for the city it was chosen in, and never as a place on the map', () => {
	const kept = new Map<string, string>();
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) } });
	try {
		visit(undefined);
		assert.equal(loadStart(), '');
		keepStart('NoHo');
		assert.equal(loadStart(), 'NoHo');
		visit('chicago');
		assert.equal(loadStart(), '', 'NoHo is not in Chicago');
		keepStart('me');
		assert.deepEqual([...kept.values()], ['["me","chicago"]'], 'only that they chose it');
		visit(undefined);
		assert.equal(loadStart(), 'me');
		keepStart('');
		assert.equal(loadStart(), '');
	} finally { visit(undefined); Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('no kind is dealt three times running while another fits, and a place dealt on this device before waits its turn', () => {
	const now = new Date('2027-01-11T14:00:00-05:00'), p = (id: string, kind: Kind) => ({ id, name: id, kind, at: [-73.95, 40.81], hours: 'Mo-Su 09:00-23:00' }) as Place;
	const all = (['cafe', 'book', 'bar'] as const).flatMap((kind) => Array.from({ length: 8 }, (_, i) => p(`${kind}${i}`, kind)));
	// A draw that always lands on the same kind is the worst luck there is.
	for (const random of [() => 0, () => 0.999, Math.random]) {
		const not: string[] = [], kinds: Kind[] = [];
		for (let i = 0; i < 16; i++) { const found = deal(all, now, { kinds: ['cafe', 'book', 'bar'], not, random })!; not.push(found.place.id); kinds.push(found.place.kind); }
		assert.equal(new Set(not).size, 16, 'and no place twice');
		assert.ok(kinds.every((k, i) => i < 2 || k !== kinds[i - 1] || k !== kinds[i - 2]), kinds.join(' '));
	}
	const cafes = all.slice(0, 8), third = deal(cafes, now, { not: ['cafe0', 'cafe1'] })!;
	assert.equal(third.place.kind, 'cafe', 'the same kind again when it is the only one');
	assert.equal(third.rested, undefined);
	// Bars are out before 5 pm, so the bookstores are what is left.
	const rested = deal(all, now, { not: ['cafe0', 'cafe1'], random: () => 0 })!;
	assert.deepEqual([rested.place.kind, rested.rested, rested.steps.at(-1)], ['book', 'cafe', { what: 'drawn', n: 8, as: 'book' }]);
	assert.equal(how(rested, 'New York'), '24 places in New York.\n16 after leaving out bars, since it is before 5 pm.\n14 you have not seen yet.\n8 of them bookstores, after drawing a kind at random.\nCafes sat this one out, after two in a row.\nOne drawn.');

	const three = cafes.slice(0, 3);
	for (let i = 0; i < 20; i++) assert.equal(deal(three, now, { seen: ['cafe0', 'cafe2'] })!.place.id, 'cafe1', 'the one this device has not had');
	const fresh = deal(three, now, { seen: ['cafe0', 'cafe2'] })!;
	assert.deepEqual([fresh.steps, fresh.unmet], [[{ what: 'all', n: 3 }], 1], 'the counts stay true, and the last one says what the device had a part in');
	assert.equal(how(fresh, 'New York'), '3 places in New York.\n1 not dealt on this device before.\nOne drawn.');
	const round = new Set(Array.from({ length: 60 }, () => deal(three, now, { seen: ['cafe0', 'cafe1', 'cafe2'] })!.place.id));
	assert.equal(round.size, 3, 'once the open ones run out, any of them');
	assert.notEqual(deal(three, now, { seen: ['cafe0', 'cafe1', 'cafe2'], not: ['cafe1'] })!.place.id, 'cafe1', 'but still not the one they just saw');
	// A kind whose places this device has all had gives way to the kinds with something new.
	const mixed = [...three, p('book0', 'book')];
	for (let i = 0; i < 20; i++) assert.equal(deal(mixed, now, { seen: ['book0'] })!.place.kind, 'cafe');
});

test('the minutes somebody has must hold the walk both ways and a stay of 20 or more', () => {
	// The walk is the one the card says: 0.4 miles is about 10 minutes, at 25 to the mile along a straight line.
	assert.match(farFrom(0.4), /about 10 minutes on foot$/);
	assert.deepEqual(fit(60, 300, 0.4), { walk: 10, there: 40, shut: false });
	assert.deepEqual(fit(30, 300, 0.2), { walk: 5, there: 20, shut: false });
	assert.equal(fit(30, 300, 0.9), null, 'a limit shorter than the walk there and back');
	assert.equal(fit(30, 300, 0.3), null, 'eight minutes each way leaves 14');
	// An hour reaches four fifths of a mile and no further, since the streets are longer than the line.
	assert.deepEqual([fit(60, 300, 0.8), fit(60, 300, 0.9)], [{ walk: 20, there: 20, shut: false }, null]);
	// A place that closes inside the stay is worth going to while 20 minutes are left there, and the line says that it closes first.
	assert.deepEqual(fit(90, 50, 0.5), { walk: 13, there: 37, shut: true });
	assert.equal(fit(90, 45, 1.4), null, 'it closes 10 minutes after they get there');
	// With no start there is no walk to count, and the 45 minutes every dealt place has left are always enough.
	assert.deepEqual([fit(30, 45, null), fit(90, 45, null)], [{ walk: null, there: 30, shut: false }, { walk: null, there: 45, shut: true }]);
	assert.equal(timed({ spare: 60, walk: 8, there: 44, shut: false }), 'About 8 minutes each way on foot. That leaves 44 minutes there.');
	assert.equal(timed({ spare: 90, walk: 10, there: 40, shut: true }), 'About 10 minutes each way on foot. It closes first, which leaves 40 minutes there.');
	assert.equal(timed({ spare: 30, walk: 0, there: 30, shut: false }), 'No walk to speak of. That leaves 30 minutes there.');
	assert.equal(timed({ spare: 30, walk: null, there: 30, shut: false }), 'No walk is counted here. It is open for all 30 of your minutes.');
	assert.equal(timed({ spare: 90, walk: null, there: 45, shut: true }), 'No walk is counted here. It closes first, after 45 of your 90 minutes.');
});
test('a deal keeps to the minutes somebody has, counts what that left out, and says what the card will', () => {
	const now = new Date('2026-12-21T14:00:00-05:00'), HARLEM = ['Harlem', -73.95, 40.81] as Area, me = { from: [-73.95, 40.81] as [number, number] };
	const p = (id: string, north: number, more: Partial<Place> = {}): Place => ({ id, name: id, kind: 'cafe', at: [-73.95, 40.81 + north / 69.1], hours: 'Mo-Su 09:00-22:00', ...more });
	const each = (some: Place[], at: Date, want: Parameters<typeof deal>[2]) => [...new Set(Array.from({ length: 60 }, () => deal(some, at, want)?.place.id))].sort();
	const all = [p('door', 0.2), p('walk', 0.7), p('brief', 0.1, { hours: 'Mo-Su 09:00-15:00' })];
	for (const start of [me, { areas: [HARLEM] }]) {
		assert.deepEqual(each(all, now, { ...start, spare: 30 }), ['brief', 'door'], 'with half an hour, nothing 18 minutes away, and no need for 90 minutes of opening');
		assert.deepEqual([each(all, now, { ...start, spare: 90 }), each(all, now, start)], [['door'], ['door']], 'with 90 minutes or no limit, the one about to close gives way as before');
		assert.equal(deal([all[1]], now, { ...start, spare: 30 }), null);
	}
	const got = deal(all, now, { ...me, spare: 60, not: ['door', 'brief'] })!;
	assert.deepEqual([got.place.id, got.time], ['walk', { spare: 60, walk: 18, there: 24, shut: false }]);
	assert.equal(deal(all, now, me)!.time, undefined);
	const tight = deal(all, now, { areas: [HARLEM], spare: 30, kinds: ['book'] })!, said = how(tight, 'New York', { areas: [HARLEM] });
	assert.match(said, /^3 places in New York\.\n2 that fit in your 30 minutes, with the walk there and back and 20 minutes or more there\.\n/);
	assert.match(reason(tight, { kinds: ['book'], city: 'New York', has: new Set(['cafe', 'book'] as const) }), /^We found no bookstores open near Harlem within your 30 minutes\. /);
	assert.match(how(deal(all, now, { ...me, spare: 60 })!, 'New York'), /\n1 after keeping to those open for 60 minutes or more\.\n/);
	// No start, or one the device only knows roughly: no walk is counted, so the limit takes no place away and no step says it did.
	for (const start of [{}, { ...me, rough: true }]) {
		const far = deal([all[1]], now, { ...start, spare: 30 })!;
		assert.deepEqual([far.time, far.steps.some((s) => s.what === 'time')], [{ spare: 30, walk: null, there: 30, shut: false }, false]);
	}
	assert.deepEqual(deal([all[2]], now, { spare: 90 })!.time, { spare: 90, walk: null, there: 60, shut: true }, 'a place closing inside the stay');
	// Past midnight: a quarter to midnight on a Tuesday, at a bar that closes at one.
	const bar = p('bar', 0.4, { kind: 'bar', hours: 'Mo-Su 18:00-01:00' }), night = new Date('2027-01-12T23:45:00-05:00');
	assert.deepEqual(deal([bar], night, { ...me, spare: 90 })!.time, { spare: 90, walk: 10, there: 65, shut: true });
	assert.deepEqual(deal([bar], night, { ...me, spare: 60 })!.time, { spare: 60, walk: 10, there: 40, shut: false });
	assert.equal(deal([bar], new Date('2027-01-13T00:20:00-05:00'), { ...me, spare: 30 }), null, 'forty minutes are not long enough for anybody');
	// The day the clocks change, the closing time is read by the city's new clock: two in the afternoon is 18:00 UTC, not 19:00.
	const sunday = p('sunday', 0.4, { hours: 'Mo-Su 09:00-15:00' });
	assert.deepEqual(deal([sunday], new Date('2027-03-14T18:00:00Z'), { ...me, spare: 90 })!.time, { spare: 90, walk: 10, there: 50, shut: true });
	assert.deepEqual(deal([sunday], new Date('2027-11-07T19:00:00Z'), { ...me, spare: 90 })!.time, { spare: 90, walk: 10, there: 50, shut: true });
});
test('how long they have is kept as the choice alone, and anything else kept there is no limit', () => {
	const kept = new Map<string, string>();
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) } });
	try {
		assert.equal(loadSpare(), 0);
		keepSpare(60);
		assert.deepEqual([loadSpare(), [...kept]], [60, [['third-plaza:spare', '[60]']]]);
		kept.set('third-plaza:spare', '[45]');
		assert.equal(loadSpare(), 0);
		keepSpare(0);
		assert.deepEqual([loadSpare(), kept.get('third-plaza:spare')], [0, '[]']);
	} finally { Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('nobody is sent to a patio or a roof in winter, except in Los Angeles', () => {
	const noon = (day: string) => new Date(`${day}T20:00:00Z`), out = ['thing-yard', 'thing-roof'];
	try {
		visit('nyc');
		for (const day of ['2026-12-08', '2027-01-20', '2027-02-27']) assert.deepEqual(unkind(noon(day)), out, day);
		// Spring and fall afternoons are fine, and their evenings are not.
		for (const day of ['2026-11-10', '2027-03-10', '2027-04-20']) assert.deepEqual(unkind(noon(day)), [], day);
		assert.deepEqual(unkind(new Date('2026-11-10T23:30:00Z')), out);
		assert.deepEqual(unkind(noon('2026-07-04')), ['thing-fire']);
		visit('la');
		assert.deepEqual(unkind(noon('2027-01-20')), []);
	} finally { visit('nyc'); }
});
