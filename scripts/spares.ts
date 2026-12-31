// Counts, for each city, how many of the places a deal can pick have another one to fall back on if the door is shut:
//   node scripts/spares.ts
// It goes by the files in static/places alone and leaves the clock out: a place counts when the dealer picks it at some hour of a plain week, and a spare is any other such place within reach that is not a branch of it or behind the same door. At a given hour fewer are open, so the card may still find none.
import { readFileSync } from 'node:fs';
import { CITIES, visit } from '../src/lib/city.ts';
import type { Place } from '../src/lib/data.ts';
import { around, REACH } from '../src/lib/door.ts';
import { parseWeek } from '../src/lib/opening.ts';
import { deal } from '../src/lib/ui.ts';

/** Every hour of a week with no holiday in it, from Monday, January 4, 2027. */
const WEEK = Array.from({ length: 7 * 24 }, (_, h) => new Date(Date.UTC(2027, 0, 4, 12) + h * 3_600_000));
/** Whether the dealer itself picks this place at some hour, when it is the only one and a bar is fine. */
const dealt = (p: Place): boolean => !!p.hours && !!parseWeek(p.hours) && WEEK.some((now) => deal([p], now, { kinds: ['bar'] }));
const share = (some: number, all: number) => `${some.toLocaleString('en-US')} of ${all.toLocaleString('en-US')} places a deal can pick have a spare within ${REACH} miles (${((some / all) * 100).toFixed(1)}%).`;

let have = 0, all = 0;
for (const { slug, name } of CITIES) {
	visit(slug);
	const { places } = JSON.parse(readFileSync(new URL(`../static/places/${slug}.json`, import.meta.url), 'utf8')) as { places: Place[] };
	const can = places.filter(dealt), some = can.filter((p) => around(can, p).length).length;
	console.log(`${name}: ${share(some, can.length)}`);
	have += some; all += can.length;
}
console.log(`All seven: ${share(have, all)}`);
