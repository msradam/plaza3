/** Reads every distinct set of hours in the seven cities next to the `opening_hours` package, through one ordinary week. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import Reference from 'opening_hours';
import { CITIES, visit } from '../src/lib/city.ts';
import type { Place } from '../src/lib/data.ts';
import { openNow, parseWeek } from '../src/lib/opening.ts';

test('hours we can read agree with a second reader', () => {
	visit('nyc');
	const all = new Set(CITIES.flatMap((c) => (JSON.parse(readFileSync(`static/places/${c.slug}.json`, 'utf8')).places as Place[]).flatMap((p) => (p.hours && parseWeek(p.hours) ? [p.hours] : []))));
	const wrong: string[] = [], late = new Set<string>(), careful = new Set<string>();
	const PLACE = { lat: 40.7, lon: -74, address: { country_code: 'us', state: 'New York' } } as never, adding = new Map<string, Reference>();
	const added = (hours: string) => adding.get(hours) ?? (adding.set(hours, new Reference(hours.replace(/(?:^|[;,])\s*(?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)[\s,-]*)+(?:off|closed)\b/g, '').replace(/^[;,\s]+|[;,\s]+$/g, '').replaceAll(';', ','), PLACE)), adding.get(hours));
	for (const hours of all) {
		// The package reads the parts of a date as they are written, so it is given the city's own clock face.
		const other = new Reference(hours, PLACE);
		for (let half = 0; half < 7 * 48; half++) {
			const day = 4 + Math.floor(half / 48), hour = Math.floor((half % 48) / 2), minute = (half % 2) * 30;
			const ours = openNow(hours, new Date(Date.UTC(2027, 0, day, hour + 5, minute))), at = new Date(2027, 0, day, hour, minute);
			if (ours === other.getState(at)) continue;
			// "Fr 11:00-02:00; Sa 11:00-24:00" runs into Saturday. We let Friday night end at two, and the package starts Saturday afresh at midnight.
			// Written as rules that add up, which is what a comma means, and without the closed days, the package has to agree with us.
			if (hour < 5 && ours && added(hours)?.getState(at)) late.add(hours);
			// A day named twice, with later hours the second time: the package keeps the first night, and we send nobody there.
			else if (hour < 5 && !ours) careful.add(hours);
			else wrong.push(`${hours} on January ${day} at ${hour}:${String(minute).padStart(2, '0')}: we say ${ours}`);
		}
	}
	console.log(`${all.size} sets of hours compared, ${late.size} differ just after midnight and agree when the rules add up, ${careful.size} we call closed`);
	assert.ok(all.size > 1000);
	assert.deepEqual(wrong, []);
	assert.ok(careful.size <= 1, [...careful].join('\n'));
});
