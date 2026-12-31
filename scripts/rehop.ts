// Deals a hop again from what "How this was picked" says under it, with the files in static/places alone:
//   node scripts/rehop.ts nyc 1x9k2f3 2027-01-11T19:07Z "NoHo"
// The city as in its address, the seed, the minute as the hop writes it, and the start: a neighborhood, or nothing for the whole city.
import { readFileSync } from 'node:fs';
import { visit } from '../src/lib/city.ts';
import type { Place } from '../src/lib/data.ts';
import { upTo } from '../src/lib/how.ts';
import { hop } from '../src/lib/hop.ts';
import { cityTime, clock } from '../src/lib/opening.ts';
import { trying } from '../src/lib/tries.ts';
import { about } from '../src/lib/ui.ts';

const [slug, code = '', at = '', from = ''] = process.argv.slice(2);
const city = visit(slug), seed = parseInt(code, 36), minute = Date.parse(at) / 60_000, start = /^(all)?$/i.test(from) ? '' : from;
const stop = (why: string) => { console.error(`${why}\nnode scripts/rehop.ts nyc 1x9k2f3 2027-01-11T19:07Z "NoHo"`); process.exit(1); };
if (city.slug !== slug) stop(`No city is called "${slug ?? ''}".`);
if (!/^[0-9a-z]{1,7}$/.test(code) || seed >= 2 ** 32) stop('The seed is the short code under the hop, such as 1x9k2f3.');
if (!Number.isInteger(minute)) stop('The minute is as the hop writes it, such as 2027-01-11T19:07Z.');
const { places } = JSON.parse(readFileSync(new URL(`../static/places/${slug}.json`, import.meta.url), 'utf8')) as { places: Place[] };
if (start && !places.some((p) => p.area === start)) stop(`No place in ${city.name} is in a neighborhood called "${start}".`);

const stops = hop(places, { seed, minute, start });
console.log(`${places.length.toLocaleString('en-US')} places in the file, with map changes up to ${upTo(places)}.`);
if (!stops.length) console.log('No place was open long enough at that minute.');
for (const [i, { found, minute, says }] of stops.entries()) console.log(`\nStop ${i + 1}, around ${clock(cityTime(new Date(minute * 60_000)).minute)}: ${found.place.name} (${found.place.id}), ${about(found.place)}\n${trying(found.name, found.place)} (${found.name})\n${says}`);
