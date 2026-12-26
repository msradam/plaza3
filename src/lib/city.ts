import cities from './cities.json' with { type: 'json' };

type City = { slug: string; name: string; zone: string; frame: [[number, number], [number, number]] };
/** The city on offer. Another one is another entry in cities.json, written by scripts/places.py. */
export const CITY = cities[0] as unknown as City;
