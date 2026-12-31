import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { visit } from './city.ts';
import type { Place } from './data.ts';
import { again, BETWEEN, fresh, hop, hops, REACH, route, STAY, type Stop } from './hop.ts';
import { picked, readRoll, redeal, upTo } from './how.ts';
import { only, suited, type Moods } from './mood.ts';
import { cityTime, openFor, openLikely } from './opening.ts';
import { trying } from './tries.ts';
import { deal, LEFT, miles, seeded, type Plan } from './ui.ts';

visit('nyc');
const places = (JSON.parse(readFileSync(new URL('../../static/places/nyc.json', import.meta.url), 'utf8')) as { places: Place[] }).places;
/** A Monday afternoon in New York, with no holiday near it. */
const MINUTE = Date.parse('2027-01-11T19:07Z') / 60_000;
const told = (stops: Stop[]) => stops.map((s) => `${s.found.place.id} ${s.found.name} ${s.minute}\n${s.says}`).join('\n');
const ids = (stops: Stop[]) => stops.map((s) => s.found.place.id);

test('the same seed, minute and start give the same hop, and another seed can give another', () => {
	for (const start of ['', 'NoHo']) {
		const draw = { seed: 123456789, minute: MINUTE, start }, got = hop(places, draw);
		assert.equal(told(got), told(hop(places, { ...draw })));
		assert.equal(got.length, 3);
		assert.ok(new Set(Array.from({ length: 12 }, (_, seed) => ids(hop(places, { ...draw, seed })).join())).size > 6);
	}
	// Before five no bar is dealt anyway, so the first stop is the card that the same seed, minute and start deal.
	for (const seed of [1, 2, 3, 4, 5]) assert.equal(hop(places, { seed, minute: MINUTE, start: 'Harlem' })[0].found.place.id, redeal(places, { seed, minute: MINUTE, start: 'Harlem' })!.place.id);
	// The minute counts as much as the seed.
	assert.notEqual(told(hop(places, { seed: 1, minute: MINUTE, start: '' })), told(hop(places, { seed: 1, minute: MINUTE + 300, start: '' })));
});

test('every hop keeps the rules: other kinds, short legs, open on arrival, and a bar only after five and only last', () => {
	const lengths = [0, 0, 0, 0];
	let bars = 0, stops = 0;
	// From ten in the morning until eleven at night, across a plain week, from the whole city and from a neighborhood.
	for (let seed = 1; seed <= 240; seed++) {
		const minute = MINUTE + (seed % 5) * 1440 + [-247, -67, 53, 173, 293, 413, 533][seed % 7], start = seed % 3 ? '' : ['NoHo', 'Harlem', 'Astoria', 'Park Slope'][seed % 4];
		const got = hop(places, { seed, minute, start });
		lengths[got.length]++;
		assert.equal(new Set(got.map((s) => s.found.place.kind)).size, got.length, 'no kind twice');
		assert.equal(new Set(ids(got)).size, got.length);
		for (const [i, { found: { place, name }, minute: at, far, says }] of got.entries()) {
			const then = new Date(at * 60_000);
			stops++;
			// The dealer's own check, and the plain reading of the hours, both at the minute on the screen.
			assert.ok((openLikely(place, then) ?? 0) >= LEFT && (openFor(place.hours, then) ?? 0) >= LEFT, `${place.name} at ${then.toISOString()}`);
			assert.ok(trying(name, place));
			assert.equal(at, i ? Math.ceil((got[i - 1].minute + STAY + BETWEEN) / 5) * 5 : minute);
			if (i) assert.ok(far! <= REACH && far === miles(got[i - 1].found.place.at, place.at));
			if (place.kind === 'bar') { bars++; assert.ok(cityTime(then).minute >= 1020 && i === got.length - 1, `${place.name} is a bar at stop ${i + 1} of ${got.length}`); }
			assert.notEqual(place.kind, 'chess');
			// The counts are in words that are true of a hop.
			assert.match(says, i ? /^[\d,]+ places? within half a mile of .+\.\n[\s\S]*One drawn\.$/ : /^3,419 places in New York\.\n[\s\S]*One drawn\.$/);
			assert.doesNotMatch(says, /you said no|undefined|null/);
		}
	}
	assert.ok(lengths[3] > 60 && lengths[2] > 10 && bars > 10 && stops > 500, `${lengths} ${bars}`);
});

