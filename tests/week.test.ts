/**
 * A simulated week in all seven cities: every neighborhood, and a set of plain requests, at four times on each day.
 * Counts what must never happen and prints how close and how long the picks were. CITY=sf does one city, so that seven can run at once.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ask } from '../src/lib/ask.ts';
import { CITIES, visit } from '../src/lib/city.ts';
import type { Area, Kind, Place } from '../src/lib/data.ts';
import { suited, only, type Moods } from '../src/lib/mood.ts';
import { cityTime, openFor } from '../src/lib/opening.ts';
import { holds } from '../src/lib/things.ts';
import { trying } from '../src/lib/tries.ts';
import { deal, miles, reason } from '../src/lib/ui.ts';

const ASKED = ['', 'coffee', 'a library', 'chess', 'not a cafe', 'I dont want a cafe', 'books, no coffee', 'anywhere but a library', 'a bar', 'a museum', 'records', 'sober', 'a fireplace', 'a bar with a pool table', 'no cats', 'coffee outside', 'a wheelchair accessible library', 'no cafes, bars or museums', 'a pool table', 'a cat and a fireplace', 'an art gallery'];
const KIND: Record<Kind, RegExp> = { book: /bookstore/, cafe: /cafe(?<!game cafe)/, library: /librar/, game: /game cafe/, bar: /\bbars?\b/, museum: /museum/, gallery: /galler/, music: /record store/, chess: /chess/ };
let seed = 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const read = (f: string) => JSON.parse(readFileSync(`static/places/${f}.json`, 'utf8'));
const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];

test('a simulated week in seven cities', () => {
	const count = { deals: 0, 'refused kinds dealt': 0, 'refused things dealt': 0, 'things named that nobody mentioned': 0, 'things said to be nowhere that were near': 0, 'suggestions that do not suit the place': 0, 'too far when one was near': 0, 'closing soon when another stayed open': 0, 'too short to go': 0, 'bars before five that nobody asked for': 0, 'chess tables, which have no hours': 0, 'reasons naming something unused': 0 };
	for (const { slug, name: city } of CITIES.filter((c) => !process.env.CITY || c.slug === process.env.CITY)) {
		visit(slug);
		const { areas, places } = read(slug) as { areas: Area[]; places: Place[] }, moods = read(`${slug}-moods`) as Moods;
		const order = suited(places.map((p) => p.id), only('playful_mood'), moods), better = new Set(order.slice(0, Math.ceil(order.length / 2))), has = new Set(places.map((p) => p.kind));
		const far: number[] = [], stay: number[] = [];
		// A plain week with no holiday in it, from Monday, on the hour in this city.
		for (let hour = 0; hour < 7 * 24; hour++) {
			const now = new Date(Date.UTC(2027, 0, 4, 12) + hour * 3_600_000), { minute } = cityTime(now);
			if (![600, 840, 1080, 1260].includes(minute)) continue;
			const open = places.flatMap((p) => { const left = openFor(p.hours, now) ?? 0; return left >= 45 && !/\b(market|juice|deli)\b/i.test(p.name) ? [{ p, left }] : []; });
			for (const [i, area] of [undefined, ...areas].entries()) for (const text of i ? [ASKED[(i + hour) % ASKED.length]] : ASKED) {
				const wants = ask(area ? `${text} in ${area[0]}` : text, areas), day = minute < 1020 && !wants.kinds.includes('bar'), mood = i % 2 ? ('playful_mood' as const) : null;
				if (area) assert.deepEqual(wants.areas, [area]);
				const got = deal(open.map((x) => x.p), now, { ...wants, mood, order: mood ? order : undefined, random });
				if (!got) continue;
				count.deals++;
				const { place } = got, left = openFor(place.hours, now)!, away = area ? miles([area[1], area[2]], place.at) : 0;
				const could = open.filter((x) => !(day && x.p.kind === 'bar') && !wants.refused.includes(x.p.kind) && !wants.without.some((k) => holds(x.p, k)) && (!area || miles([area[1], area[2]], x.p.at) <= 1)), same = could.filter((x) => (!got.kind || wants.kinds.includes(x.p.kind)) && got.things.every((k) => holds(x.p, k) && (k !== 'games' || ['cafe', 'bar', 'library'].includes(x.p.kind)))); // a bookstore sells games
				if (wants.refused.includes(place.kind)) count['refused kinds dealt']++;
				if (wants.without.some((k) => holds(place, k))) count['refused things dealt']++;
				if (got.things.some((k) => !holds(place, k)) || got.lacking.some((k) => holds(place, k))) count['things named that nobody mentioned']++;
				if (got.lacking.length && could.some((x) => (!wants.kinds.length || wants.kinds.includes(x.p.kind)) && wants.things.every((k) => holds(x.p, k))) || got.nowhere.some((k) => could.some((x) => (!wants.kinds.length || wants.kinds.includes(x.p.kind)) && holds(x.p, k)))) count['things said to be nowhere that were near']++;
				if (!trying(got.name, place)) count['suggestions that do not suit the place']++;
				if (day && place.kind === 'bar') count['bars before five that nobody asked for']++;
				if (place.kind === 'chess') count['chess tables, which have no hours']++;
				if (left < 45) count['too short to go']++;
				// Somebody who needs a way in is better off going further than to a place known to have none.
				if (away > 1 && same.some((x) => !wants.things.includes('chair') || x.p.chair !== 'no')) count['too far when one was near']++;
				if (left < 90 && same.some((x) => x.left >= 90)) count['closing soon when another stayed open']++;
				// What the words claim, checked against the place and not against what the dealer said about itself.
				const says = reason(got, { ...wants, mood, city, has }), [claim] = says.replace(/^Before 5 pm .*? is fine\. ?/, '').replace(/^(?:We have no|We found no|You have seen the) .*?\. (?=Here is)/, '').split('. ');
				const kinds = (Object.keys(KIND) as Kind[]).filter((k) => KIND[k].test(claim)), miss = /^We (?!found (?:nowhere|no [\w, ]+?) with )/.test(says);
				const wrong = (claim.startsWith('Not') ? kinds.includes(place.kind) || kinds.some((k) => !wants.refused.includes(k)) : kinds.length > 0 && kinds.join() !== place.kind)
					|| (kinds.length > 0 && !area && !wants.kinds.length && !wants.refused.length)
					|| (miss && wants.kinds.some((k) => could.some((x) => x.p.kind === k)))
					|| (says.includes('Maybe good') && !better.has(place.id)) || (/ in (?!New York|Los)/.test(claim) && place.area !== area?.[0]);
				if (wrong) count['reasons naming something unused']++;
				if (area) far.push(away);
				stay.push(left);
			}
		}
		console.log(`${slug.padEnd(8)} middle distance from a named neighborhood ${middle(far).toFixed(2)} miles, middle time left ${(middle(stay) / 60).toFixed(1)} hours, closing within 90 minutes ${((100 * stay.filter((s) => s < 90).length) / stay.length).toFixed(0)}%`);
	}
	console.log(count);
	assert.ok(count.deals > (process.env.CITY ? 1500 : 20_000));
	for (const [what, n] of Object.entries(count)) if (what !== 'deals') assert.equal(n, 0, what);
});

test('first cards in a week: where the thing to try comes from', () => {
	const share: Record<string, number[]> = { place: [], sight: [], kind: [], any: [] }, talk: Record<string, number[]> = { communication_activity: [], relationship_initiation: [] };
	for (const { slug } of CITIES.filter((c) => !process.env.CITY || c.slug === process.env.CITY)) {
		visit(slug);
		seed = 7;
		const { places } = read(slug) as { places: Place[] }, moods = read(`${slug}-moods`) as Moods, count = { place: 0, sight: 0, kind: 0, any: 0 };
		let all = 0;
		const spoken = { communication_activity: [0, 0], relationship_initiation: [0, 0] };
		const orders = Object.keys(spoken).map((m) => [m as keyof typeof spoken, suited(places.map((p) => p.id), only(m as keyof typeof spoken), moods)] as const);
		for (let day = 0; day < 7; day++) for (const hour of [10, 14, 18, 21]) {
			// The clock of this city, in a plain week that starts on Monday January 4.
			const utc = new Date(Date.UTC(2027, 0, 4 + day, hour)), now = new Date(utc.getTime() - (cityTime(utc).minute - hour * 60 - (cityTime(utc).minute > hour * 60 ? 1440 : 0)) * 60_000);
			assert.equal(cityTime(now).minute, hour * 60);
			const open = places.filter((p) => (openFor(p.hours, now) ?? 0) >= 45);
			for (let i = 0; i < 60; i++) {
				const got = deal(open, now, { random });
				if (!got) continue;
				all++;
				count[got.name.startsWith('thing-') ? 'place' : got.name.startsWith('near-') ? 'sight' : got.name.startsWith('any-') ? 'any' : 'kind']++;
			}
			for (const [mood, order] of orders) for (let i = 0; i < 20; i++) {
				const got = deal(open, now, { mood, order, random });
				if (got) { spoken[mood][0] += +/\b(?:ask|tell|say|show|offer|invite|swap|wish|whisper)\b/i.test(trying(got.name, got.place)!); spoken[mood][1]++; }
			}
		}
		for (const k of Object.keys(count) as (keyof typeof count)[]) share[k].push((100 * count[k]) / all);
		for (const [m, [n, of]] of Object.entries(spoken)) talk[m].push((100 * n) / of);
		console.log(`${slug.padEnd(8)} ${all} first cards: ${Object.entries(count).map(([k, n]) => `${k} ${((100 * n) / all).toFixed(0)}%`).join(', ')}; say something: ${Object.entries(spoken).map(([m, [n, of]]) => `${m} ${((100 * n) / of).toFixed(0)}%`).join(', ')}`);
	}
	for (const n of share.any) assert.equal(n, 0, 'the list that fits anywhere is never dealt');
	for (const n of [...talk.communication_activity, ...talk.relationship_initiation]) assert.equal(n, 100, 'something to say to somebody');
	share.place.forEach((n, i) => assert.ok(n + share.sight[i] >= 38, `${n} and ${share.sight[i]}`));
	const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
	console.log('cities weighted equally:', Object.fromEntries([...Object.entries(share), ...Object.entries(talk)].map(([k, a]) => [k, +mean(a).toFixed(1)])));
	if (!process.env.CITY) assert.ok(mean(share.place) + mean(share.sight) >= 50);
});
