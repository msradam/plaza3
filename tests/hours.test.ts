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
	const wrong: string[] = [], late = new Set<string>();
	for (const hours of all) {
		// The package reads the parts of a date as they are written, so it is given the city's own clock face.
		const other = new Reference(hours, { lat: 40.7, lon: -74, address: { country_code: 'us', state: 'New York' } } as never);
		for (let half = 0; half < 7 * 48; half++) {
			const day = 4 + Math.floor(half / 48), hour = Math.floor((half % 48) / 2), minute = (half % 2) * 30;
			const ours = openNow(hours, new Date(Date.UTC(2027, 0, day, hour + 5, minute)));
			if (ours === other.getState(new Date(2027, 0, day, hour, minute))) continue;
			// "Fr 11:00-02:00; Sa 11:00-24:00" runs into Saturday. We let Friday night end at two, and the package starts Saturday afresh at midnight.
			if (hour < 4 && ours) late.add(hours);
			else wrong.push(`${hours} on January ${day} at ${hour}:${String(minute).padStart(2, '0')}: we say ${ours}`);
		}
	}
	console.log(`${all.size} sets of hours compared, ${late.size} differ just after midnight`);
	assert.ok(all.size > 1000);
	assert.deepEqual(wrong, []);
	assert.ok(late.size <= 19, [...late].join('\n'));
});
