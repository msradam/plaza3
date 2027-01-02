import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { visit } from './city.ts';
import type { Place } from './data.ts';
import { afresh, how, on, opens, picked, proof, redeal } from './how.ts';
import { laters } from './later.ts';
import { cityTime, dated, openFor } from './opening.ts';
import { deal, LEFT, seeded } from './ui.ts';

visit('nyc');
const places = (JSON.parse(readFileSync(new URL('../../static/places/nyc.json', import.meta.url), 'utf8')) as { places: Place[] }).places;
/** What is offered at a moment, as the choice says it, and each as the city's own day and clock. */
const said = (now: string) => laters(new Date(now)).map((l) => l.says), clocks = (now: string) => laters(new Date(now)).map((l) => { const t = cityTime(new Date(l.at * 60_000)); return `${(t.date - cityTime(new Date(now)).date) / 86_400_000} ${t.minute}`; });

test('the later times on offer go by the hour and the day', () => {
	// A Monday afternoon with no holiday near it.
	assert.deepEqual(said('2027-01-11T14:00:00-05:00'), ['This evening', 'Tomorrow morning', 'Tomorrow afternoon', 'Saturday afternoon']);
	assert.deepEqual(clocks('2027-01-11T14:00:00-05:00'), ['0 1110', '1 630', '1 840', '5 840']);
	// From 5 pm the evening has begun, so it is no later time.
	assert.deepEqual(said('2027-01-11T16:59:00-05:00')[0], 'This evening');
	assert.deepEqual(said('2027-01-11T17:00:00-05:00'), ['Tomorrow morning', 'Tomorrow afternoon', 'Saturday afternoon']);
	// On Friday and Saturday, Saturday is tomorrow or today. On Sunday it is six days off.
	assert.deepEqual(said('2027-01-15T10:00:00-05:00'), ['This evening', 'Tomorrow morning', 'Tomorrow afternoon']);
	assert.deepEqual(said('2027-01-16T18:00:00-05:00'), ['Tomorrow morning', 'Tomorrow afternoon']);
	assert.deepEqual(clocks('2027-01-10T10:00:00-05:00').at(-1), '6 840');
});
test('a holiday is never offered', () => {
	// The Sunday before a Monday holiday.
	assert.deepEqual(said('2027-01-17T12:00:00-05:00'), ['This evening', 'Saturday afternoon']);
	// New Year's Eve, with New Year's Day after it.
	assert.deepEqual(said('2026-12-31T12:00:00-05:00'), ['Saturday afternoon']);
	// The holiday itself.
	assert.deepEqual(said('2027-01-18T12:00:00-05:00'), ['Tomorrow morning', 'Tomorrow afternoon', 'Saturday afternoon']);
	// Juneteenth on a Saturday is kept on the Friday before, so neither day is offered that Thursday.
	assert.deepEqual(said('2027-06-17T12:00:00-04:00'), ['This evening']);
});
test('the times are on the city’s own clock, also across a change of the clocks', () => {
	// The clocks go forward on March 14 and back on November 7.
	assert.deepEqual(clocks('2027-03-13T23:30:00-05:00'), ['1 630', '1 840']);
	assert.deepEqual(clocks('2027-11-06T09:00:00-04:00'), ['0 1110', '1 630', '1 840']);
	visit('la');
	assert.deepEqual(clocks('2027-01-11T14:00:00-08:00'), ['0 1110', '1 630', '1 840', '5 840']);
	// One moment is Monday night there and Tuesday morning in New York.
	assert.deepEqual(clocks('2027-01-12T01:00:00-05:00'), ['1 630', '1 840', '5 840']);
	visit('nyc');
	assert.deepEqual(clocks('2027-01-12T01:00:00-05:00'), ['0 1110', '1 630', '1 840', '4 840']);
});
test('a card says what the listed hours say of a later minute, or nothing', () => {
	const now = new Date('2027-01-11T14:00:00-05:00'), [evening, morning, , saturday] = laters(now).map((l) => l.at), shop = { hours: 'Mo-Fr 09:00-19:30; Sa 10:00-18:00' };
	assert.equal(on(evening, now), 'today at 6:30 pm');
	assert.equal(opens(shop, evening, now), 'Open today at 6:30 pm, until 7:30 pm, by its listed hours. Check before you go.');
	assert.equal(opens(shop, morning, now), 'Open tomorrow at 10:30 am, until 7:30 pm, by its listed hours. Check before you go.');
	assert.equal(opens(shop, saturday, now), 'Open Saturday at 2 pm, until 6 pm, by its listed hours. Check before you go.');
	assert.equal(opens({ hours: '24/7' }, saturday, now), 'Open Saturday at 2 pm, by its listed hours. Check before you go.');
	// Closed then, closing too soon, hours nobody can read and no hours at all.
	for (const hours of ['Mo-Fr 09:00-17:00', 'Sa 10:00-14:30', 'by appointment', undefined]) assert.equal(opens({ hours }, saturday, now), '', hours);
	// A minute that has come, one too far off to name by its day, and a holiday.
	assert.equal(opens(shop, evening, new Date(evening * 60_000)), '');
	assert.equal(opens(shop, saturday + 7 * 1440, now), '');
	assert.equal(opens({ hours: 'Mo-Su 09:00-20:00' }, Date.parse('2027-01-18T14:00:00-05:00') / 60_000, now), '');
});
test('for a later time only hours listed for that day are dealt, and never old ones', () => {
	const p = (id: string, hours: string | undefined, more: Partial<Place> = {}): Place => ({ id, name: id, kind: 'cafe', at: [-74, 40.7], hours, ...more });
	const all = [p('yes', '09:00-20:00'), p('none', undefined), p('odd', 'by chance'), p('shut', '15:00-20:00'), p('soon', '09:00-14:30'), p('old', '09:00-20:00', { checked: '2021-03' }), p('older', '09:00-20:00', { edited: '2019-01' })];
	const saturday = new Date('2027-01-16T14:00:00-05:00'), seen = new Set<string>(), usual = new Set<string>();
	for (let i = 0; i < 300; i++) { seen.add(deal(all, saturday, { ahead: true })!.place.id); usual.add(deal(all, saturday)!.place.id); }
	assert.deepEqual([...seen], ['yes']);
	// For now, old hours still come up, only less often.
	assert.deepEqual([...usual].sort(), ['old', 'older', 'yes']);
	assert.equal(deal(all.slice(1), saturday, { ahead: true }), null);
	// A holiday's hours are a guess, which does for now and not for later.
	const holiday = new Date('2027-01-18T14:00:00-05:00');
	assert.equal(deal(all, holiday)!.place.id.length > 0, true);
	assert.equal(deal(all, holiday, { ahead: true }), null);
	// The same over the whole city: every place dealt has hours that say it is open then, checked within two years.
	for (let seed = 0; seed < 200; seed++) {
		const { place } = deal(places, saturday, { ahead: true, random: seeded(seed) })!;
		assert.ok((openFor(place.hours, saturday) ?? 0) >= LEFT && !dated(place, saturday), place.id);
	}
});
test('the same seed and later minute deal the same card again, and the card says how', () => {
	const minute = Date.parse('2027-01-16T19:00Z') / 60_000, draw = { seed: 123456789, minute, start: '', ahead: true }, card = (d: typeof draw) => { const found = redeal(places, d)!; return `${found.place.id} ${found.name}\n${how(found, 'New York')}`; };
	assert.equal(card(draw), card({ ...draw }));
	assert.equal(card({ ...draw, start: 'NoHo' }), card({ ...draw, start: 'NoHo' }));
	assert.ok(new Set(Array.from({ length: 12 }, (_, seed) => card({ ...draw, seed }).split(' ')[0])).size > 1);
	// Old hours are left out for later, so fewer places are open long enough than the same minute counts for now.
	const open = (d: object) => Number(/^([\d,]+) open for 45 minutes or more/m.exec(card({ ...draw, ...d }))![1].replace(',', ''));
	assert.ok(open({}) < open({ ahead: false }));
	// The minute is still to come, so the card says what it is and not what it was.
	const found = deal(places, new Date(minute * 60_000), { ahead: true, random: seeded(draw.seed) })!, { again: says, draw: run } = picked(places, found, draw, { ahead: true }, false);
	assert.equal(says, `Anybody can run this draw again and get the same place and the same counts.\n${proof(places, draw)}`);
	assert.match(says, /\nMinute 2027-01-16T19:00Z, which is 2 pm on January 16, 2027 in New York\.\nStarted from all of New York\.\nDealt ahead of time, by listed hours alone\.\nPlaces file/);
	assert.doesNotMatch(proof(places, { ...draw, ahead: false }), /ahead/);
	// Dealt again on the card, a later deal still goes by listed hours alone and comes out the same.
	assert.equal(afresh(places, run!), `Dealt again in this browser just now: ${found.place.name}, with the same counts.`);
	// The script takes the same word and gives the same card.
	const out = execFileSync(process.execPath, ['scripts/redeal.ts', 'nyc', draw.seed.toString(36), '2027-01-16T19:00Z', '', '0', '', 'ahead'], { cwd: new URL('../..', import.meta.url), encoding: 'utf8' });
	assert.ok(out.includes(`${found.place.name} (${found.place.id})`) && out.includes(`(${found.name})`) && out.endsWith(`${how(found, 'New York')}\n`));
});
