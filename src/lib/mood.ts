import { ask, meant } from './ask.ts';
import type { Area } from './data.ts';
import { MOMENT_KEYS, type Eight } from './moments.ts';

/** Made by classifier/words.py: what each known word or pair adds to each mood, in hundredths, and how much moods usually vary. */
export type Words = { keys: Eight[]; spread: number[]; words: Record<string, number[]> };
/** Each place's moods from 0 to 100, in the order of `keys`. Made by classifier/profiles.py. */
export type Moods = { keys: Eight[]; places: Record<string, number[]> };
export type Lean = Record<Eight, number>;

let words: Promise<Words> | undefined;
/** Fetched when somebody first types. Reading happens here, in the page. */
export const loadWords = (): Promise<Words> => (words ??= import('./words.json').then((m) => m.default as unknown as Words, (e) => { words = undefined; throw e; }));

/** Words that say nothing about a mood, however a sentence is put. */
const FILLER = new Set(('a about am an and any anyone anything anywhere are around as at be bit by can cause could did do does else even ever feel feeling find for from get getting give go going good got great guys have having help here hey hi hoping how id if ill im in into is it its ive just kind kinda know let lets like little ll look looking love lot lots maybe me might mood more much my near need needs of off ok okay on one or our out perfect place places please pretty probably really recommend recommendation recommendations right so some someone something sometime sometimes somewhere sort spot spots suggest suggestion suggestions super than thank thanks that thats the their them then there these they thing things think this those to today tonight too town try trying up us very want wanna wanting was we well were what whats when where which while who will with would you your zone').split(' '));
/** Names for a kind of place. Somebody who asks for "a library" has said where, and not yet what for. */
const WHERE = /^(?:board|games?|chess|librar(?:y|ies)|books|book ?(?:shops?|stores?)|shops?|stores?|coffee|cafes?|espresso|tea|bars?|pubs?|taverns?|beers?|wine|cocktails?|alcohol|drink(?:s|ing)?|museums?|exhibits?|exhibitions?|galler(?:y|ies)|art|records?|vinyls?|music)$/;
/** How far a sentence leans to each mood, in the usual spread of that mood. Null when it has no word we know. Neighborhoods in `areas` are places, not moods. */
export function lean(text: string, { keys, spread, words }: Words, areas: Area[] = []): Lean | null {
	const sum = keys.map(() => 0), seen = new Set<string>();
	const add = (word: string, way: number) => { const w = Object.hasOwn(words, word) && words[word]; if (w && !seen.has(word)) { seen.add(word); w.forEach((x, i) => (sum[i] += x * way)); } };
	const known = [...FILLER, ...Object.keys(words)];
	let before = '', refused = 0, feeling = false;
	for (const { word: typed, no } of ask(text, areas).rest) {
		const word = Object.hasOwn(words, typed) || FILLER.has(typed) ? typed : meant(typed, known), dull = FILLER.has(word);
		if (!no) refused = 0;
		if (word.length < 2) { before = ''; continue; }
		// "No talking" leans away from talking. What else is refused after that counts for nothing, rather than for its opposite.
		const way = !no ? 1 : refused ? 0 : -1;
		if (before && !(dull && FILLER.has(before))) add(`${before} ${word}`, way);
		if (!dull) { add(word, way); if (no) refused++; feeling ||= !WHERE.test(word) && Object.hasOwn(words, word); }
		before = word;
	}
	const n = seen.size;
	return n && feeling ? (Object.fromEntries(keys.map((k, i) => [k, sum[i] / 100 / Math.sqrt(n) / spread[i]])) as Lean) : null;
}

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
