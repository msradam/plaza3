// Reads a file of wishes, one on a line, the way the mood box reads them, and prints what it made of each:
//   node scripts/read-wishes.ts my-wishes.txt
// A second word is the city as in its address, whose neighborhoods and sights are set aside as places. Without it, New York:
//   node scripts/read-wishes.ts my-wishes.txt la
// For each wish it prints the mood the page would show once somebody stops typing in a fresh box, how far the words lean to it, the mood that came second and whether the page would offer it, and the words and pairs that counted toward the mood, strongest first. The numbers are leans, in the usual spread of a mood. They are weights and no chance of anything.
// It calls what the page calls: `lean` in src/lib/read.ts, `settle` and `second` in src/lib/mood.ts, and `why` in src/lib/why.ts, with the same two lists. Empty lines and lines that start with # are skipped. Nothing is written anywhere, and nothing is sent.
import { readFileSync } from 'node:fs';
import raw from '../src/lib/words.json' with { type: 'json' };
import near from '../src/lib/neighbors.json' with { type: 'json' };
import { visit } from '../src/lib/city.ts';
import type { Area } from '../src/lib/data.ts';
import { grave } from '../src/lib/grave.ts';
import { MOMENTS, type Eight } from '../src/lib/moments.ts';
import { CALM, second, settle, type Words } from '../src/lib/mood.ts';
import { lean } from '../src/lib/read.ts';
import { why } from '../src/lib/why.ts';

const [file, slug = 'nyc'] = process.argv.slice(2);
const stop = (said: string) => { console.error(`${said}\nnode scripts/read-wishes.ts my-wishes.txt`); process.exit(1); };
if (!file) stop('Name a file of wishes, one on a line.');
if (visit(slug).slug !== slug) stop(`No city is called "${slug}".`);
const list: Words = { ...(raw as unknown as Words), near: near.near };
const { areas, marks } = JSON.parse(readFileSync(new URL(`../static/places/${slug}.json`, import.meta.url), 'utf8')) as { areas: Area[]; marks: Area[] };
const known = [...areas, ...marks], name = (m: Eight) => `${MOMENTS[m].wants} (${m})`;

for (const wish of readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
	console.log(`\n${wish}`);
	// The page reads no mood here. It gives the 988 number.
	if (grave(wish)) { console.log('  mood: none. The page shows the 988 line and reads nothing.'); continue; }
	const now = lean(wish, list, known), mood = settle(settle(CALM, now), now).mood;
	if (!now) { console.log('  mood: none. No word here says a mood to the word model.'); continue; }
	const order = (Object.entries(now) as [Eight, number][]).sort((a, b) => b[1] - a[1]);
	if (!mood) { console.log(`  mood: none. The strongest is ${name(order[0][0])} at ${order[0][1].toFixed(2)}, too weak to show.`); continue; }
	const [next, much] = order.find(([m]) => m !== mood)!, { counted, notes } = why(wish, list, known, mood), i = list.keys.indexOf(mood);
	console.log(`  mood: ${name(mood)}, ${now[mood].toFixed(2)}`);
	console.log(`  second: ${name(next)}, ${much.toFixed(2)}, ${second(now, mood) ? 'close, so the page offers it' : 'not close, so the page does not offer it'}`);
	console.log(`  counted: ${counted.map((p) => `${p.no ? 'no ' : ''}${p.word}${p.as ? ` (read as ${p.as})` : ''} ${p.adds[i].toFixed(2)}`).join(', ')}`);
	for (const note of notes) console.log(`  ${note}`);
}
