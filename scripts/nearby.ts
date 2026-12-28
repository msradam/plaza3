// Gives each place the best sight with a name about three minutes away on foot, from the files in static/places alone. Run it after scripts/places.py: node scripts/nearby.ts
import { readFileSync, writeFileSync } from 'node:fs';
import type { Place, Sight } from '../src/lib/data.ts';
import { best } from '../src/lib/near.ts';

/** Kinds that a playful line suits. Views want daylight and book boxes are everywhere, so those stay in the smaller line. */
const FUN = new Set(['mural', 'mosaic', 'statue', 'bust', 'sculpture', 'installation', 'artwork', 'fountain', 'clock']);
/** Tributes, protest and faith, and names that would read badly on a playful card. They keep the smaller line too. */
const SERIOUS = /jennifer aniston|garth brooks|meg saligman|saytheirname|black lives|yusuf hawkins|tribute|stop guns|illegal|vietnam|emancipation|prayer|\bpax\b|covenant|lenin|indian|dillinger|death|shotgun|ordonez|religion|pope|monsignor|archbishop|pilgrim|oppression|climate|ohlone|issei|mother teresa|goddess problems|have a dream|wounded|equality|human|fat boy|healer|torso|jerusalem|reclining|magdalene|totem|confucius|shinran|garment|albizu|zapata|black panther|graffiti|holy|democracy/i;
/** The letters that shared pictures can draw. */
const letters = JSON.parse(readFileSync('src/lib/server/letters.json', 'utf8')).sizes[76];
const suits = ([what, name]: Sight) => FUN.has(what) && name.length > 0 && name.length <= 28 && !SERIOUS.test(name) && [...name].every((c) => c in letters);

for (const slug of ['nyc', 'la', 'chicago', 'sf', 'seattle', 'boston', 'philly']) {
	const read = (f: string) => JSON.parse(readFileSync(`static/places/${f}.json`, 'utf8'));
	const city = read(slug) as { places: Place[] }, sights = (read(`${slug}-near`) as Sight[]).filter(suits);
	let n = 0;
	for (const p of city.places) {
		delete p.by;
		const found = p.kind === 'chess' ? undefined : best(p, sights.filter((s) => Math.abs(s[3] - p.at[1]) < 0.003));
		if (found) { p.by = found.s; n++; }
	}
	writeFileSync(`static/places/${slug}.json`, JSON.stringify(city));
	console.log(`${slug}: ${n} of ${city.places.length} places are near a sight with a name`);
}