/** Three places a short walk apart, all closing at six. */
const few = (['cafe', 'book', 'museum'] as const).map((kind, i): Place => ({ id: `n${i + 1}`, name: `The ${kind}`, kind, at: [-73.99 + i * 0.002, 40.73], hours: 'Mo-Su 09:00-18:00' }));
test('a hop near closing time is shorter, and none when nothing is open', () => {
	const at = (clock: string) => Date.parse(`2027-01-11T${clock}-05:00`) / 60_000, run = (clock: string, list = few) => Array.from({ length: 20 }, (_, seed) => hop(list, { seed, minute: at(clock), start: '' }).length);
	// One, 55 minutes later and 55 after that: at one all three fit, at 3:40 the third would have 35 minutes left, and at 4:30 the second would.
	assert.deepEqual(new Set(run('13:00')), new Set([3]));
	assert.deepEqual(new Set(run('15:40')), new Set([2]));
	assert.deepEqual(new Set(run('16:30')), new Set([1]));
	assert.deepEqual(new Set(run('17:30')), new Set([0]));
	// A place past the reach of the last one is no next stop, and neither is one of a kind the hop has had.
	assert.deepEqual(new Set(run('13:00', [few[0], { ...few[1], at: [-73.97, 40.73] }])), new Set([1]));
	assert.deepEqual(new Set(run('13:00', [few[0], { ...few[1], kind: 'cafe' }])), new Set([1]));
	// In the evening a bar is the last stop, though it is the first place in the list, and with a bar alone the hop is that bar.
	const bar: Place = { id: 'n9', name: 'The bar', kind: 'bar', at: [-73.991, 40.73], hours: 'Mo-Su 12:00-26:00' }, late = few.map((p) => ({ ...p, hours: 'Mo-Su 09:00-23:00' }));
	for (let seed = 0; seed < 20; seed++) {
		const kinds = hop([bar, ...late], { seed, minute: at('18:00'), start: '' }).map((s) => s.found.place.kind);
		assert.ok(kinds.length === 3 && !kinds.slice(0, 2).includes('bar'), kinds.join());
		assert.deepEqual(hop([bar, late[0]], { seed, minute: at('18:00'), start: '' }).map((s) => s.found.place.kind), ['cafe', 'bar']);
		assert.deepEqual(hop([bar], { seed, minute: at('18:00'), start: '' }).map((s) => s.found.place.kind), ['bar']);
		assert.deepEqual(hop([bar], { seed, minute: at('13:00'), start: '' }), []);
	}
	assert.match(hop([bar, late[0]], { seed: 1, minute: at('18:00'), start: '' })[1].says, /^1 place within half a mile of The cafe\.\nOne drawn\.$/);
});

test('a fresh hop reads back as the same hop, and leaves out what this device was dealt when it can', () => {
	const now = MINUTE * 60_000, seen = Array.from({ length: 30 }, (_, seed) => ids(hop(places, { seed, minute: MINUTE, start: '' }))).flat();
	for (let i = 0; i < 6; i++) {
		const { code, stops } = fresh(places, '', { seen }, now), draw = readRoll(code)!;
		assert.deepEqual({ minute: draw.minute, start: draw.start, rolls: draw.rolls }, { minute: MINUTE, start: '', rolls: 0 });
		// Anybody with the code deals the same, knowing nothing of this device.
		assert.equal(told(hop(places, draw)), told(stops));
		assert.ok(stops.length && !ids(stops).some((id) => seen.includes(id)));
	}
	// The seeds are thrown in turn. The first whose hop is all new stays, and when none is, the one with the fewest places that were dealt before.
	const counted = (from: number) => { let n = from; return () => n++; }, noho = (seed: number) => ids(hop(places, { seed, minute: MINUTE, start: 'NoHo' }));
	assert.equal(readRoll(fresh(places, 'NoHo', { seen: noho(1) }, now, counted(1)).code)!.seed, Array.from({ length: 8 }, (_, i) => i + 1).find((seed) => !noho(seed).some((id) => noho(1).includes(id))));
	const fifth = noho(5), most = fresh(places, 'NoHo', { seen: places.map((p) => p.id).filter((id) => !fifth.slice(1).includes(id)) }, now, counted(1));
	assert.deepEqual([readRoll(most.code)!.seed, ids(most.stops)], [5, fifth]);
	// From where somebody is, the code says only that, and the hop starts near them.
	const from: [number, number] = [-73.99, 40.73], mine = fresh(places, 'NoHo', { from, seen }, now);
	assert.equal(readRoll(mine.code)!.start, 'me');
	assert.doesNotMatch(mine.code, /73|40/);
	assert.ok(miles(from, mine.stops[0].found.place.at) <= 0.5 && !ids(mine.stops).some((id) => seen.includes(id)));
});

