import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { visit } from './city.ts';
import type { Place } from './data.ts';
import { afresh, answered, fitting, freshMeet, freshRoll, hood, how, lines, over, picked, readMeet, readRoll, redeal, rolled, timed, trace, upTo, writeRoll, type Draw } from './how.ts';
import { deal, miles, seeded, type Step, type Want } from './ui.ts';

visit('nyc');
const places = (JSON.parse(readFileSync(new URL('../../static/places/nyc.json', import.meta.url), 'utf8')) as { places: Place[] }).places;
/** A Monday afternoon in New York, with no holiday near it. */
const MINUTE = Date.parse('2027-01-11T19:07Z') / 60_000, AT = new Date(MINUTE * 60_000);
/** What the card says of running its draw again. */
const again = (...given: Parameters<typeof picked>) => picked(...given).again;
const card = (draw: Draw) => { const found = redeal(places, draw)!; return `${found.place.id} ${found.name}\n${how(found, 'New York', { areas: hood(places, draw.start) })}`; };

test('a seed gives the same numbers every time, and another seed gives others', () => {
	const a = seeded(7), b = seeded(7), c = seeded(8), run = (r: () => number) => Array.from({ length: 50 }, r);
	const first = run(a);
	assert.deepEqual(first, run(b));
	assert.notDeepEqual(first, run(c));
	assert.ok(first.every((n) => n >= 0 && n < 1) && new Set(first).size === 50);
});
test('the same seed, minute and start give the same place and the same counts, and another seed can give another', () => {
	for (const start of ['', 'NoHo']) {
		const draw = { seed: 123456789, minute: MINUTE, start };
		assert.equal(card(draw), card({ ...draw }));
		assert.match(card(draw), /^n?\w+ [a-z]+-\w+\n3,419 places in New York\.\n[\s\S]+One drawn\.$/);
		assert.ok(new Set(Array.from({ length: 12 }, (_, seed) => card({ ...draw, seed }).split(' ')[0])).size > 1);
	}
	// A neighborhood is dealt in or next to it, and the minute counts as much as the seed.
	assert.match(card({ seed: 1, minute: MINUTE, start: 'NoHo' }), /within a mile of NoHo/);
	assert.ok(new Set([0, 300, 600, 720].map((later) => card({ seed: 1, minute: MINUTE + later, start: '' }).split('\n')[2])).size > 1);
});
test('rolling on makes each seed from the last, and never the same place twice', () => {
	const draw = { seed: 42, minute: MINUTE, start: 'Harlem' }, ids = Array.from({ length: 12 }, (_, rolls) => redeal(places, { ...draw, rolls })!.place.id);
	assert.equal(new Set(ids).size, 12);
	// Asked for out of order, or after another link, each roll is still the same card.
	redeal(places, { ...draw, seed: 43, rolls: 3 });
	assert.deepEqual([7, 2, 11, 0].map((rolls) => redeal(places, { ...draw, rolls })!.place.id), [ids[7], ids[2], ids[11], ids[0]]);
});
test('the script deals the same card as the page', () => {
	const found = redeal(places, { seed: parseInt('1x9k2f3', 36), minute: MINUTE, start: 'NoHo', rolls: 2 })!;
	const out = execFileSync(process.execPath, ['scripts/redeal.ts', 'nyc', '1x9k2f3', '2027-01-11T19:07Z', 'NoHo', '2'], { cwd: new URL('../..', import.meta.url), encoding: 'utf8' });
	assert.ok(out.includes(`${found.place.name} (${found.place.id})`) && out.includes(`(${found.name})`) && out.endsWith(`${how(found, 'New York', { areas: hood(places, 'NoHo') })}\n`));
	assert.match(out, /^3,419 places in the file, with map changes up to [A-Z][a-z]+ 20\d\d\.\n/);
});
test('a card says how to run its draw again, or what else had a part so that nobody can', () => {
	const seed = 99, draw = { seed, minute: MINUTE, start: '' }, run = (given: Want) => deal(places, AT, { ...given, random: seeded(seed) })!;
	const plain = again(places, run({}), draw, {}, false);
	assert.equal(plain, `Anybody can run this draw again and get the same place and the same counts.\nSeed ${seed.toString(36)}.\nMinute 2027-01-11T19:07Z, which is 2:07 pm on January 11, 2027 in New York.\nStarted from all of New York.\nPlaces file with map changes up to ${upTo(places)}.`);
	// What the card says is enough to deal it again.
	const [, code, minute] = /Seed (\w+)\.\nMinute (\S+),/.exec(plain)!;
	assert.equal(redeal(places, { seed: parseInt(code, 36), minute: Date.parse(minute) / 60_000, start: '' })!.place.id, run({}).place.id);
	// Words nobody could read change nothing, so the code still stands.
	assert.match(again(places, run({}), draw, {}, true), /^Anybody can/);
	const noho = { areas: hood(places, 'NoHo') };
	assert.match(again(places, run(noho), { ...draw, start: 'NoHo' }, noho, false), /^Anybody can[\s\S]+Started from NoHo\./);

	// The place a deal would give is one this device has had, so it waits and another comes up.
	const me = { from: [-73.99, 40.73] as [number, number] }, bar = { kinds: ['bar' as const] }, seen = [run({}).place.id], met = [run({ ...me, ...bar }).place.id];
	const none = (given: Want, typed = false) => { const says = again(places, run(given), draw, given, typed); assert.doesNotMatch(says, /Seed|Minute|\d{4}-\d\d/); return says; };
	assert.equal(none({ seen }), 'Nobody else can run this draw again. It also went by the places this device was dealt before. We leave that out of any code, so this draw has none.');
	assert.equal(none(me), 'Nobody else can run this draw again. It also went by where you are. We leave that out of any code, so this draw has none.');
	assert.equal(none({ ...me, ...bar, seen: met }, true), 'Nobody else can run this draw again. It also went by where you are, the words you typed and the places this device was dealt before. We leave those out of any code, so this draw has none.');
	assert.match(none({ mood: 'playful_mood', order: places.map((p) => p.id) }), /went by the mood you chose\./);
	// A place dealt earlier on this visit is memory too. Places it would not have dealt anyway had no part, and are not blamed.
	assert.match(none({ not: seen }), /went by the places this device was dealt before\./);
	assert.equal(none({ ...me, ...bar, seen: places.filter((p) => p.kind === 'cafe').map((p) => p.id) }, true), 'Nobody else can run this draw again. It also went by where you are and the words you typed. We leave those out of any code, so this draw has none.');
});
test('a card deals its draw again where it stands, and says the same only when the same came out', () => {
	const seed = 99, draw = { seed, minute: MINUTE, start: '' }, found = deal(places, AT, { random: seeded(seed) })!, run = picked(places, found, draw, {}, false).draw!;
	assert.deepEqual(run, { ...draw, gave: `${found.place.id} ${found.name}\n${how(found, '')}` });
	assert.equal(afresh(places, run), `Dealt again in this browser just now: ${found.place.name}, with the same counts.`);
	// A draw that went by more than the seed, the minute and the start has nothing to deal again.
	const me = { from: [-73.99, 40.73] as [number, number] };
	assert.equal(picked(places, deal(places, AT, { ...me, random: seeded(seed) })!, draw, me, false).draw, undefined);
	// Another seed is another draw, and the place it gave is named.
	const other = redeal(places, { ...draw, seed: seed + 1 })!;
	assert.notEqual(other.place.id, found.place.id);
	assert.equal(afresh(places, { ...run, seed: seed + 1 }), `Dealt again in this browser just now, and it did not match. This time it gave ${other.place.name}.`);
	// It is dealt, and not read back from the first deal: in a list just as long without the place, what was kept would still name it.
	assert.equal(redeal(places, draw)!.place.id, found.place.id);
	const gone = places.map((p) => (p.id === found.place.id ? { ...places.find((x) => x.id !== p.id)!, id: 'gone' } : p));
	assert.match(afresh(gone, run), /^Dealt again in this browser just now, and it did not match\. This time it gave /);
	// The same place with other counts is not a match either.
	assert.equal(afresh(places, { ...run, gave: `${run.gave} ` }), `Dealt again in this browser just now, and it did not match. This time it gave ${found.place.name}, with another thing to try or other counts.`);
	assert.equal(afresh([], run), 'Dealt again in this browser just now, and it did not match. This time it gave no place.');
	// A card from a roll link carries its draw too, however far it was rolled on.
	const third = rolled(places, writeRoll({ seed, minute: MINUTE, start: 'NoHo' }), 2, MINUTE * 60_000)!;
	assert.equal(third.count.draw.rolls, 2);
	assert.equal(afresh(places, third.count.draw), `Dealt again in this browser just now: ${redeal(places, { seed, minute: MINUTE, start: 'NoHo', rolls: 2 })!.place.name}, with the same counts.`);
});
test('a roll link is read back as it was written, and anything else is not a roll', () => {
	for (const start of ['', 'NoHo', 'St. Bens', "Hell's Kitchen", 'Bedford-Stuyvesant']) {
		const draw = { seed: 4294967295, minute: MINUTE, rolls: 7, start };
		assert.deepEqual(readRoll(writeRoll(draw)), draw);
		assert.match(writeRoll(draw), /^[0-9a-z.]+\.7\.[\w.'%-]*$/);
	}
	for (const bad of ['', 'new.NoHo', '1x9k2f3', '1x9k2f3.htg4s', 'zzzzzzz.htg4s.0.', '1x9k2f3.htg4s.100.', '1x9k2f3.htg4s.0.%E0%A4%A', 'ABC.htg4s.0.']) assert.equal(readRoll(bad), null, bad);
	const made = readRoll(freshRoll('NoHo', MINUTE * 60_000 + 59_000))!;
	assert.deepEqual([made.minute, made.rolls, made.start], [MINUTE, 0, 'NoHo']);
	assert.notEqual(freshRoll(''), freshRoll(''));
});
test('everybody with a roll link gets the same card, whenever they press', () => {
	const code = writeRoll({ seed: 2024, minute: MINUTE, start: 'NoHo' }), now = MINUTE * 60_000;
	const a = rolled(places, code, 0, now)!, b = rolled(places, code, 0, now + 29 * 60_000)!;
	assert.deepEqual(a, b);
	assert.match(a.href, /^\/\?go=\w+&try=[a-z]+-\w+#roll=1k8\.\w+\.0\.NoHo$/);
	assert.equal(a.because.says, 'Rolled together at 2:07 pm. Everybody with the link gets this card.');
	assert.match(a.count.again, /^Anybody with the link gets the same place and the same counts\.\nSeed 1k8\.\nMinute 2027-01-11T19:07Z, which is 2:07 pm on January 11, 2027 in New York\.\nStarted from NoHo\./);
	// Rolling again from the card's own address is the next card of the first link, on any phone.
	const next = rolled(places, a.because.roll, 1, now)!, direct = rolled(places, writeRoll({ seed: 2024, minute: MINUTE, start: 'NoHo', rolls: 1 }), 0, now)!;
	assert.deepEqual(next, direct);
	assert.notEqual(next.because.place, a.because.place);
	assert.match(next.count.again, /Seed 1k8, rolled on 1 time\./);
});
test('an old roll, one from a clock far ahead, one rolled forty times and one from nowhere deal nothing', () => {
	const draw = { seed: 5, minute: MINUTE, start: '' }, now = MINUTE * 60_000, min = 60_000;
	assert.deepEqual([0, 30, 31, -10, -11].map((age) => over(draw, now + age * min)), [false, false, true, false, true]);
	assert.equal(rolled(places, writeRoll(draw), 0, now + 31 * min), null);
	assert.equal(rolled(places, writeRoll(draw), 0, now - 11 * min), null);
	assert.ok(rolled(places, writeRoll({ ...draw, rolls: 39 }), 1, now));
	assert.equal(over({ ...draw, rolls: 40 }, now), true);
	assert.equal(rolled(places, writeRoll({ ...draw, rolls: 40 }), 1, now), null);
	assert.equal(rolled(places, writeRoll({ ...draw, start: 'Nowhere' }), 0, now), null);
	assert.equal(rolled(places, 'not a roll', 0, now), null);
	// Four in the morning on a Tuesday: whatever is open is dealt, and when nothing is, nothing.
	assert.equal(rolled([], writeRoll(draw), 0, now), null);
});

test('a time limit is printed with the seed, and the script takes it and deals the same card', () => {
	const seed = parseInt('1x9k2f3', 36), draw = { seed, minute: MINUTE, start: 'NoHo', spare: 30 }, noho = { areas: hood(places, 'NoHo'), spare: 30 };
	const found = deal(places, AT, { ...noho, random: seeded(seed) })!, says = again(places, found, draw, noho, false);
	assert.match(says, /^Anybody can[\s\S]+Started from NoHo\.\nTime limit 30 minutes\.\nPlaces file/);
	assert.equal(redeal(places, draw)!.place.id, found.place.id);
	assert.ok(found.time!.walk !== null && 2 * found.time!.walk + found.time!.there <= 30);
	const out = execFileSync(process.execPath, ['scripts/redeal.ts', 'nyc', '1x9k2f3', '2027-01-11T19:07Z', 'NoHo', '0', '30'], { cwd: new URL('../..', import.meta.url), encoding: 'utf8' });
	assert.ok(out.includes(`${found.place.name} (${found.place.id})`) && out.includes(`\n${timed(found.time!)}\n`) && out.endsWith(`${how(found, 'New York', noho)}\n`));
	// Without the limit the same seed is another draw, so a card that left it out could not be run again.
	assert.notEqual(how(redeal(places, { ...draw, spare: undefined })!, ''), how(found, ''));
	// From where they are, the limit went by the walk from there, and that stays out of any code.
	const me = { from: [-73.99, 40.73] as [number, number], spare: 30 };
	assert.match(again(places, deal(places, AT, { ...me, random: seeded(seed) })!, { ...draw, start: '' }, me, false), /^Nobody else can run this draw again\. It also went by where you are\./);
	// A roll link carries no limit, so it deals as it did.
	assert.equal(rolled(places, writeRoll({ seed, minute: MINUTE, start: 'NoHo' }), 0, MINUTE * 60_000)!.because.place, redeal(places, { seed, minute: MINUTE, start: 'NoHo' })!.place.id);
});

test('the receipt says that bars were left out for a child, and not that the visitor said no to them', () => {
	const steps = [{ what: 'all' as const, n: 9 }, { what: 'no' as const, n: 5 }];
	assert.match(how({ steps }, 'New York', { refused: ['bar'], young: true }), /^5 after leaving out bars, since a child is coming along\.$/m);
	assert.match(how({ steps }, 'New York', { refused: ['bar', 'cafe'], young: true }), /^5 after leaving out what you said no to, and bars, since a child is coming along\.$/m);
	assert.match(how({ steps }, 'New York', { refused: ['bar'] }), /^5 after leaving out what you said no to\.$/m);
});

test('where each place went adds up to the counts, and the lines stand for the steps', () => {
	const found = redeal(places, { seed: 42, minute: MINUTE, start: 'NoHo', spare: 30 })!, shown = trace(found, 'New York', { areas: hood(places, 'NoHo') });
	assert.equal(shown.place, found.place.id);
	// One or two places of a crowd get no line of their own, so there can be fewer lines than steps.
	assert.ok(shown.steps <= found.steps.length && shown.steps > 2);
	assert.equal(shown.lines.at(-1), 'One drawn');
	assert.equal(`${shown.lines.join('.\n')}.`, how(found, 'New York', { areas: hood(places, 'NoHo') }));
	// At every step a map shows as many places as the count beside it says, and at the end the one that was dealt.
	found.steps.forEach(({ n }, at) => assert.equal(places.filter((p) => !((found.out.get(p.id) ?? Infinity) <= at)).length, n));
	shown.lines.slice(0, shown.steps).forEach((line, at) => assert.equal(places.filter((p) => !((shown.out.get(p.id) ?? Infinity) <= at)).length, Number(line.split(' ')[0].replaceAll(',', '')), line));
	assert.deepEqual(places.filter((p) => !((shown.out.get(p.id) ?? Infinity) <= shown.steps)), [found.place]);
});
test('a deal that finds nothing still says where the places went, and claims no draw', () => {
	let miss: Parameters<NonNullable<Want['missed']>>[0] | undefined;
	// Four in the morning on a Monday, with half an hour, from a neighborhood.
	const late = new Date(Date.parse('2027-01-11T09:00Z'));
	const found = deal(places, late, { areas: hood(places, 'NoHo'), spare: 30, kinds: ['museum'], random: seeded(1), missed: (m) => (miss = m) });
	assert.equal(found, null);
	assert.ok(miss && miss.steps.length > 1 && miss.steps.at(-1)!.n === 0);
	const shown = trace(miss, 'New York', { areas: hood(places, 'NoHo') });
	assert.equal(shown.place, '');
	assert.doesNotMatch(shown.lines.join('\n'), /One drawn/);
	assert.equal(miss.out.size, places.length);
});
test('three cards in a row with 30 minutes from NoHo all stay within the walk', () => {
	for (let seed = 1; seed <= 40; seed++) for (let rolls = 0; rolls < 3; rolls++) {
		const found = redeal(places, { seed, minute: MINUTE, start: 'NoHo', spare: 30, rolls })!;
		// Thirty minutes leaves five each way at the most, with twenty there. Five minutes is a fifth of a mile.
		assert.ok(found.time && 2 * (found.time.walk ?? 0) + found.time.there <= 30 && found.time.there >= 20, `${seed} ${rolls} ${found.place.name}`);
		assert.ok(miles(hood(places, 'NoHo')[0].slice(1) as [number, number], found.place.at) < 0.25, `${seed} ${rolls} ${found.place.name} is too far`);
	}
});
test('a place for two fits both people, and is the same for both', () => {
	const draw: Draw = { seed: 77, minute: MINUTE, start: 'NoHo', spare: 90, both: { start: 'Chelsea', spare: 90 }, size: places.length };
	const found = redeal(places, draw)!, a = hood(places, 'NoHo')[0], b = hood(places, 'Chelsea')[0];
	assert.ok(found.time && found.their);
	for (const [t, from] of [[found.time, a], [found.their, b]] as const) {
		assert.equal(t.walk, Math.round(Number(miles([from[1], from[2]], found.place.at).toFixed(1)) * 25));
		assert.ok(t.there >= 20 && 2 * t.walk! + t.there <= 90);
	}
	// Every place the deal could have given fits both, counted here from the places alone.
	const fits = (p: Place, from: typeof a) => 90 - 2 * Math.round(Number(miles([from[1], from[2]], p.at).toFixed(1)) * 25) >= 20;
	assert.ok(places.filter((p) => !((found.out.get(p.id) ?? Infinity) <= found.steps.findIndex((s) => s.what === 'both'))).every((p) => fits(p, a) && fits(p, b)));
	assert.match(how(found, 'New York', { areas: [a], both: { name: 'Chelsea', at: [b[1], b[2]], spare: 90 } }), /that fit in 90 minutes from NoHo,[^\n]+\n[\d,]+ that also fit in 90 minutes from Chelsea\./);
	// The link carries all of it, and gives the same card wherever it is opened.
	const code = writeRoll(draw);
	assert.deepEqual(readRoll(code), { seed: 77, minute: MINUTE, rolls: 0, start: 'NoHo', spare: 90, both: { start: 'Chelsea', spare: 90 }, size: places.length });
	const one = rolled(places, code, 0, MINUTE * 60_000)!, two = rolled(places, code, 0, MINUTE * 60_000 + 60_000)!;
	assert.equal(one.href, two.href);
	assert.match(one.because.says, /^Rolled for two at \d+:\d\d [ap]m\. From the middle of NoHo: .+ From the middle of Chelsea: .+ minutes there/);
	assert.equal(one.trace.place, found.place.id);
	// With another list of places the same link would give another card, so it gives none.
	assert.equal(rolled(places.slice(1), code, 0, MINUTE * 60_000), null);
	// A part that went missing is no link at all.
	for (const bad of [`${code}~x`, code.replace('~90~', '~45~'), code.split('~').slice(0, 3).join('~')]) assert.equal(readRoll(bad), null, bad);
});
test('with no place for two, it says how much time would find one, by dealing again', () => {
	const ask = readMeet(freshMeet('NoHo', 30))!;
	assert.deepEqual({ spare: ask.spare, start: ask.start }, { spare: 30, start: 'NoHo' });
	assert.equal(readMeet('zz.45.NoHo'), null);
	const near = fitting(places, answered(ask, 'East Village', 30, places.length, MINUTE * 60_000));
	assert.ok(near.reach > 0 && near.more === undefined);
	// Too far for half an hour on either side, however long the other has.
	const far = fitting(places, answered(ask, 'Upper West Side', 30, places.length, MINUTE * 60_000));
	assert.deepEqual(far, { reach: 0, more: undefined });
	// The count is the deal's own: the first roll from it has that many to choose from.
	const draw = answered(ask, 'East Village', 30, places.length, MINUTE * 60_000);
	assert.equal(redeal(places, draw)!.reach, near.reach);
});
test('somebody who asked for free is not dealt a place the map says charges, while another is within reach', () => {
	const areas = hood(places, 'Midtown');
	for (let seed = 1; seed <= 60; seed++) {
		const found = deal(places, AT, { areas, kinds: ['museum'], things: ['free'], random: seeded(seed) })!;
		assert.notEqual(found.place.fee, 'yes', `${seed} ${found.place.name}`);
		if (found.steps.some((s) => s.what === 'paid')) assert.match(how(found, 'New York', { areas }), /\n[\d,]+ after leaving out places that charge to get in\.\n/);
	}
});
test('a step that leaves out one or two of a crowd is said with the step before it', () => {
	const steps: Step[] = [{ what: 'all', n: 3419 }, { what: 'open', n: 1544 }, { what: 'shop', n: 1543 }, { what: 'dry', n: 114 }, { what: 'long', n: 112, as: 60 }];
	assert.deepEqual(lines({ steps }, 'New York'), ['3,419 places in New York', '1,543 open for 45 minutes or more, after leaving out corner shops', '112 after leaving out bars, since it is before 5 pm, and open for 60 minutes or more', 'One drawn']);
	// On a map, a place goes with the line its step is said in.
	// One that lost the draw goes with "One drawn".
	const shown = trace({ steps, out: new Map([['a', 2], ['b', 3], ['c', 4], ['d', 5]]) }, 'New York');
	assert.deepEqual([shown.steps, [...shown.out]], [3, [['a', 1], ['b', 2], ['c', 2], ['d', 3]]]);
	// A small deal keeps a line for every step.
	assert.equal(lines({ steps: [{ what: 'all', n: 3 }, { what: 'open', n: 2 }, { what: 'long', n: 1, as: 60 }] }, 'New York').length, 4);
});
