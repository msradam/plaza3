/**
 * Does a mood pick beat chance? People answer that, never a model.
 * Writes 60 pairs of places to docs/blind-sheet.md and the answers to docs/blind-key.md: node scripts/blind.ts [seed]
 *
 * In each pair both places are of one kind in one city. One is among the best eight of that kind there for a mood, and the other is drawn from the rest that have moods.
 * The rule was fixed on December 28, 2026, before anybody answered: 37 or more of 60 for the mood pick beats chance (one-sided, about 0.046).
 * With fewer, the article says that we could not show it helps.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CITIES } from '../src/lib/city.ts';
import type { Kind, Place } from '../src/lib/data.ts';
import { only, suited, type Moods } from '../src/lib/mood.ts';
import { MOMENT_KEYS, MOMENTS, type Eight } from '../src/lib/moments.ts';
import { about } from '../src/lib/ui.ts';

export type Pair = { city: string; mood: Eight; a: Place; b: Place; pick: 'A' | 'B' };
export function pairs(seed = 1): Pair[] {
	let s = seed * 7919;
	const random = () => (s = (s * 48271) % 2147483647) / 2147483647, one = <T>(some: T[]) => some[Math.floor(random() * some.length)];
	const read = (f: string) => JSON.parse(readFileSync(`static/places/${f}.json`, 'utf8')), used = new Set<string>(), all: Pair[] = [];
	const cities = CITIES.map(({ slug, name }) => ({ name, places: (read(slug) as { places: Place[] }).places, moods: read(`${slug}-moods`) as Moods }));
	for (let i = 0; all.length < 60 && i < 1000; i++) {
		const mood = MOMENT_KEYS[all.length % 8], { name: city, places, moods } = one(cities), kind = one<Kind>(['cafe', 'book', 'library', 'game']);
		const known = new Map(places.filter((p) => p.kind === kind && moods.places[p.id]).map((p) => [p.id, p])), order = suited([...known.keys()], only(mood), moods).map((id) => known.get(id)!);
		if (order.length < 24) continue;
		const best = one(order.slice(0, 8)), other = one(order.slice(8));
		if (used.has(best.name) || used.has(other.name) || best.name === other.name) continue;
		used.add(best.name).add(other.name);
		const pick = random() < 0.5 ? 'A' : 'B';
		all.push({ city, mood, pick, a: pick === 'A' ? best : other, b: pick === 'A' ? other : best });
	}
	return all;
}
const line = (p: Place) => `${p.name} (${[about(p), p.street].filter(Boolean).join(', ')})`;
export const sheet = (all: Pair[]) => `# Which would you rather go to?\n\nThere are 60 pairs of places. For each one, read what the visit is for and circle A or B. Go by what you know, or look both places up. If you cannot decide, circle one anyway.\n\n${all.map(({ city, mood, a, b }, i) => `**${i + 1}. ${city}, ${MOMENTS[mood].good}.** Which would you rather go to for this?\n\n- A: ${line(a)}\n- B: ${line(b)}\n`).join('\n')}`;
export const key = (all: Pair[]) => `# Key\n\nDo not show this to anybody who has yet to answer. The mood pick is the letter after each number.\n\n${all.map(({ pick }, i) => `${i + 1}. ${pick}`).join('\n')}\n\nThe rule, fixed before anybody answered: 37 or more of 60 for the mood pick beats chance (one-sided, about 0.046). With fewer, the article says that we could not show it helps.\n`;

if (import.meta.main) {
	const all = pairs(Number(process.argv[2]) || 1);
	writeFileSync('docs/blind-sheet.md', sheet(all));
	writeFileSync('docs/blind-key.md', key(all));
	console.log(`${all.length} pairs in docs/blind-sheet.md, and the key in docs/blind-key.md`);
}