test('a hop says how to deal it again, or what else had a part so that nobody can', () => {
	const draw = { seed: 99, minute: MINUTE, start: '' }, stops = hop(places, draw), said = again(places, stops, draw);
	assert.equal(said, `Anybody can run this hop again and get the same places and the same counts.\nSeed ${(99).toString(36)}.\nMinute 2027-01-11T19:07Z, which is 2:07 pm on January 11, 2027 in New York.\nStarted from all of New York.\nPlaces file with map changes up to ${upTo(places)}.`);
	const [, code, minute] = /Seed (\w+)\.\nMinute (\S+),/.exec(said)!;
	assert.equal(told(hop(places, { seed: parseInt(code, 36), minute: Date.parse(minute) / 60_000, start: '' })), told(stops));
	const from: [number, number] = [-73.99, 40.73], near = hop(places, draw, { from });
	assert.equal(again(places, near, draw, { from }), 'Nobody else can run this hop again. It also went by where you are. We leave that out of any code, so this hop has none.');
	const seen = ids(near), other = hop(places, draw, { from, seen });
	assert.ok(!ids(other).some((id) => seen.includes(id)));
	assert.equal(again(places, other, draw, { from, seen }), 'Nobody else can run this hop again. It also went by where you are and the places this device was dealt before. We leave that out of any code, so this hop has none.');
});

test('the script deals the same hop as the page', () => {
	const stops = hop(places, { seed: parseInt('1x9k2f3', 36), minute: MINUTE, start: 'NoHo' });
	const out = execFileSync(process.execPath, ['scripts/rehop.ts', 'nyc', '1x9k2f3', '2027-01-11T19:07Z', 'NoHo'], { cwd: new URL('../..', import.meta.url), encoding: 'utf8' });
	assert.match(out, /^3,419 places in the file, with map changes up to [A-Z][a-z]+ 20\d\d\.\n/);
	assert.equal(stops.length, 3);
	for (const [i, { found, says }] of stops.entries()) assert.ok(out.includes(`Stop ${i + 1}, around ${['2:07 pm', '3:05 pm', '4 pm'][i]}: ${found.place.name} (${found.place.id})`) && out.includes(`(${found.name})\n${says}\n`), out);
});

test('a hop sends nobody to the same sight twice: one stop at most is about something close by', () => {
	let withOne = 0;
	for (let seed = 1; seed <= 400; seed++) {
		const near = hop(places, { seed, minute: MINUTE, start: seed % 2 ? '' : 'NoHo' }).filter((s) => s.found.name.startsWith('near-'));
		assert.ok(near.length <= 1, `seed ${seed}: ${near.map((s) => trying(s.found.name, s.found.place)).join(' / ')}`);
		withOne += near.length;
	}
	assert.ok(withOne > 20, 'sights still have their turn');
});

/** The mood of the "Laugh" button, and the places in the order they suit it. Only some places have moods. */
const LAUGH = { mood: 'playful_mood' as const, order: suited(places.map((p) => p.id), only('playful_mood'), JSON.parse(readFileSync(new URL('../../static/places/nyc-moods.json', import.meta.url), 'utf8')) as Moods) };
test('a hop by a mood keeps every rule and says where the mood had a part, and a hop without one is as it was', () => {
	const good = new Set(LAUGH.order.slice(0, Math.ceil(LAUGH.order.length / 2)));
	let suits = 0, named = 0, plain = 0, bars = 0;
	assert.ok(LAUGH.order.length > 500 && LAUGH.order.length < places.length / 2);
	for (let seed = 1; seed <= 120; seed++) {
		const minute = MINUTE + (seed % 5) * 1440 + [-247, -67, 53, 173, 293, 413, 533][seed % 7], draw = { seed, minute, start: seed % 3 ? '' : ['NoHo', 'Harlem', 'Astoria', 'Park Slope'][seed % 4] };
		// With no mood chosen, nothing about the hop changes.
		assert.equal(told(hop(places, draw, { mood: null, order: LAUGH.order })), told(hop(places, draw)));
		const got = hop(places, draw, LAUGH);
		assert.equal(told(got), told(hop(places, draw, LAUGH)));
		assert.ok(got.length);
		assert.equal(new Set(got.map((s) => s.found.place.kind)).size, got.length, 'no kind twice');
		for (const [i, { found, minute: at, far, says }] of got.entries()) {
			const then = new Date(at * 60_000), { place } = found;
			assert.ok((openLikely(place, then) ?? 0) >= LEFT && (openFor(place.hours, then) ?? 0) >= LEFT, `${place.name} at ${then.toISOString()}`);
			assert.equal(at, i ? Math.ceil((got[i - 1].minute + STAY + BETWEEN) / 5) * 5 : minute);
			if (i) assert.ok(far! <= REACH && far === miles(got[i - 1].found.place.at, place.at));
			if (place.kind === 'bar') { bars++; assert.ok(cityTime(then).minute >= 1020 && i === got.length - 1); }
			// The counts name the mood only at a stop where the dealer went by it, and there only when it left fewer places. Such a place is in the better half for it.
			if (says.includes('that may be good for a laugh.\n')) { named++; assert.ok(found.mood, says); }
			assert.doesNotMatch(says, /undefined|null/);
			if (found.mood) { suits++; assert.ok(good.has(place.id)); } else plain++;
		}
	}
	// Where no place within reach suits the mood, the stop is dealt as any other is.
	assert.ok(suits > 150 && named > 150 && plain > 20 && bars > 5, `${suits} ${named} ${plain} ${bars}`);
});

