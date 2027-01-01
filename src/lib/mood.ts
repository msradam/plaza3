import type { Asked } from './ask.ts';
import { MOMENT_KEYS, type Eight } from './moments.ts';

/** Made by classifier/words.py: what each known word or pair adds to each mood, in hundredths, and how much moods usually vary. `near` is made by classifier/neighbors.py: words the model never learned, each with the listed word that reviews use most like it. */
export type Words = { keys: Eight[]; spread: number[]; words: Record<string, number[]>; near?: Record<string, string> };
/** Each place's moods from 0 to 100, in the order of `keys`. Made by classifier/profiles.py. */
export type Moods = { keys: Eight[]; places: Record<string, number[]> };
export type Lean = Record<Eight, number>;

let words: Promise<Words> | undefined;
/** Fetched when somebody first types. Reading happens here, in the page. Without the neighbors the listed words are still read. */
export const loadWords = (): Promise<Words> => (words ??= Promise.all([import('./words.json'), import('./neighbors.json').catch(() => null)]).then(([m, n]) => ({ ...(m.default as unknown as Words), near: n?.default.near }), (e) => { words = undefined; throw e; }));

type Reader = typeof import('./read.ts');
let reader: Promise<Reader> | undefined;
/** What reads a sentence. The front page does without it until somebody types. */
export const loadReader = (): Promise<Reader> => (reader ??= import('./read.ts').catch((e) => { reader = undefined; throw e; }));
/** Fetches both, so that they are there by the time somebody has written something. */
export const listen = () => { loadReader().catch(() => {}); loadWords().catch(() => {}); };
/** What somebody who typed nothing asked for. */
export const NOTHING: Asked = { kinds: [], refused: [], areas: [], avoid: [], borough: null, near: false, things: [], without: [], rest: [] };

/** A lean to one mood and nothing else, for when somebody picks it by name. */
export const only = (mood: Eight): Lean => Object.fromEntries(MOMENT_KEYS.map((m) => [m, m === mood ? 1 : 0])) as Lean;

const SHOW = 0.35, SURE = 1.1, GONE = 0.2;
export type Calm = { mood: Eight | null; rival: Eight | null };
export const CALM: Calm = { mood: null, rival: null };
/** Keeps the cover from flickering while somebody types: a new mood has to lead twice in a row or be very sure, and an old one stays until it fades. */
export function settle(was: Calm, now: Lean | null): Calm {
	if (!now) return { mood: null, rival: null };
	const [top, much] = (Object.entries(now) as [Eight, number][]).sort((a, b) => b[1] - a[1])[0];
	const stays = was.mood && now[was.mood] >= GONE ? was.mood : null;
	if (much < SHOW || top === stays) return { mood: stays, rival: null };
	return !stays || much >= SURE || was.rival === top ? { mood: top, rival: null } : { mood: stays, rival: top };
}

/** The mood that came second, when it is close: strong enough to be shown by itself, and more than three quarters as strong as the one that is shown. Null when none is. */
export function second(now: Lean, mood: Eight): Eight | null {
	const near = (Object.entries(now) as [Eight, number][]).filter(([m]) => m !== mood).sort((a, b) => b[1] - a[1])[0];
	return near && near[1] > SHOW && near[1] > 0.75 * now[mood] ? near[0] : null;
}

/** Places in the order they suit a lean, best first. Each mood is measured against the other places, so a common mood does not win everywhere. */
export function suited(ids: string[], want: Lean, { keys, places }: Moods): string[] {
	const all = Object.values(places), mean = keys.map((_, i) => all.reduce((s, p) => s + p[i], 0) / all.length);
	const sd = keys.map((_, i) => Math.sqrt(all.reduce((s, p) => s + (p[i] - mean[i]) ** 2, 0) / all.length) || 1);
	const fit = (id: string) => keys.reduce((s, k, i) => s + (want[k] * (places[id][i] - mean[i])) / sd[i], 0);
	return ids.filter((id) => places[id]).map((id) => ({ id, f: fit(id) })).sort((a, b) => b.f - a.f || a.id.localeCompare(b.id)).map((x) => x.id);
}
