import { CITY } from './city.ts';
import type { Place } from './data.ts';
import { miles } from './ui.ts';

/** What it is, its name if it has one, and where. From OpenStreetMap, by scripts/places.py. */
export type Sight = [what: string, name: string, lng: number, lat: number];
const DO: Record<string, string> = {
	mural: 'find the mural', sculpture: 'walk around the sculpture', statue: 'say hello to the statue', mosaic: 'count the colors in the mosaic', installation: 'puzzle over the art installation', relief: 'look for the carving', bust: 'nod to the bust', artwork: 'find the artwork',
	viewpoint: 'look out from the viewpoint', fountain: 'look for the fountain', clock: 'look for the clock', books: 'peek inside the little free library'
};
/** About a three-minute walk, measured in a straight line. */
const FAR = 0.155;
/** The best thing to look for near a place. One with a name is worth a little more walking than one without, and there are book boxes everywhere. */
export function closest(p: Pick<Place, 'name' | 'at'>, sights: Sight[]): { says: string; href: string } | null {
	const [best] = sights.map((s) => ({ s, far: miles(p.at, [s[2], s[3]]) })).filter(({ s, far }) => far <= FAR && DO[s[0]] && s[1] !== p.name)
		.map((x) => ({ ...x, cost: x.far + (x.s[1] ? 0 : 0.06) + (x.s[0] === 'books' ? 0.04 : 0) })).sort((a, b) => a.cost - b.cost);
	if (!best) return null;
	const { s: [what, name, lng, lat], far } = best, feet = Math.round((far * 5280) / 50) * 50;
	return { says: `On the way, ${DO[what]}${name ? ` “${name}”` : ''}, ${feet < 100 ? 'right next door' : `about ${feet} feet away`}.`, href: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` };
}
let sights: Promise<Sight[]> | undefined;
export const nearby = async (p: Place) => closest(p, await (sights ??= fetch(`/places/${CITY.slug}-near.json`, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : [])).catch(() => (sights = undefined, []))));
