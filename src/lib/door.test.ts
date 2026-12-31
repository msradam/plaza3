import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CITIES, visit } from './city.ts';
import type { Place } from './data.ts';
import { another, apart, around, REACH, spare } from './door.ts';
import { dated, openLikely } from './opening.ts';
import { trying } from './tries.ts';
import { deal, LEFT, miles, seeded } from './ui.ts';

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
	// One thing people mentioned, two ways to use the mural, and the eleven for a cafe. The patio they mentioned waits for spring.
	assert.deepEqual([...seen].sort(), ['thing-cat', 'near-1', 'near-2', ...Array.from({ length: 11 }, (_, i) => `cafe-${i + 1}`)].sort());
	assert.notEqual(back, seen.at(-1), 'the one on the screen is not next');
	// What the place has comes before what any cafe has, as on a deal.
	assert.equal(seen[1], 'thing-cat');
	assert.deepEqual(seen.slice(2, 4).sort(), ['near-1', 'near-2']);
	assert.deepEqual(round(cafe, new Date('2027-04-12T14:00:00-04:00')).slice(1, 3).sort(), ['thing-cat', 'thing-yard']);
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

/** A place so many miles north of the cafe, open all day unless told otherwise. */
const north = (id: string, far: number, more: Partial<Place> = {}): Place => ({ id, name: `Place ${id}`, kind: 'cafe', at: [-73.92, 40.745 + far / 69.1], hours: 'Mo-Su 07:00-23:30', street: `${id} Side Street`, ...more });
test('the spare is the nearest place a deal could send somebody to, and none that shares the door', () => {
	visit('nyc');
	const fine = north('n9', 0.3), all = [
		cafe, north('n2', 0.01, { name: 'Moa Coffee' }), north('n3', 0.02, { street: '1 Main Street', kind: 'book' }), north('n4', 0.05, { hours: 'Mo-Su 07:00-14:30' }), north('n5', 0.1, { hours: 'Mo-Su 18:00-23:00' }),
		north('n6', 0.15, { kind: 'bar' }), north('n7', 0.2, { name: 'Corner Deli' }), north('n8', 0.25, { kind: 'chess', hours: undefined }), fine, north('n10', 0.4), north('n11', 0.6)
	];
	const got = spare(all, cafe, NOON)!;
	// Past the other branch, the shop behind the same door, the one that closes in half an hour, the one not open yet, the bar before five, the corner shop and the chess table.
	assert.equal(got.place, 'n9');
	assert.match(got.href, /^\/\?go=n9&try=cafe-\d+$/);
	assert.equal(got.says, 'In case the door at Moa Coffee is shut.');
	assert.equal(got.far, '0.3 miles from Moa Coffee in a straight line');
	// Each count is of real places: all of them, those within reach that are not behind the same door, and those a deal would pick.
	assert.equal(got.count.says, '11 places in New York.\n7 others within half a mile of Moa Coffee in a straight line.\n2 left after every check a deal makes, such as staying open for 45 minutes after the walk over.\n1 that is the nearest.');
	assert.match(got.count.again, /^Nothing was drawn to pick this place, so it has no seed\./);
	assert.equal(got.count.guess, false);
	// A door they found shut already is never the spare, and past half a mile there is none.
	assert.equal(spare(all, cafe, NOON, {}, ['n9'])!.place, 'n10');
	assert.equal(spare(all, cafe, NOON, {}, ['n9', 'n10']), null);
	assert.equal(REACH, 0.5);
	// What they ruled out stays out: a kind, and a place with no way in for a wheelchair.
	assert.equal(spare(all, cafe, NOON, { refused: ['cafe'] }), null);
	const ramps = all.map((p) => (p.id === 'n9' ? { ...p, chair: 'no' as const } : p.id === 'n10' ? { ...p, chair: 'yes' as const } : p)), able = spare(ramps, cafe, NOON, { things: ['chair'] })!;
	assert.equal(able.place, 'n10');
	assert.match(able.count.says, /\n1 with wheelchair access\.\n1 that is the nearest\.$/);
	assert.equal(spare(ramps.filter((p) => p.id !== 'n10'), cafe, NOON, { things: ['chair'] }), null, 'never one known to have no way in');
	assert.equal(spare(ramps, cafe, NOON)!.place, 'n9');
	// Hours from years ago are how a door comes to be shut, so the nearest with newer ones comes first, and the card counts that.
	const old = all.map((p) => (p.id === 'n9' ? { ...p, edited: '2021-05' } : p)), newer = spare(old, cafe, NOON)!;
	assert.equal(newer.place, 'n10');
	assert.match(newer.count.says, /\n2 left after every check [^\n]+\n1 after leaving out hours that nobody has looked at for two years\.\n1 that is the nearest\.$/);
	assert.equal(spare(old.filter((p) => p.id !== 'n10'), cafe, NOON)!.place, 'n9', 'old hours are better than no spare');
	// From a bar, a bar will do. In the evening it does for anybody.
	assert.equal(spare(all, { ...cafe, kind: 'bar' }, NOON)!.place, 'n6');
	assert.equal(spare(all, cafe, new Date('2027-01-11T19:00:00-05:00'))!.place, 'n5');
	// The walk over counts: 0.4 miles is ten minutes, so 50 minutes left is too few.
	assert.equal(spare([cafe, north('n12', 0.4, { hours: 'Mo-Su 07:00-14:50' })], cafe, NOON), null);
	assert.equal(spare([cafe, north('n12', 0.1, { hours: 'Mo-Su 07:00-14:50' })], cafe, NOON)!.place, 'n12');
	// Its own thing to try: never the line of the first card.
	for (let i = 0; i < 40; i++) assert.notEqual(spare([cafe, fine], cafe, NOON, { tried: Array.from({ length: 10 }, (_, k) => `cafe-${k + 1}`) })!.href, '/?go=n9&try=cafe-3');
	assert.equal(apart(0.04, 'Moa Coffee'), 'Right by Moa Coffee');
	assert.equal(apart(0.449, 'Moa Coffee'), '0.4 miles from Moa Coffee in a straight line');
});
test('in every city, a spare is open long enough, within half a mile, and nothing nearer would do', () => {
	let found = 0, asked = 0;
	for (const { slug } of CITIES) {
		visit(slug);
		const places = read(slug), open = places.filter((p) => deal([p], NOON));
		for (const first of open.filter((_, i) => i % 7 === 0)) {
			asked++;
			const got = spare(places, first, NOON);
			if (!got) { assert.ok(!around(places, first).some((x) => deal([x.place], NOON, { from: first.at })), first.id); continue; }
			found++;
			const to = places.find((p) => p.id === got.place)!, far = miles(first.at, to.at);
			assert.ok(far <= REACH && (openLikely(to, NOON) ?? 0) >= LEFT && to.kind !== 'bar' && to.kind !== 'chess', `${first.id} ${to.id}`);
			assert.ok(to.id !== first.id && to.name !== first.name && !(to.street && to.street === first.street), `${first.id} ${to.id}`);
			assert.ok(trying(new URLSearchParams(got.href.split('?')[1]).get('try'), to), got.href);
			// Nothing nearer would do, unless its hours are years old and these are not.
			for (const x of around(places, first)) { if (x.far >= far) break; assert.ok(!deal([x.place], NOON, { from: first.at }) || (dated(x.place, NOON) && !dated(to, NOON)), `${x.place.id} is nearer to ${first.id}`); }
		}
	}
	console.log(`${found} of ${asked} places open on a Monday afternoon had a spare`);
	assert.ok(found / asked > 0.8);
});
