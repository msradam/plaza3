import { PostgrestClient } from '@aws-amplifygen3/postgrest-js';
import { CITY } from './city.ts';
import type { Moods } from './mood.ts';
import type { Moment } from './moments.ts';

/** `chess` is a table outdoors. It has no hours, so it is on the map and never dealt. */
export type Kind = 'book' | 'cafe' | 'library' | 'game' | 'bar' | 'museum' | 'gallery' | 'music' | 'chess';
export type Place = { id: string; name: string; kind: Kind; at: [number, number]; site?: string; /** Whether a museum or gallery charges, when the map says. */ fee?: 'yes' | 'no'; /** Things people have mentioned there, most mentioned first. The names are in things.ts. */ has?: string[]; /** Seats outside and wifi, when the map lists them. */ out?: 1; wifi?: 1; /** What it is, when the map is more exact than its kind: "Tiki bar". */ sort?: string; food?: string[]; /** Up the stairs, or down them. */ floor?: 1 | -1; /** Whether a wheelchair can get in, when the map says. */ chair?: 'yes' | 'limited' | 'no'; hours?: string; /** When it says that it closes on public holidays: 1 for all of them, or which ones, as "Dec 25" or "Nov Th". */ off?: 1 | string[]; /** When somebody last checked the hours, or only when the map entry last changed: "2023-03". */ checked?: string; edited?: string; street?: string; area?: string };
/** A neighborhood's name and about where it is, its borough in New York, and what else people call it, such as SoMa. A landmark such as Times Square has the neighborhood around it as well. */
export type Area = [name: string, lng: number, lat: number, borough?: string, also?: string[], hood?: string];
export type Part = 'morning' | 'afternoon' | 'evening' | 'late';
export type Story = { id: string; place_id: string; moment: Moment; body: string; quote: string; joins: string | null; example: boolean; created_at: string; started: string | null; day: number | null; part: Part | null };
/** Nobody should wait on a server that has stopped answering. */
const soon = () => AbortSignal.timeout(8000);

/** For everybody who is not signed in. The full client asks who you are before each query, and nothing can stop that question if it hangs. */
export const open = () => new PostgrestClient(new URL('rest', import.meta.env.AMPLIFY_BACKEND_URL).href, { headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY } });

/** A file of ours, which gets longer: a thin line is slow, but not broken. */
export const file = <T>(path: string): Promise<T> => fetch(path, { signal: AbortSignal.timeout(30_000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
/** What a promise brings, or null when it takes longer than this. */
export const within = <T>(ms: number, it: Promise<T>): Promise<T | null> => Promise.race([it, new Promise<null>((r) => setTimeout(r, ms, null))]);
type City = { areas: Area[]; marks: Area[]; places: Map<string, Place> };
const coming: Record<string, Promise<City> | undefined> = {};
/** Asked for again while it is still coming, the same download answers both. */
export const loadPlaces = (city = CITY.slug): Promise<City> => (coming[city] ??= file<{ areas: Area[]; marks: Area[]; places: Place[] }>(`/places/${city}.json`)
	.then(({ areas, marks, places }) => ({ areas, marks, places: new Map(places.map((p) => [p.id, p])) }), () => { throw new Error('The places did not load.'); })
	.finally(() => (coming[city] = undefined)));
let moods: Promise<Moods | null> | undefined;
/** Which moods each place suits. Without them every place still works, in no special order. */
export const loadMoods = (): Promise<Moods | null> => (moods ??= file<Moods>(`/places/${CITY.slug}-moods.json`).catch(() => (moods = undefined, null)));
/** Said when the database does not answer. Places come from a file, so they still work. */
export const NO_NOTES = 'Notes are temporarily unavailable.';
export const NO_MOODS = 'The moods did not load.';
export const STORY = 'id,place_id,moment,body,quote,joins,example,created_at,started,day,part';
export async function loadStories(signal = soon()): Promise<Story[]> {
	const { data, error } = await open().from('stories')
		.select(STORY)
		.eq('status', 'approved').order('created_at', { ascending: false }).limit(500).abortSignal(signal);
	if (error) throw new Error(NO_NOTES);
	return data as Story[];
}
/** One approved story by its id, for a link to one older than the newest 500. */
export async function loadStory(id: string, signal = soon()): Promise<Story[]> {
	if (!/^[0-9a-f-]{36}$/.test(id)) return [];
	const { data } = await open().from('stories').select(STORY).eq('status', 'approved').eq('id', id).abortSignal(signal);
	return (data ?? []) as Story[];
}
export type Ask = { id: string; reason: string; note: string | null } & ({ story_id: string } | { place_id: string });
/** Said when nobody can tell whether it arrived. The id stays the same, so pressing again is safe. */
export const UNSURE = 'We could not confirm that was sent. Please press again. It will not be saved twice.';
/** Sends a story, or a request about one, to be read by a person. The same id can be sent again and is saved once. */
export async function leave(kind: 'story' | 'request', entry: Omit<Story, 'example' | 'created_at'> | Ask): Promise<void> {
	const r = await fetch('/leave', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, ...entry }), signal: soon() }).catch(() => null);
	const said = await r?.json().catch(() => null);
	// A page from somebody else's network can answer 200 too.
	if (r?.ok && said?.saved) return;
	throw new Error(said?.error ?? UNSURE);
}
