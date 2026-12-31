import cities from './cities.json' with { type: 'json' };

export type City = { slug: string; name: string; zone: string; frame: [[number, number], [number, number]]; places: number; /** The day our copy of the map was fetched, as the map's answer dates itself: "2026-12-26". */ asof: string };
/** Written by scripts/places.py. The first one is at `/`, and the others at `/la` and so on. */
export const CITIES = cities as unknown as City[];
export const rootOf = (c: City): string => (c === CITIES[0] ? '/' : `/${c.slug}`);

/** The city this page is about, and the address its links start with. */
export let CITY = CITIES[0], ROOT = '/';
/**
 * Sets the city for everything that follows. In the browser it is set once, since another city is a fresh page.
 * The server makes many pages, so it is set at the start of each piece of work that uses it, with no `await` in between.
 */
export function visit(slug: string | undefined): City {
	CITY = CITIES.find((c) => c.slug === slug) ?? CITIES[0];
	ROOT = rootOf(CITY);
	return CITY;
}
/** The city for the end of an address. Boston's list is of two cities, and an address is in one of them. */
export const town = (): string => CITY.name.replace(' and Cambridge', ' area');
/** The city around a point, with some room at the edges. Worked out in the page. */
export const cityAt = ([x, y]: [number, number]): City | undefined =>
	CITIES.find(({ frame: [[a, b], [c, d]] }) => x > a - 0.2 && x < c + 0.2 && y > b - 0.2 && y < d + 0.2);
