// Deals a card again from what "How this was picked" says, with the files in static/places alone:
//   node scripts/redeal.ts nyc 1x9k2f3 2027-01-11T19:07Z "NoHo"
// The city as in its address, the seed, the minute as the card writes it, and the start: a neighborhood, or nothing for the whole city. A fifth word is how many times it was rolled on, and a sixth is the time limit in minutes when the card names one:
//   node scripts/redeal.ts nyc 1x9k2f3 2027-01-11T19:07Z "NoHo" 0 30
// A seventh word, "ahead", is for a card that says it was dealt ahead of time. Words before it that the card does not name are left empty:
//   node scripts/redeal.ts nyc 1x9k2f3 2027-01-16T19:00Z "" 0 "" ahead
// An eighth and a ninth are for a card that was rolled for two: the second person's neighborhood and minutes, as the card says after "Also from".
//   node scripts/redeal.ts nyc 1x9k2f3 2027-01-11T19:07Z "NoHo" 0 60 "" "Chelsea" 60
import { readFileSync } from 'node:fs';
import { visit } from '../src/lib/city.ts';
import type { Place } from '../src/lib/data.ts';
import { hood, how, redeal, timed, upTo } from '../src/lib/how.ts';
import { trying } from '../src/lib/tries.ts';
import { about, SPARES } from '../src/lib/ui.ts';

const [slug, code = '', at = '', from = '', more = '0', limit = '', mode = '', other = '', theirs = ''] = process.argv.slice(2);
const city = visit(slug), seed = parseInt(code, 36), minute = Date.parse(at) / 60_000, start = /^(all)?$/i.test(from) ? '' : from, rolls = Number(more), spare = Number(limit) || undefined, ahead = mode === 'ahead';
const stop = (why: string) => { console.error(`${why}\nnode scripts/redeal.ts nyc 1x9k2f3 2027-01-11T19:07Z "NoHo"`); process.exit(1); };
if (city.slug !== slug) stop(`No city is called "${slug ?? ''}".`);
if (!/^[0-9a-z]{1,7}$/.test(code) || seed >= 2 ** 32) stop('The seed is the short code on the card, such as 1x9k2f3.');
if (!Number.isInteger(minute)) stop('The minute is as the card writes it, such as 2027-01-11T19:07Z.');
if (!Number.isInteger(rolls) || rolls < 0) stop('The rolls are a whole number.');
if (limit && !SPARES.includes(spare!)) stop(`The time limit is ${SPARES.join(', ').replace(/, (\d+)$/, ' or $1')} minutes.`);
if (mode && !ahead) stop('The seventh word is "ahead", or nothing.');
const { places } = JSON.parse(readFileSync(new URL(`../static/places/${slug}.json`, import.meta.url), 'utf8')) as { places: Place[] };
if (start && !places.some((p) => p.area === start)) stop(`No place in ${city.name} is in a neighborhood called "${start}".`);

if (other && !(start && spare && SPARES.includes(Number(theirs)) && places.some((p) => p.area === other))) stop('A card for two has both neighborhoods and both time limits.');
const both = other ? { start: other, spare: Number(theirs) } : undefined, [second] = both ? hood(places, other) : [];
const found = redeal(places, { seed, minute, start, rolls, spare, ahead, both });
console.log(`${places.length.toLocaleString('en-US')} places in the file, with map changes up to ${upTo(places)}.`);
if (!found) console.log(both ? 'No place fit both at that minute.' : spare ? `No place fit ${spare} minutes at that minute.` : ahead ? 'No place was listed as open long enough at that minute.' : 'No place was open long enough at that minute.');
else console.log(`${found.place.name} (${found.place.id}), ${about(found.place)}\n${trying(found.name, found.place)} (${found.name})${found.time ? `\n${timed(found.time)}` : ''}\n${how(found, city.name, { areas: hood(places, start), both: second && { name: second[0], at: [second[1], second[2]], spare: both!.spare } })}`);
