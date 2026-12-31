import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CITIES, visit } from './city.ts';
import type { Place } from './data.ts';
import { admits, fact, happy, late } from './fact.ts';
import { parseWeek } from './opening.ts';

// December 2026 in New York is five hours behind UTC. The 14th is a Monday, and no holiday falls in that week.
const at = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00-05:00`);
const bar = 'Mo-Su 12:00-02:00', museum = 'Mo-We 10:00-17:00; Th 10:00-21:00; Fr-Su 10:00-18:00';

test('a happy hour is said only while it is on, and only when it reads as hours', () => {
	visit('nyc');
	assert.equal(happy('Mo-Fr 16:00-19:00', at(14, '17:30')), '7 pm');
	assert.equal(happy('Mo-Fr 16:00-19:00', at(14, '16:00')), '7 pm');
	assert.equal(happy('Mo-Th 16:00-19:00; Fr 14:00-18:30', at(18, '14:05')), '6:30 pm');
	assert.equal(happy('17:00-24:00', at(16, '23:00')), 'midnight');
	for (const [raw, day, time] of [['Mo-Fr 16:00-19:00', 14, '15:59'], ['Mo-Fr 16:00-19:00', 14, '19:00'], ['Mo-Fr 16:00-19:00', 19, '17:00'], ['Fr 16:00-01:00', 18, '17:00'], ['Fr 16:00-01:00', 19, '00:30']] as const) assert.equal(happy(raw, at(day, time)), '', `${raw} at ${time}`);
	for (const raw of ['yes', 'after 5', '4-7pm', 'Mo-Fr 16:00-19:00 "drafts only"', 'Mo-Fr 16:00+', 'Mo-Fr 19:00-16:00', '', undefined]) assert.equal(happy(raw, at(14, '17:30')), '', String(raw));
});
test('a late night is one day, an hour or more past every other, and an evening', () => {
	visit('nyc');
	assert.ok(late(museum, at(17, '12:00')));
	assert.ok(late(museum, at(17, '09:00')), 'before it opens, on the day');
	assert.ok(late(museum, at(17, '20:59')));
	assert.ok(!late(museum, at(17, '21:00')), 'once it has closed');
	assert.ok(!late(museum, at(17, '03:00')), 'in the small hours, which belong to the night before');
	for (const day of [14, 15, 16, 18, 19, 20]) assert.ok(!late(museum, at(day, '12:00')), `December ${day}`);
	assert.ok(late('Su-Th 16:00-00:00; Fr 16:00-02:00; Sa 16:00-03:00', at(19, '18:00')), 'Saturday runs an hour past Friday');
	for (const [why, raw] of [['two late nights', 'Su-Th 16:00-00:00; Fr-Sa 16:00-02:00'], ['half an hour', 'Mo-We 10:00-18:00; Th 10:00-18:30; Fr-Su 10:00-18:00'], ['two other days', 'Th 13:00-21:00; Fr-Sa 12:00-17:00'], ['an afternoon', 'Mo-We 08:00-15:00; Th 08:00-18:00; Fr-Su 08:00-15:00'], ['every day the same', 'Mo-Su 10:00-22:00'], ['all day and night', '24/7'], ['a night that ends on the next day’s line', 'Mo-Th 11:00-23:00; Fr 11:00-01:00; Sa 11:00-24:00; Su 00:00-02:00,11:00-23:00'], ['not hours', 'Th late']] as const) {
		for (const day of [14, 15, 16, 17, 18, 19, 20]) assert.ok(!late(raw, at(day, '14:00')), `${why} on December ${day}`);
	}
	assert.ok(!late(undefined, at(17, '12:00')));
});
test('one line, in a fixed order, and none that needs a guess', () => {
	visit('nyc');
	const place = { hours: 'Mo-We 12:00-23:00; Th 12:00-02:00; Fr-Su 12:00-23:00', happy: 'Mo-Fr 16:00-19:00', since: 1987, edited: '2026-03' };
	assert.equal(fact(place, at(17, '17:00')), 'Happy hour until 7 pm today');
	assert.equal(fact(place, at(17, '19:00')), 'Tonight is its late night');
	assert.equal(fact(place, at(17, '13:00')), 'Tonight is its late night');
	assert.equal(fact(place, at(16, '20:00')), 'Opened in 1987');
	assert.equal(fact({ ...place, since: undefined }, at(16, '20:00')), '');
	// Closed at that hour, so nobody is told about a happy hour.
	assert.equal(fact({ ...place, happy: 'Mo-Fr 10:00-13:00' }, at(16, '11:00')), 'Opened in 1987');
	// Christmas Eve is a Thursday, and hours on a holiday are a guess.
	assert.equal(fact(place, at(24, '17:00')), 'Opened in 1987');
	// Hours that nobody has looked at since 2023 are a guess as well.
	assert.equal(fact({ ...place, edited: '2023-01' }, at(17, '17:00')), 'Opened in 1987');
	assert.equal(fact({ ...place, edited: undefined, checked: '2025-06' }, at(17, '17:00')), 'Happy hour until 7 pm today');
	assert.equal(fact({ happy: 'Mo-Fr 16:00-19:00' }, at(17, '17:00')), '', 'no hours to say that it is open');
	assert.equal(fact({ hours: bar, happy: 'yes' }, at(17, '17:00')), '');
});
test('the age the map gives takes the place of our guess', () => {
	assert.equal(admits({ age: 21 }, 'May be 21 and over. Upstairs.'), '21 and over. Upstairs.');
	assert.equal(admits({ age: 18 }, 'May be 21 and over.'), '18 and over.');
	assert.equal(admits({ age: 21 }, 'Wheelchair access.'), '21 and over. Wheelchair access.');
	assert.equal(admits({ age: 21 }, ''), '21 and over.');
	assert.equal(admits({ age: 21 }, '21 and over. Upstairs.'), '21 and over. Upstairs.');
	assert.equal(admits({}, 'May be 21 and over. Upstairs.'), 'May be 21 and over. Upstairs.');
	assert.equal(admits({}, ''), '');
});
test('what the place files carry is clean', () => {
	const n = { age: 0, since: 0, happy: 0 };
	for (const { slug } of CITIES) for (const p of JSON.parse(readFileSync(`static/places/${slug}.json`, 'utf8')).places as Place[]) {
		if ('age' in p) { n.age++; assert.ok(p.age === 18 || p.age === 21, p.name); }
		if ('since' in p) { n.since++; assert.ok(Number.isInteger(p.since) && p.since! >= 1600 && p.since! <= new Date().getFullYear(), p.name); }
		if ('happy' in p) { n.happy++; assert.ok(parseWeek(p.happy!), `${p.name}: ${p.happy}`); assert.ok(p.hours, p.name); }
	}
	console.log(`in the place files: ${n.age} ages, ${n.since} years, ${n.happy} happy hours`);
	assert.ok(n.age > 50 && n.since > 50 && n.happy > 100);
});
