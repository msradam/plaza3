import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CITIES, visit } from './city.ts';
import type { Place } from './data.ts';
import { another } from './door.ts';
import { trying } from './tries.ts';
import { seeded } from './ui.ts';

const read = (slug: string) => (JSON.parse(readFileSync(`static/places/${slug}.json`, 'utf8')) as { places: Place[] }).places;
/** A Monday afternoon in New York, and a Monday night in January. */
const NOON = new Date('2027-01-11T14:00:00-05:00'), NIGHT = new Date('2027-01-11T23:00:00-05:00');
const cafe: Place = { id: 'n1', name: 'Moa Coffee', kind: 'cafe', at: [-73.92, 40.745], has: ['cat', 'yard'], by: ['mural', 'Greetings', -73.92, 40.7452], hours: 'Mo-Su 07:00-23:30', street: '1 Main Street' };
/** Presses for something else until one comes back, and says what was on the screen each time. */
function round(place: Place, now: Date, mood: Parameters<typeof another>[2] = null, first = 'cafe-1', random = seeded(7)): string[] {
	const seen = [first];
	for (let shown = [first]; ;) {
		const to = another(place, now, mood, shown, random());
		if (seen.includes(to.name)) return [...seen, to.name];
		seen.push(to.name);
		shown = to.shown;
	}
}

test('something else to try comes round only after all that fits has had its turn', () => {
	visit('nyc');
	const seen = round(cafe, NOON), back = seen.pop()!;
	// Two things people mentioned, two ways to use the mural, and the eleven for a cafe.
	assert.deepEqual([...seen].sort(), ['thing-cat', 'thing-yard', 'near-1', 'near-2', ...Array.from({ length: 11 }, (_, i) => `cafe-${i + 1}`)].sort());
	assert.notEqual(back, seen.at(-1), 'the one on the screen is not next');
	// What the place has comes before what any cafe has, as on a deal.
	assert.deepEqual(seen.slice(1, 3).sort(), ['thing-cat', 'thing-yard']);
	assert.deepEqual(seen.slice(3, 5).sort(), ['near-1', 'near-2']);
	for (const name of seen) assert.ok(trying(name, cafe), name);
	// After the last one they start over, and the memory with them.
	const full = seen.slice(0, -1), last = another(cafe, NOON, null, [...full, seen.at(-1)!], 0.5);
	assert.deepEqual(last.shown, [seen.at(-1), last.name]);
});
test('something else to try keeps to the mood, the season and the hour', () => {
	visit('nyc');
	// No patio on a January night, and no walk to a mural after ten.
	const far = { ...cafe, by: ['mural', 'Greetings', -73.92, 40.747] as Place['by'] }, night = round(far, NIGHT);
	assert.ok(!night.includes('thing-yard') && !night.some((n) => n.startsWith('near-')) && night.includes('thing-cat'));
	assert.ok(round(far, NOON).includes('near-1'));
	// Somebody who wants to talk gets only things to say, and somebody who wants to be left alone gets none.
	assert.deepEqual(round(cafe, NOON, 'communication_activity', 'cafe-9').slice(0, -1).sort(), ['cafe-10', 'cafe-11', 'cafe-7', 'cafe-9']);
	assert.ok(!round(cafe, NOON, 'cognitive_separation').some((n) => ['cafe-7', 'cafe-9', 'cafe-10', 'cafe-11'].includes(n)));
	// A card that came with words from another mood still gets on to the ones that fit.
	assert.equal(round(cafe, NOON, 'communication_activity', 'cafe-1').length, 6);
});
test('in every city, every place can be swapped all the way round and each line suits it', () => {
	let least = Infinity;
	for (const { slug } of CITIES) {
		visit(slug);
		for (const p of read(slug)) {
			if (p.kind === 'chess') continue;
			const seen = round(p, NOON, null, `${p.kind}-1`, seeded(Number(p.id.slice(1)) || 1)).slice(0, -1);
			assert.equal(new Set(seen).size, seen.length, p.id);
			for (const name of seen) assert.ok(trying(name, p), `${p.id} ${name}`);
			least = Math.min(least, seen.length);
		}
	}
	// Even the barest place has more than a handful.
	assert.ok(least >= 8, String(least));
});
