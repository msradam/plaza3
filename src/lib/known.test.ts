import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CITIES, visit } from './city.ts';
import type { Place } from './data.ts';
import { copied, entry, guessed } from './known.ts';

const at = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00-05:00`);
const place = (more: Partial<Place>): Place => ({ id: 'n1', name: 'Rudy’s', kind: 'bar', at: [-74, 40.7], ...more });

test('an id leads to its own entry on the map, whatever its type', () => {
	assert.equal(entry('n1853451181'), 'https://www.openstreetmap.org/node/1853451181');
	assert.equal(entry('w284634190'), 'https://www.openstreetmap.org/way/284634190');
	assert.equal(entry('r3606825'), 'https://www.openstreetmap.org/relation/3606825');
	for (const id of ['', 'n', 'x12', 'n0', 'n012', 'n12a', 'N12', 'n-12', 'n1/../2', 'w12?x=1', 'node/12', ' n12']) assert.equal(entry(id), null, id);
});
test('every place in every city has an entry, and its letter is one of three', () => {
	const n: Record<string, number> = {};
	for (const { slug } of CITIES) for (const p of JSON.parse(readFileSync(`static/places/${slug}.json`, 'utf8')).places as Place[]) {
		const href = entry(p.id);
		assert.ok(href, p.id);
		const type = href.split('/')[3];
		assert.equal(href, `https://www.openstreetmap.org/${type}/${p.id.slice(1)}`);
		n[type] = (n[type] ?? 0) + 1;
	}
	console.log('entries by type', n);
	assert.deepEqual(Object.keys(n).sort(), ['node', 'relation', 'way']);
});
test('each city says the day its map was fetched, and it is a real day that has been', () => {
	for (const c of CITIES) {
		assert.match(c.asof, /^20\d\d-\d\d-\d\d$/, c.slug);
		const day = new Date(`${c.asof}T00:00Z`);
		assert.equal(day.toISOString().slice(0, 10), c.asof, c.slug);
		assert.ok(day.getTime() <= Date.now(), c.slug);
	}
});
test('only what a place has is called the map’s, and only words on the page are called ours', () => {
	visit('nyc');
	assert.deepEqual(copied(place({})), ['its name', 'what kind of place it is']);
	assert.deepEqual(copied(place({ street: '627 9th Avenue', hours: 'Mo-Su 08:00-04:00', happy: 'Mo-Fr 16:00-19:00', since: 1933, age: 21, floor: -1, chair: 'no', out: 1, wifi: 1, food: ['Irish'], site: 'https://example.com' })),
		['its name', 'what kind of place it is', 'its street address', 'its hours', 'its happy hours', 'the year it opened', 'the youngest age it lets in', 'that it is downstairs', 'whether a wheelchair can get in', 'seats outside', 'wifi', 'its food', 'its website']);
	assert.deepEqual(copied(place({ kind: 'museum', fee: 'no' })), ['its name', 'what kind of place it is', 'that entry is free']);
	assert.deepEqual(copied(place({ kind: 'chess', name: 'Outdoor chess tables' })), ['what kind of place it is']);
	assert.deepEqual(copied(place({ kind: 'chess', name: 'Chess Plaza' })), ['its name', 'what kind of place it is']);

	const mood = 'When we suggest it for a mood, that is a guess from public reviews written in 2021 or before.', read = 'What we say about its hours, such as “Open now”, is how we read the hours on the map.';
	assert.deepEqual(guessed(place({}), at(14, '18:00'), '', 'May be 21 and over.'), ['“May be 21 and over” is a guess, because the map does not say.', mood]);
	assert.deepEqual(guessed(place({ age: 21, hours: 'Mo-Su 12:00-02:00', edited: '2026-03', has: ['pool'] }), at(14, '18:00'), '', '21 and over.'), [read, `${mood} “People have mentioned” is from those reviews too.`]);
	// Old hours say so, with "probably" only while it is open.
	assert.match(guessed(place({ hours: 'Mo-Su 12:00-02:00', edited: '2021-03' }), at(14, '18:00'), '', '')[1], /^The map shows no check of those hours in two years, so we say how old they are and “probably”\.$/);
	assert.match(guessed(place({ hours: 'Mo-Su 12:00-02:00', edited: '2021-03' }), at(14, '08:00'), '', '')[1], /so we say how old they are\.$/);
	assert.ok(guessed(place({ kind: 'museum', hours: 'Mo-Su 10:00-17:00' }), at(14, '12:00'), 'Tonight is its late night', 'Entry may cost money.').join(' ').includes('“Tonight is its late night” is worked out from those hours: today it closes an hour or more later than on any other day. “Entry may cost money” is a guess'));
	assert.deepEqual(guessed(place({ kind: 'chess', name: 'Outdoor chess table' }), at(14, '12:00'), '', ''), ['The name is ours, because the map gives it none.']);
	assert.deepEqual(guessed(place({ kind: 'chess', name: 'Chess Plaza' }), at(14, '12:00'), '', ''), []);
});
