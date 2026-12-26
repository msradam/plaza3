import { CITIES, type City } from '../city.ts';
import type { Place } from '../data.ts';

/** The same places the browser loads, for pages made on the server. */
const files = import.meta.glob('../../../static/places/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = new Map<string, Map<string, Place>>();
export function placesOf({ slug }: City): Map<string, Place> {
	let places = read.get(slug);
	if (!places) read.set(slug, (places = new Map((JSON.parse(files[`../../../static/places/${slug}.json`]).places as Place[]).map((p) => [p.id, p]))));
	return places;
}
/** The city a place is in. A link may name any place, whatever city it starts from. */
export const cityOf = (id: string): City | undefined => CITIES.find((c) => placesOf(c).has(id));
