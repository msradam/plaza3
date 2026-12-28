import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Place } from './data.ts';
import { closest, night, type Sight } from './near.ts';

const here: Pick<Place, 'name' | 'at'> = { name: 'Moa Coffee', at: [-73.92, 40.745] };
/** So many feet north of here. */
const north = (what: string, name: string, feet: number): Sight => [what, name, -73.92, 40.745 + feet / 364_000];
test('it points at the best thing a short walk away', () => {
	const says = (...s: Sight[]) => closest(here, s)?.says ?? '';
	assert.equal(says(north('mural', 'Greetings', 210)), 'Before or after, find the mural “Greetings”, about 200 feet away.');
	assert.equal(says(north('statue', '', 20)), 'Before or after, say hello to the statue, right next door.');
	assert.match(says(north('fountain', '', 300), north('mural', 'Greetings', 500)), /Greetings/, 'a name is worth a little more walking');
	assert.match(says(north('fountain', '', 100), north('mural', 'Greetings', 700)), /fountain/);
	assert.equal(says(north('mural', 'Greetings', 1200)), '', 'too far');
	assert.equal(says(north('sculpture', 'Moa Coffee', 100)), '', 'not the place itself');
	assert.equal(says(north('submarine', 'U', 100)), '', 'nothing we have no words for');
	assert.equal(closest(here, [north('viewpoint', 'Hill', 100)], true), null, 'no view in the dark');
	assert.equal(closest({ ...here, has: ['mural'] }, [north('mural', 'Greetings', 100)]), null, 'one mural is enough');
	for (const [when, at, is] of [['2026-12-28T15:50:00-05:00', [-71.06, 42.36], false], ['2026-12-28T16:55:00-05:00', [-71.06, 42.36], true], ['2026-12-28T06:20:00-05:00', [-71.06, 42.36], true], ['2026-12-28T07:30:00-05:00', [-71.06, 42.36], false], ['2026-09-10T17:30:00-04:00', [-73.92, 40.745], false], ['2027-07-20T20:15:00-04:00', [-73.92, 40.745], false], ['2027-07-20T21:15:00-04:00', [-73.92, 40.745], true], ['2027-06-21T21:00:00-07:00', [-122.33, 47.61], false], ['2027-01-20T17:00:00-08:00', [-118.24, 34.05], false]] as [string, [number, number], boolean][]) assert.equal(night(new Date(when), at), is, when);
	assert.match(closest(here, [north('mural', '', 0)])!.href, /query=40\.745,-73\.92$/);
});
test('every city has sights that can be named, and most places are near one', () => {
	let some = 0, all = 0, bare = 0, helped = 0;
	for (const slug of ['nyc', 'la', 'chicago', 'sf', 'seattle', 'boston', 'philly']) {
		const read = (f: string) => JSON.parse(readFileSync(`static/places/${f}.json`, 'utf8'));
		const sights = read(`${slug}-near`) as Sight[], places = read(slug).places as Place[];
		assert.ok(sights.length > 300, slug);
		for (const [what, name] of sights) { assert.ok(closest(here, [[what, name, ...here.at]]), what); assert.doesNotMatch(name, /["“”<>]|memorial|holocaust/i); }
		let n = 0;
		for (const p of places) { const s = closest(p, sights.filter((x) => Math.abs(x[3] - p.at[1]) < 0.003)); n += +!!s; const none = !p.has && !p.out && !p.wifi; bare += +none; helped += +(none && !!s); if (process.env.SHOW && s && Math.random() < 0.006) console.log(`${slug} | ${p.name} | ${s.says}`); }
		console.log(`${slug}: ${n} of ${places.length} places have something near`);
		some += n; all += places.length;
	}
	console.log(`${some} of ${all}; ${helped} of the ${bare} we knew nothing else about`);
	assert.ok(some / all > 0.5);
});
