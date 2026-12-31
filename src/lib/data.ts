import { CITY } from './city.ts';
import type { Moods } from './mood.ts';
import type { Moment } from './moments.ts';

/** What it is, its name if it has one, and where. From OpenStreetMap, by scripts/places.py. */
export type Sight = [what: string, name: string, lng: number, lat: number];
/** `chess` is a table outdoors. It has no hours, so it is on the map and never dealt. */
export type Kind = 'book' | 'cafe' | 'library' | 'game' | 'bar' | 'museum' | 'gallery' | 'music' | 'chess';
export type Place = { id: string; name: string; kind: Kind; at: [number, number]; site?: string; /** Whether a museum or gallery charges, when the map says. */ fee?: 'yes' | 'no'; /** Things people have mentioned there, most mentioned first. The names are in things.ts. */ has?: string[]; /** The best sight with a name about three minutes away on foot, by scripts/nearby.ts. */ by?: Sight; /** Seats outside and wifi, when the map lists them. */ out?: 1; wifi?: 1; /** What it is, when the map is more exact than its kind: "Tiki bar". */ sort?: string; food?: string[]; /** Up the stairs, or down them. */ floor?: 1 | -1; /** Whether a wheelchair can get in, when the map says. */ chair?: 'yes' | 'limited' | 'no'; hours?: string; /** When it says that it closes on public holidays: 1 for all of them, or which ones, as "Dec 25" or "Nov Th". */ off?: 1 | string[]; /** When somebody last checked the hours, or only when the map entry last changed: "2023-03". */ checked?: string; edited?: string; /** Said by the map in so many words, and left out when it is not: the youngest it lets in, the year it opened, and its happy hours as written there. */ age?: 18 | 21; since?: number; happy?: string; street?: string; area?: string };
/** A neighborhood's name and about where it is, its borough in New York, and what else people call it, such as SoMa. A landmark such as Times Square has the neighborhood around it as well. */
export type Area = [name: string, lng: number, lat: number, borough?: string, also?: string[], hood?: string];
export type Part = 'morning' | 'afternoon' | 'evening' | 'late';
export type Story = { id: string; place_id: string; moment: Moment; body: string; quote: string; joins: string | null; example: boolean; created_at: string; started: string | null; day: number | null; part: Part | null };
/** Nobody should wait on a server that has stopped answering. */
const soon = () => AbortSignal.timeout(8000);

/** A file of ours, which gets longer: a thin line is slow, but not broken. */
export const file = <T>(path: string): Promise<T> => fetch(path, { signal: AbortSignal.timeout(30_000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
/** What a promise brings, or null when it takes longer than this. */
export const within = <T>(ms: number, it: Promise<T>): Promise<T | null> => Promise.race([it, new Promise<null>((r) => setTimeout(r, ms, null))]);
type City = { areas: Area[]; marks: Area[]; places: Map<string, Place> };
const coming: Record<string, Promise<City> | undefined> = {};
/** Asked for again while it is still coming, the same download answers both. */
export const loadPlaces = (city = CITY.slug): Promise<City> => (coming[city] ??= file<{ areas: Area[]; marks: Area[]; places: Place[] }>(`/places/${city}.json`)
	.then(({ areas, marks, places }) => ({ areas, marks, places: new Map(places.map((p) => [p.id, p])) }), () => { throw new Error('The full list of places did not load.'); })
	.finally(() => (coming[city] = undefined)));
let moods: Promise<Moods | null> | undefined;
/** Which moods each place suits. Without them every place still works, in no special order. */
export const loadMoods = (): Promise<Moods | null> => (moods ??= file<Moods>(`/places/${CITY.slug}-moods.json`).catch(() => (moods = undefined, null)));
/** Said when the database does not answer. Places come from a file, so they still work. */
export const NO_NOTES = 'Notes are temporarily unavailable.';
export const NO_MOODS = 'The moods did not load.';
export const STORY = 'id,place_id,moment,body,quote,joins,example,created_at,started,day,part';
/** Approved notes, read the way anybody may. A plain request, because the client library was a tenth of the first page. */
async function notes(rest: string, signal: AbortSignal): Promise<Story[]> {
	const found = await fetch(new URL(`rest/stories?select=${STORY}&status=eq.approved&${rest}`, import.meta.env.AMPLIFY_BACKEND_URL), { headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY }, signal })
		.then((r) => (r.ok ? r.json() : null)).catch(() => null);
	if (!Array.isArray(found)) throw new Error(NO_NOTES);
	return found;
}
export const loadStories = (signal = soon()): Promise<Story[]> => notes('order=created_at.desc&limit=500', signal);
/** One approved story by its id, for a link to one older than the newest 500. */
export const loadStory = async (id: string, signal = soon()): Promise<Story[]> => (/^[0-9a-f-]{36}$/.test(id) ? notes(`id=eq.${id}`, signal) : []);
export type Ask = { id: string; reason: string; note: string | null } & ({ story_id: string } | { place_id: string });
/** Said when nobody can tell whether it arrived. The id stays the same, so pressing again is safe. */
export const UNSURE = 'We could not confirm that was sent. Please press again. It will not be saved twice.';
/** Said when the words themselves were stopped on the way, so pressing again cannot help. */
export const REFUSED = 'That was not sent. Something in it looks like computer code. Please leave out signs like <, = and ../ and try again.';
/** Why a note was not put up, in words for the person who wrote it. The last one is for a note that nobody could look at. */
export const NOT_UP: Record<string, string> = {
	person: 'Your note was not put up. It seems to be about a particular person. Leave out names and anything a stranger could know them by, and send it again.',
	insult: 'Your note was not put up. It reads as an insult. Say it another way and send it again.',
	claim: 'Your note was not put up. It seems to accuse a person or a business of something. Leave that out and send it again.',
	sexual: 'Your note was not put up. It reads as sexual. Leave that out and send it again.',
	ad: 'Your note was not put up. It reads as an ad. Tell what happened to you there and send it again.',
	unsure: 'Your note was not put up. We could not tell that it is fine to publish. Say it another way and send it again.',
	unchecked: 'Your note could not be checked just now, so it is not up. Please send it again in a little while.'
};
/** A note that was kept and not made public. `why` is one of the keys above. */
export class Held extends Error {
	why: string;
	constructor(why: string) { super(NOT_UP[why] ?? NOT_UP.unsure); this.why = why; }
}
/** Sends a story, or a request about one. The same id can be sent again and is saved once. True when it is a story that is public now. A story that is not throws `Held`. */
export async function leave(kind: 'story' | 'request', entry: Omit<Story, 'example' | 'created_at'> | Ask): Promise<boolean> {
	const r = await fetch('/leave', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, ...entry }), signal: soon() }).catch(() => null);
	const said = await r?.json().catch(() => null);
	// A page from somebody else's network can answer 200 too.
	if (r?.ok && said?.saved) {
		if (typeof said.held === 'string') throw new Held(said.held);
		return said.open === true;
	}
	// The firewall in front of the site answers with a page of its own, and would do so again.
	if (r?.status === 403 && !said) throw new Error(REFUSED);
	throw new Error(said?.error ?? UNSURE);
}
