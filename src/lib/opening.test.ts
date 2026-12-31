import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { visit } from './city.ts';
import { check, dated, doors, holiday, hoursOf, openFor, opening, openLikely, parseWeek } from './opening.ts';

// December 2026 in New York is five hours behind UTC. The 21st is a Monday.
const at = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00-05:00`);
const uncommons = 'Mo-Th 10:00-23:00, Fr-Sa 10:00-24:00, Su 10:00-23:00';
const lists = 'Tu-We,Th-Fr 11:00-19:00; Sa 11:00-18:00; Mo,Su closed';

test('day ranges, lists and closed days', () => {
	assert.equal(opening(uncommons, at(21, '12:00')), 'Open until 11 pm');
	assert.equal(opening(uncommons, at(26, '20:00')), 'Open until midnight');
	assert.equal(opening(uncommons, at(21, '23:30')), 'Opens at 10 am tomorrow');
	assert.equal(opening(uncommons, at(22, '08:00')), 'Opens at 10 am');
	assert.equal(opening(lists, at(23, '18:59')), 'Open until 7 pm');
	assert.equal(opening(lists, at(26, '18:00')), 'Opens at 11 am Tuesday');
	assert.equal(opening(lists, at(21, '12:00')), 'Opens at 11 am tomorrow');
	assert.equal(opening('Fr-Mo 09:00-17:00', at(20, '10:00')), 'Open until 5 pm');
});
test('minutes left, and hours that cannot be right', () => {
	assert.equal(openFor('Mo-Fr 11:00-19:00; Sa 10:00-20:00; Su 20:00-19:00', at(21, '04:10')), null);
	for (const typo of ['18:00-12:00', '18:00-11:30', '10:00-05:00', '10:00-06:00']) assert.equal(openFor(typo, at(21, '19:00')), null, typo);
	for (const late of ['11:00-05:00', '08:00-04:00']) assert.ok(openFor(late, at(21, '19:00')), late);
	assert.equal(openFor(uncommons, at(21, '22:30')), 30);
	assert.equal(openFor(uncommons, at(21, '23:30')), 0);
	assert.equal(openFor('Fr-Sa 17:00-02:00', at(20, '01:15')), 45);
	assert.equal(openFor(undefined, at(21, '12:00')), null);
	assert.equal(openFor('by chance', at(21, '12:00')), null);
	assert.equal(openFor(uncommons, at(25, '12:00')), null);
});
test('past midnight, split days and all day', () => {
	assert.equal(opening('Fr-Sa 17:00-02:00', at(20, '01:15')), 'Open until 2 am');
	assert.equal(opening('Fr-Sa 17:00-02:00', at(19, '20:00')), 'Open until 2 am');
	assert.equal(opening('Mo-Su 17:00-24:00, Mo-Su 00:00-01:30', at(22, '22:00')), 'Open until 1:30 am');
	assert.equal(opening('Mo-Fr 08:00-12:00,13:00-17:30', at(21, '12:30')), 'Opens at 1 pm');
	assert.equal(opening('Mo-Fr 08:00-12:00,13:00-17:30', at(21, '11:00')), 'Open until noon');
	assert.equal(opening('24/7', at(21, '03:00')), 'Open 24 hours');
	assert.equal(opening('07:00-19:00', at(20, '08:00')), 'Open until 7 pm');
});
test('later rules replace earlier ones, and summer time follows New York', () => {
	assert.equal(opening('Mo-Su 09:00-17:00; We off', at(16, '10:00')), 'Opens at 9 am tomorrow');
	assert.equal(opening('Mo-Su 09:00-17:00', new Date('2026-07-01T20:30:00Z')), 'Open until 5 pm');
});
test('holidays say nothing', () => {
	const all = 'Mo-Su 09:00-17:00';
	assert.equal(opening(all, at(25, '14:00')), null);
	assert.equal(opening('24/7', at(25, '14:00')), null);
	assert.equal(opening(all, new Date('2027-01-18T14:00:00-05:00')), null);
	assert.equal(opening(all, new Date('2027-01-19T14:00:00-05:00')), 'Open until 5 pm');
	const day = (s: string) => holiday(Date.parse(s));
	for (const s of ['2026-01-01', '2026-01-19', '2026-02-16', '2026-05-25', '2026-06-19', '2026-07-03', '2026-07-04', '2026-09-07', '2026-10-12', '2026-11-11', '2026-11-26', '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-18', '2027-07-05', '2027-12-31'])
		assert.ok(day(s), s);
	for (const s of ['2026-01-12', '2026-05-18', '2026-07-06', '2026-11-19', '2026-12-26', '2027-01-25', '2027-05-24']) assert.ok(!day(s), s);
});
test('around a holiday', () => {
	const late = 'Mo-Su 17:00-02:00';
	// The night that began on the 23rd still ends at 2 am on Christmas Eve. After that nothing is known.
	assert.equal(opening(late, at(23, '20:00')), 'Open until 2 am');
	assert.equal(opening(late, at(24, '01:15')), 'Open until 2 am');
	assert.equal(opening(late, at(24, '02:15')), null);
	assert.equal(opening(late, at(25, '20:00')), null);
	// Christmas night may still be going at 1:15 am on the 26th.
	assert.equal(opening(late, at(26, '01:15')), null);
	assert.equal(opening(late, at(26, '03:00')), 'Opens at 5 pm');
	// It may open on the holiday, so the next certain day is not the answer. That it is closed now is certain.
	assert.equal(opening('Mo-Su 09:00-17:00', at(23, '18:00')), 'Closed now. A holiday is coming, so hours may differ');
	assert.equal(openFor('Mo-Su 09:00-17:00', at(23, '18:00')), 0);
	assert.equal(opening('Mo-Sa 11:00-18:00; Su off', new Date('2027-01-17T10:00:00-05:00')), 'Closed now. A holiday is coming, so hours may differ');
	assert.equal(opening('Mo-Sa 11:00-18:00; Su off', new Date('2027-01-18T10:00:00-05:00')), null, 'the holiday itself');
	assert.equal(opening('Mo 10:00-12:00', new Date('2027-01-17T10:00:00-05:00')), 'Closed now. A holiday is coming, so hours may differ');
	assert.equal(opening('24/7', at(23, '18:00')), 'Open 24 hours');
});
test('anything else says nothing', () => {
	for (const raw of [undefined, '', 'Mo-Fr 09:00-17:00; PH off', 'Mo-Su 10:00-20:00+', 'Mo-Fr sunrise-sunset', 'Mo[1] 10:00-12:00', 'Jan 01 off',
		'Mo-Fr 07:00-(sunset-03:00)', 'Mo-Su 08:00-16:00 "coffee shop"||We-Su 17:30-24:00 "wine bar"', 'Mo-Fr 9-5', 'Mo-Fr 09:00-25:99', 'Mo Tu 10:00-12:00', 'Mo-Su off', 'Mo-Fr 10:00-10:00', 'Mo-Fr'])
		assert.equal(opening(raw, at(21, '12:00')), null, raw);
});
test('reads most of the real hours', () => {
	const all = JSON.parse(readFileSync(new URL('../../static/places/nyc.json', import.meta.url), 'utf8')).places.flatMap((p: { hours?: string }) => p.hours ?? []);
	const read = all.filter((h: string) => parseWeek(h)).length;
	console.log(`read ${read} of ${all.length} real opening hours`);
	assert.ok(read / all.length > 0.9);
});
test('hours say how old they are once nobody has looked for two years', () => {
	const now = new Date('2026-12-26T12:00:00Z'), hours = '24/7';
	assert.equal(dated({ hours, checked: '2023-03' }, now), 'Hours checked March 2023.');
	assert.equal(dated({ hours, edited: '2022-06' }, now), 'These hours are from 2022 or before.');
	for (const p of [{ hours, edited: '2024-12' }, { hours, checked: '2026-01' }, { hours }, { edited: '2010-01' }]) assert.equal(dated(p, now), '');
	assert.equal(dated({ hours, edited: '2024-11' }, now), 'These hours are from 2024 or before.');
});
test('on a holiday the usual hours are a guess, and say so', () => {
	const mlk = new Date('2027-01-18T14:00:00-05:00'), cafe = { kind: 'cafe', hours: 'Mo-Su 09:00-17:00' } as const;
	assert.equal(openLikely(cafe, mlk), 180);
	assert.deepEqual(doors(cafe, mlk), { says: 'Usually open until 5 pm', open: true, guess: true });
	assert.equal(hoursOf(cafe, mlk), 'Usually open until 5 pm. It’s a holiday, so check before you go.');
	assert.equal(hoursOf({ ...cafe, edited: '2019-03' }, mlk), 'Usually open until 5 pm. It’s a holiday, so check before you go. These hours are from 2019 or before.');
	assert.equal(hoursOf(cafe, new Date('2027-01-19T14:00:00-05:00')), 'Open now, until 5 pm', 'no guess is needed on a plain day');
	assert.equal(hoursOf({ ...cafe, edited: '2019-03' }, new Date('2027-01-19T14:00:00-05:00')), 'Probably open until 5 pm. These hours are from 2019 or before.');
	// Closed at this hour on any other day, and so it says that too.
	assert.deepEqual(doors({ kind: 'bar', hours: 'Mo-Fr 17:00-02:00' }, mlk), { says: 'Usually opens at 5 pm', open: false, guess: true });
	assert.deepEqual(doors({ kind: 'museum', hours: 'Tu-Sa 10:00-17:00' }, mlk), { says: 'Usually opens at 10 am tomorrow', open: false, guess: true });
	for (const shut of [{ ...cafe, off: 1 }, { ...cafe, kind: 'library' }] as const) assert.equal(openLikely(shut, mlk), null);
	for (const shut of [{ ...cafe, off: 1 }, { ...cafe, kind: 'library' }] as const) assert.deepEqual(doors(shut, mlk), { says: 'Closed on holidays, as far as we know', open: false, guess: false });
	assert.equal(hoursOf({ kind: 'cafe' }, mlk), 'Hours not listed. Check before you go.');
	assert.equal(doors({ kind: 'cafe' }, mlk).open, null);
	// One that closes on Christmas and Thanksgiving only is open on the others.
	const some = { ...cafe, off: ['Dec 25', 'Nov Th'] }, on = (day: string) => new Date(`${day}T14:00:00-05:00`);
	// The evening before, it does not say that it opens in the morning. November 11, 2027 is a Thursday, and not that one.
	assert.equal(doors(some, new Date('2026-12-24T23:30:00-05:00')).says, 'Closed now. A holiday is coming, so hours may differ');
	assert.ok(doors(some, on('2027-11-11')).open && doors(some, on('2027-11-25')).open === false);
	assert.deepEqual([mlk, on('2026-12-25'), on('2026-11-26'), on('2026-12-24')].map((d) => openLikely(some, d)), [180, null, null, 180]);
	assert.equal(doors(some, on('2026-12-25')).says, 'Closed today, as far as we know');
	// Past midnight, last night decides whether it is a guess.
	const late = { kind: 'bar', hours: 'Mo-Su 17:00-02:00' } as const, past = (day: number) => new Date(`2027-01-${day}T00:30:00-05:00`);
	assert.deepEqual([18, 19].map((d) => hoursOf(late, past(d))), ['Open now, until 2 am', 'Usually open until 2 am. Holiday hours may differ, so check before you go.']);
	assert.ok(check(past(18)).startsWith('It’s a holiday'));
	// Some write the end of the night under the next day. It is still the same night.
	const split = { kind: 'bar', hours: 'Mo-Su 00:00-02:00,11:00-24:00' } as const;
	assert.equal(doors(split, new Date('2027-01-17T21:30:00-05:00')).says, 'Open until 2 am');
	assert.equal(doors(split, past(18)).says, 'Open until 2 am');
	assert.equal(doors(split, past(19)).says, 'Usually open until 2 am');
});
test('Chicago’s libraries close on two days that others do not keep', () => {
	const books = { kind: 'library', hours: 'Mo-Sa 09:00-17:00' } as const, on = (s: string) => new Date(`2027-${s}:00-06:00`);
	assert.ok(doors(books, on('02-12T12:00')).open, 'nowhere else');
	visit('chicago');
	try {
		for (const day of ['02-12', '03-01']) {
			assert.deepEqual(doors(books, on(`${day}T12:00`)), { says: 'Closed on holidays, as far as we know', open: false, guess: false });
			assert.equal(openLikely(books, on(`${day}T12:00`)), null);
		}
		assert.equal(doors(books, on('02-11T21:00')).says, 'Closed now. A holiday is coming, so hours may differ');
		assert.equal(doors(books, on('02-13T12:00')).says, 'Open until 5 pm');
		assert.equal(doors({ ...books, kind: 'cafe' }, on('02-12T12:00')).says, 'Open until 5 pm', 'a cafe does not close for it');
	} finally { visit('nyc'); }
});

test('a list and a place page say the same of hours nobody has checked for years', () => {
	const bar = { kind: 'bar', hours: 'Mo-Su 17:00-02:00', edited: '2023-04' } as const, at = new Date('2027-01-19T21:00:00-05:00');
	assert.equal(doors(bar, at).says, 'Probably open until 2 am');
	assert.equal(hoursOf(bar, at), 'Probably open until 2 am. These hours are from 2023 or before.');
	assert.ok(hoursOf(bar, at).startsWith(doors(bar, at).says));
	assert.equal(doors({ ...bar, edited: '2026-06' }, at).says, 'Open until 2 am', 'fresh hours are stated plainly');
	assert.equal(doors(bar, new Date('2027-01-19T12:00:00-05:00')).says, 'Opens at 5 pm', 'and only being open is in doubt');
});
