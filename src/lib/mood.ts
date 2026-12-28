import type { Asked } from './ask.ts';
import { MOMENT_KEYS, type Eight } from './moments.ts';

/** Made by classifier/words.py: what each known word or pair adds to each mood, in hundredths, and how much moods usually vary. */
export type Words = { keys: Eight[]; spread: number[]; words: Record<string, number[]> };
/** Each place's moods from 0 to 100, in the order of `keys`. Made by classifier/profiles.py. */
export type Moods = { keys: Eight[]; places: Record<string, number[]> };
export type Lean = Record<Eight, number>;

let words: Promise<Words> | undefined;
/** Fetched when somebody first types. Reading happens here, in the page. */
export const loadWords = (): Promise<Words> => (words ??= import('./words.json').then((m) => m.default as unknown as Words, (e) => { words = undefined; throw e; }));

type Reader = typeof import('./read.ts');
let reader: Promise<Reader> | undefined;
/** What reads a sentence. The front page does without it until somebody types. */
export const loadReader = (): Promise<Reader> => (reader ??= import('./read.ts').catch((e) => { reader = undefined; throw e; }));
/** Fetches both, so that they are there by the time somebody has written something. */
export const listen = () => { loadReader().catch(() => {}); loadWords().catch(() => {}); };
/** What somebody who typed nothing asked for. */
export const NOTHING: Asked = { kinds: [], refused: [], areas: [], avoid: [], borough: null, near: false, things: [], without: [], rest: [] };

/** Whether somebody writes that they want to hurt themselves. No errand is an answer to that. Read here in the page, like everything else they type. */
export const grave = (text: string): boolean => /\b(?:kill(?:ing)? my ?self|suicid(?:e|al)\b(?! squad)|end(?:ing)? (?:my (?:own )?life|it all)|(?:want|wanna|going|ready) (?:to )?die\b(?! (?:of|from|for|laughing))|(?:want to be|wanna be|wish i was|wish i were|better off) dead|dont (?:want to|wanna) (?:live|be alive|exist)(?= ?(?:$|[.,!?]|any ?more))|dont (?:want to|wanna) (?:be here|wake up) any ?more|(?:want to|wanna|going to|gonna) (?:hurt|harm|cut) my ?self|(?:hurting|harming|cutting) my ?self|self harm|no reason to live|unalive)/.test(text.toLowerCase().replace(/['’]/g, '').replace(/[-\s]+/g, ' ').trim());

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

/** Places in the order they suit a lean, best first. Each mood is measured against the other places, so a common mood does not win everywhere. */
export function suited(ids: string[], want: Lean, { keys, places }: Moods): string[] {
	const all = Object.values(places), mean = keys.map((_, i) => all.reduce((s, p) => s + p[i], 0) / all.length);
	const sd = keys.map((_, i) => Math.sqrt(all.reduce((s, p) => s + (p[i] - mean[i]) ** 2, 0) / all.length) || 1);
	const fit = (id: string) => keys.reduce((s, k, i) => s + (want[k] * (places[id][i] - mean[i])) / sd[i], 0);
	return ids.filter((id) => places[id]).map((id) => ({ id, f: fit(id) })).sort((a, b) => b.f - a.f || a.id.localeCompare(b.id)).map((x) => x.id);
}
