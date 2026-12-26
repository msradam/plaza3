import raw from '../../../static/places/nyc.json?raw';
import type { Place } from '../data.ts';

/** The same places the browser loads, for pages made on the server. */
let places: Map<string, Place> | undefined;
export const allPlaces = (): Map<string, Place> => (places ??= new Map((JSON.parse(raw).places as Place[]).map((p) => [p.id, p])));
