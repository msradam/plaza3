import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ask } from './ask.ts';
import type { Place } from './data.ts';
import { doable, holds, mapped, mentioned, THINGS } from './things.ts';
import { asking } from './asks.ts';
import { pickTry, trying } from './tries.ts';
import { reason } from './how.ts';
import { deal } from './ui.ts';

const noon = new Date('2027-01-05T17:00:00Z');
const p = (id: string, kind: Place['kind'], more: Partial<Place> = {}): Place => ({ id, name: id, kind, at: [-73.98, 40.73], hours: 'Mo-Su 00:00-24:00', checked: '2026-12', ...more });
const city = { city: 'New York', has: new Set<Place['kind']>(['cafe', 'bar', 'book', 'library']) };

test('the page and the program that counts reviews know the same things', () => {
	const py = readFileSync(new URL('../../classifier/things.py', import.meta.url), 'utf8').split('THINGS = {')[1].split('\n}')[0];
	assert.deepEqual(Object.keys(THINGS).sort(), [...py.matchAll(/^ {4}"(\w+)":/gm)].map((m) => m[1]).sort());
	for (const [k, t] of Object.entries(THINGS)) assert.ok(t.try && t.try.length < 60 && t.ask, k);
});
test('every city file names only things we know, and only what the counted list says', () => {
	const counted = JSON.parse(readFileSync(new URL('../../scripts/things.json', import.meta.url), 'utf8'));
	let n = 0;
	for (const slug of ['nyc', 'la', 'chicago', 'sf', 'seattle', 'boston', 'philly'])
		for (const x of JSON.parse(readFileSync(new URL(`../../static/places/${slug}.json`, import.meta.url), 'utf8')).places as Place[]) {
			const sold = x.kind === 'book' || x.kind === 'museum' ? 'games' : x.kind === 'music' ? 'used' : '';
			assert.deepEqual(x.has ?? [], (counted[x.id] ?? []).filter((k: string) => k !== sold).slice(0, 8), x.name);
			for (const k of x.has ?? []) assert.ok(THINGS[k], k);
			n += x.has ? 1 : 0;
		}
	assert.ok(n > 500, String(n));
});
test('a suggestion about a thing is only made where somebody mentioned it', () => {
	const cat = p('Shop', 'book', { has: ['cat', 'used'] });
	assert.equal(trying('thing-cat', p('Shop', 'cafe', { has: ['cat'], sort: 'Cat cafe' })), null, 'the cats are why anybody goes');
	assert.equal(trying('thing-cat', cat), THINGS.cat.try);
	for (const bad of ['any-1--#x', 'any-01', 'thing-fire', 'thing-toString', 'thing-', 'thing']) assert.equal(trying(bad, cat), null, bad);
	assert.equal(trying('thing-cat', p('Other', 'book')), null);
	assert.deepEqual(doable(p('Records', 'music', { has: ['vinyl', 'cat'] })), ['thing-cat']);
	const names = Array.from({ length: 300 }, (_, i) => pickTry(cat, i / 300));
	assert.equal(names.filter((n) => n.startsWith('thing-')).length, 300, 'what is known about the place comes first');
	for (const n of names) assert.ok(trying(n, cat), n);
	assert.equal(asking('thing-cat@n1', 'Shop'), 'Did you meet the cat at Shop?');
	assert.equal(asking('thing-toString@n1', 'Shop'), 'Did you make it to Shop?');
});
test('it says what was mentioned and what the map lists, apart', () => {
	assert.equal(mentioned(p('a', 'cafe', { has: ['cat', 'fire', 'couch'] }), ['fire']), 'People have mentioned a fireplace, a cat, and couches or armchairs.');
	assert.equal(mentioned(p('a', 'cafe')), '');
	assert.equal(mentioned(p('a', 'cafe', { has: ['nonsense'] })), '');
	assert.equal(mapped({ out: 1, wifi: 1, food: ['Mexican'] }), 'Seats outside. Wifi. Mexican food.');
	assert.ok(holds({ chair: 'yes' }, 'chair') && !holds({ chair: 'limited' }, 'chair'));
});
test('wishes for a thing are read, refused and answered', () => {
	const things = (s: string) => ask(s).things.join(' '), without = (s: string) => ask(s).without.join(' ');
	assert.equal(things('somewhere with a fireplace'), 'fire');
	assert.equal(things('a bar with a pool table and a jukebox'), 'pool jukebox');
	assert.equal(things('coffee outside with my dog'), 'dogs yard');
	assert.equal(things('it is cold outside'), '');
	assert.equal(things('good wifi'), 'wifi');
	assert.equal(things('a wheelchair accessible cafe'), 'chair');
	assert.equal(without('no cats please'), 'cat');
	assert.equal(things('no cats please'), '');
	const all = [p('plain', 'cafe'), p('warm', 'cafe', { has: ['fire'] }), p('cat', 'cafe', { has: ['cat'] }), p('pub', 'bar', { has: ['fire'] }), p('deck', 'cafe', { out: 1 })];
	for (let i = 0; i < 40; i++) {
		const random = () => (i * 0.137) % 1;
		const fire = deal(all, noon, { things: ['fire'], random })!;
		assert.equal(fire.place.id, 'warm', 'no bar at noon');
		assert.equal(fire.name, 'thing-fire');
		assert.equal(reason(fire, city), 'People have mentioned a fireplace.');
		assert.equal(deal(all, noon, { things: ['fire'], kinds: ['bar'], random })!.place.id, 'pub');
		assert.notEqual(deal(all, noon, { without: ['cat'], random })!.place.id, 'cat');
		const out = deal(all, noon, { things: ['yard'], random })!;
		assert.equal(out.place.id, 'deck');
		assert.equal(reason(out, city), 'The map lists seats outside.');
		const none = deal(all, noon, { things: ['piano'], random })!;
		assert.equal(reason(none, city), 'We found nowhere with a piano open right now.');
		const bar = deal(all, noon, { things: ['piano'], kinds: ['bar'], random })!;
		assert.equal(reason(bar, { ...city, kinds: ['bar'] }), 'We found no bars with a piano open right now. A bar.');
	}
	assert.ok(holds(p('x', 'bar', { has: ['roof'] }), 'yard'));
});
test('board games are found where they are played, not where they are sold', () => {
	const all = [p('sells', 'book', { has: ['games'] }), p('plays', 'cafe', { has: ['games'] }), p('plain', 'cafe')];
	const got = deal(all, noon, { kinds: ['game'], random: () => 0.4 })!;
	assert.equal(got.place.id, 'plays');
	assert.equal(deal([...all, p('real', 'game')], noon, { kinds: ['game'], random: () => 0.4 })!.place.id, 'real');
	assert.equal(got.name, 'thing-games');
	assert.equal(reason(got, { ...city, kinds: ['game'] }), 'We have no game cafes in New York. Here is a cafe instead. People have mentioned games to play.');
});
test('what is said to be missing is really missing', () => {
	const noon = new Date('2027-01-11T14:00:00-05:00'), at = (id: string, kind: Place['kind'], has?: string[]) => ({ id, name: id, kind, at: [-74, 40.7], hours: '10:00-23:00', has }) as Place;
	const say = (places: Place[], words: string, not: string[] = []) => { const wants = { ...ask(words), not, random: () => 0.5 }; return reason(deal(places, noon, wants)!, { ...wants, city: 'New York', has: new Set(places.map((p) => p.kind)) }); };
	const cat = at('cat', 'cafe', ['cat']), fire = at('fire', 'cafe', ['fire']), pool = at('pool', 'bar', ['pool']), plain = at('plain', 'cafe');
	assert.equal(say([cat, plain], 'a cat'), 'People have mentioned a cat.');
	assert.equal(say([cat, plain], 'a cat', ['cat']), 'You have seen the places with a cat open right now.');
	assert.match(say([cat, fire, plain], 'a cat and a fireplace'), /^We found nowhere open right now with .*a cat.* together\. People have mentioned a (?:cat|fireplace)\.$/);
	assert.equal(say([cat, plain], 'a cat and a fireplace'), 'We found nowhere with a fireplace open right now. People have mentioned a cat.');
	assert.equal(say([pool, plain], 'a pool table'), 'Before 5 pm we only know of bars with a pool table. Ask for a bar if that is fine.');
	assert.equal(say([pool, plain], 'a bar with a pool table'), 'A bar. People have mentioned a pool table.');
	assert.equal(say([plain], 'a pool table'), 'We found nowhere with a pool table open right now.');
});
