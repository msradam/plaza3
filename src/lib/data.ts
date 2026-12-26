import { createClient } from '@aws-amplifygen3/backend-client-js';
import { PostgrestClient } from '@aws-amplifygen3/postgrest-js';
import { CITY } from './city.ts';
import type { Eight, Moment } from './moments.ts';

export type Kind = 'book' | 'cafe' | 'library' | 'game';
export type Place = { id: string; name: string; kind: Kind; at: [number, number]; site?: string; hours?: string; street?: string; area?: string };
/** A neighborhood's name and about where it is. */
export type Area = [name: string, lng: number, lat: number];
export type Part = 'morning' | 'afternoon' | 'evening' | 'late';
export type Story = { id: string; place_id: string; moment: Moment; body: string; quote: string; joins: string | null; example: boolean; created_at: string; started: string | null; day: number | null; part: Part | null };
/** What past reviews suggest about a place: how many of `of` reviews showed each moment. */
export type Pencil = { of: number; seen: Partial<Record<Eight, number>> };

/** Nobody should wait on a server that has stopped answering. */
const soon = () => AbortSignal.timeout(8000);

/** For everybody who is not signed in. The full client asks who you are before each query, and nothing can stop that question if it hangs. */
export const open = () => new PostgrestClient(new URL('rest', import.meta.env.AMPLIFY_BACKEND_URL).href, { headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY } });
/** For reviewers, who sign in. */
export const db = () => createClient(import.meta.env.AMPLIFY_BACKEND_URL, import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY);

export async function loadPlaces(): Promise<{ areas: Area[]; places: Map<string, Place> }> {
	try {
		const r = await fetch(`/places/${CITY.slug}.json`, { signal: soon() });
		if (r.ok) {
			const { areas, places } = await r.json();
			return { areas, places: new Map(places.map((p: Place) => [p.id, p])) };
		}
	} catch { /* Said the same way as a bad answer, below. */ }
	throw new Error('The places did not load.');
}
/** Missing until the decision model has run. The map works without it. */
export async function loadPencil(): Promise<Record<string, Pencil>> {
	const r = await fetch('/pencil.json', { signal: soon() }).catch(() => null);
	return r?.ok && r.headers.get('content-type')?.includes('json') ? r.json() : {};
}
export const STORY = 'id,place_id,moment,body,quote,joins,example,created_at,started,day,part';
export async function loadStories(): Promise<Story[]> {
	const { data, error } = await open().from('stories')
		.select(STORY)
		.eq('status', 'approved').order('created_at', { ascending: false }).limit(500).abortSignal(soon());
	if (error) throw new Error('The stories did not load.');
	return data as Story[];
}
export type Ask = { id: string; reason: string; note: string | null } & ({ story_id: string } | { place_id: string });
/** Sends a story, or a request about one, to be read by a person. The same id can be sent again and is saved once. */
export async function leave(kind: 'story' | 'request', entry: Omit<Story, 'example' | 'created_at'> | Ask): Promise<void> {
	const r = await fetch('/leave', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, ...entry }), signal: soon() }).catch(() => null);
	if (r?.ok) return;
	const said = await r?.json().catch(() => null);
	throw new Error(said?.error ?? 'No answer yet. Please press again. It will not be saved twice.');
}