test('a hop by a mood has no code, and says so in the words a card uses', () => {
	const draw = { seed: 99, minute: MINUTE, start: 'NoHo' }, got = hop(places, draw, LAUGH), from: [number, number] = [-73.99, 40.73];
	assert.notEqual(told(got), told(hop(places, draw)));
	const said = again(places, got, draw, LAUGH);
	assert.equal(said, 'Nobody else can run this hop again. It also went by the mood you chose. We leave that out of any code, so this hop has none.');
	assert.doesNotMatch(said, /Seed|Minute/);
	const one = deal(places, new Date(MINUTE * 60_000), { ...LAUGH, random: seeded(99) })!;
	assert.equal(said, picked(places, one, { ...draw, start: '' }, LAUGH, false).again.replaceAll('draw', 'hop'));
	// Where somebody is comes first, as on a card.
	assert.equal(again(places, hop(places, draw, { ...LAUGH, from }), draw, { ...LAUGH, from }), 'Nobody else can run this hop again. It also went by where you are and the mood you chose. We leave that out of any code, so this hop has none.');
	// A mood that changed nothing is not named, and then anybody can deal the hop.
	assert.match(again(places, hop(places, draw), draw, LAUGH), /^Anybody can run this hop again/);
	// A fresh hop goes by the mood too, from a neighborhood and from where somebody is.
	for (const own of [{}, { from }]) {
		const { code, stops } = fresh(places, 'NoHo', { ...own, ...LAUGH, seen: [] }, MINUTE * 60_000, () => 99);
		assert.equal(told(stops), told(hop(places, { ...readRoll(code)!, start: 'from' in own ? '' : 'NoHo' }, { ...own, ...LAUGH, seen: [] })));
		assert.ok(stops.some((s) => s.found.mood));
	}
});

test('the walking link goes through every stop in order, on foot', () => {
	const at = hop(places, { seed: 123456789, minute: MINUTE, start: 'NoHo' }).map((s) => s.found.place.at), [a, b, c] = at.map(([lng, lat]) => `${lat},${lng}`);
	assert.equal(at.length, 3);
	assert.equal(route(at), `https://www.google.com/maps/dir/?api=1&origin=${a}&destination=${c}&waypoints=${b}&travelmode=walking`);
	assert.equal(route(at.slice(0, 2)), `https://www.google.com/maps/dir/?api=1&origin=${a}&destination=${b}&travelmode=walking`);
	// Longer than a hop gets, the stops between are still all there, in their order.
	assert.equal(new URL(route([...at, at[0]])).searchParams.get('waypoints'), `${b}|${c}`);
});

test('plans taken as a hop are one group in the order of the hop, until one stop is left', () => {
	const plan = (id: string, more: Partial<Plan> = {}): Plan => ({ id, place: id, text: id, at: 1, ...more });
	const old = plan('old'), [a, b, c] = [5, 60, 115].map((minute) => plan(`stop at ${minute}`, { hop: 'x.y.0.', minute, at: 2 })), other = [7, 65].map((minute) => plan(`other at ${minute}`, { hop: 'z.y.0.', minute, at: 3 }));
	// Plans from before there were hops are as they were.
	assert.deepEqual(hops([old, plan('older')]), [old, plan('older')]);
	assert.deepEqual(hops([c, a, old, b]), [[a, b, c], old]);
	assert.deepEqual(hops([...other, old, a, b, c]), [other, old, [a, b, c]]);
	assert.deepEqual(hops([a, old, c]), [[a, c], old]);
	assert.deepEqual(hops([old, c]), [old, c]);
	assert.deepEqual(hops([]), []);
});
