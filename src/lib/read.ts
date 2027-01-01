import { ask, cannot, lacks, meant, plainly as clear, unknown, type Asked } from './ask.ts';
import type { Area } from './data.ts';
import type { Lean, Words } from './mood.ts';
import type { Eight } from './moments.ts';
import { called } from './things.ts';
import { either, inside, MANY, moodless, ONE, the } from './ui.ts';

export { ask, elsewhere, lacks } from './ask.ts';

/** What a word means that the reviews never taught the model. The owner of the site decided each one, and no model may. */
const OWN: Record<string, Eight> = { lonely: 'relationship_initiation' };
/** The owner's word for any place at all, so nobody is told that it was not understood. */
const ANY = 'bored';
export const plainly = (asks: Asked): boolean => clear(asks) || asks.rest.some((r) => r.word === ANY && !r.no);

const say = (some: string[]) => called(some).replace('dogs being welcome', 'a welcome for dogs');
/** A game cafe has games, so asking for one does not ask for them twice. */
const wanted = ({ kinds, things }: Pick<Asked, 'kinds' | 'things'>) => things.filter((k) => k !== 'games' || !kinds.includes('game'));
/** The part of a wish that is not a mood, said back: "A cafe near Harlem", "Somewhere with a fireplace, not a bar". */
export function heard({ kinds, refused, areas, avoid, borough, near, things, without }: Asked): string {
	const has = wanted({ kinds, things });
	const where = areas.length ? `near ${either(areas.map((a) => the(a[0])))}` : borough ? inside(borough.name) : near ? 'near you' : '';
	const main = [has.length && `with ${say(has)}`, without.length && `without ${say(without)}`, where].filter(Boolean).join(' '), off = avoid.length && avoid.length < 3 ? `not in ${either(avoid.map(the))}` : '';
	const says = [(kinds.length || main || off) && `${kinds.length ? either(kinds.map((k) => ONE[k])) : 'somewhere'} ${main}`.trim(), off, refused.length && `not ${either(refused.map((k) => ONE[k]))}`].filter(Boolean).join(', ');
	return says && says[0].toUpperCase() + says.slice(1);
}
/** The same asks one by one, each under its own name, for somebody who wants to see what was taken from their words. */
export const picked = ({ kinds, refused, areas, avoid, borough, near, things, without }: Asked): [string, string][] => ([
	['Kind', either(kinds.map((k) => ONE[k]))], ['Not', either(refused.map((k) => ONE[k]))],
	['Where', areas.length ? `near ${either(areas.map((a) => the(a[0])))}` : borough ? inside(borough.name) : near ? 'near you' : ''], ['Not in', either(avoid.map(the))],
	['Wants', (has => has.length ? say(has) : '')(wanted({ kinds, things }))], ['Does not want', without.length ? say(without) : '']
] as [string, string][]).filter(([, value]) => value);

/** What they asked that we cannot look for. With `ahead`, a later time is chosen already, so nothing is said of what is open now. */
export const sorry = (text: string, asks: Asked, ahead = false): string => [lacks(asks), cannot(text, ahead)].filter(Boolean).join(' ');
/** Said on the card when they named somewhere we do not know. */
export function astray(text: string, asks: Asked, city: string): string {
	const name = unknown(text, asks, city);
	return name ? `We do not know where “${name}” is, so this could be anywhere in ${city}.` : '';
}

/** All that is said back about a wish, apart from its mood. `felt` is true when it had one. */
export function says(text: string, asks: Asked, felt: boolean): string {
	const is = heard(asks), no = sorry(text, asks);
	const dark = felt && asks.kinds.length && asks.kinds.every(moodless) ? `We cannot tell which ${either(asks.kinds.map((k) => MANY[k]))} suit a mood, so any open one may come up.` : '';
	return no || dark ? [no, is && `${is}.`, dark].filter(Boolean).join(' ') : is;
}

/** Words that say nothing about a mood, however a sentence is put. */
const FILLER = new Set(('a about am an and any anyone anything anywhere are around as at be bit by can cause could did do does else even ever feel feeling find for from get getting give go going good got great guys have having help here hey hi hoping how id if ill im in into is it its ive just kind kinda know let lets like little ll look looking love lot lots maybe me might mood more much my near need needs of off ok okay on one or our out perfect place places please pretty probably really recommend recommendation recommendations right so some someone something sometime sometimes somewhere sort spot spots suggest suggestion suggestions super than thank thanks that thats the their them then there these they thing things think this those to today tonight too town try trying up us very want wanna wanting was we well were what whats when where which while who will with would you your zone').split(' '));
/** Names for a kind of place, or for paying nothing there. Somebody who asks for "a library" has said where, and not yet what for. */
const WHERE = /^(?:board|games?|chess|librar(?:y|ies)|books|book ?(?:shops?|stores?)|shops?|stores?|coffee|cafes?|espresso|tea|bars?|pubs?|taverns?|beers?|wine|cocktails?|alcohol|drink(?:s|ing)?|museums?|exhibits?|exhibitions?|galler(?:y|ies)|art|records?|vinyls?|music|free|restaurants?|pizza|parks?|movies?|theat(?:er|re)s?|beach(?:es)?|gyms?)$/;
/** What each known word or pair of a sentence adds to each mood, in hundredths, and taken away after a "no". `feeling` is false when every one of them only names a kind of place. Neighborhoods in `areas` are places, not moods. `typed` has, for each listed word that stood in for a neighbor of it, the word they wrote, and `mended` the same for a slip of the keys that was put right. `turned` has the words and pairs whose weights were taken away, and `lost` the words that are in no list and name no kind of place, as they were written. `lean` and why.ts both go by these parts, so what one shows is what the other added up. */
export function weighed(text: string, { keys, spread, words, near = {} }: Words, areas: Area[]): { parts: Map<string, number[]>; feeling: boolean; typed: Map<string, string>; mended: Map<string, string>; turned: Set<string>; lost: Set<string> } {
	const parts = new Map<string, number[]>(), typed = new Map<string, string>(), mended = new Map<string, string>(), turned = new Set<string>(), lost = new Set<string>();
	const own = (word: string) => Object.hasOwn(OWN, word);
	const add = (word: string, way: number) => { const w = own(word) ? way > 0 && keys.map((k, i) => (k === OWN[word] ? spread[i] * 100 : 0)) : Object.hasOwn(words, word) && words[word]; if (w && !parts.has(word)) { parts.set(word, w.map((x) => x * way)); if (way < 0) turned.add(word); } };
	const known = [...FILLER, ...Object.keys(OWN), ...Object.keys(words)];
	let before = '', refused = 0, feeling = false;
	for (const { word: wrote, no } of ask(text, areas).rest) {
		const sure = own(wrote) || Object.hasOwn(words, wrote) || FILLER.has(wrote);
		// A word the model never learned is read as its neighbor, and alone: the pairs were learned from the neighbor's own sentences.
		const kin = !sure && Object.hasOwn(near, wrote) && Object.hasOwn(words, near[wrote]) ? near[wrote] : '';
		const word = sure ? wrote : kin || meant(wrote, known), dull = FILLER.has(word);
		if (!no) refused = 0;
		if (word.length < 2) { before = ''; continue; }
		// "No talking" leans away from talking. What else is refused after that counts for nothing, rather than for its opposite.
		const way = !no ? 1 : refused ? 0 : -1;
		if (before && !kin && !(dull && FILLER.has(before))) add(`${before} ${word}`, way);
		if (!dull) {
			if (kin && !parts.has(kin)) typed.set(kin, wrote);
			else if (!kin && word !== wrote && !parts.has(word)) mended.set(word, wrote);
			if (!own(word) && !Object.hasOwn(words, word) && !WHERE.test(word)) lost.add(wrote);
			add(word, way); if (no) refused++; feeling ||= own(word) ? !no : !WHERE.test(word) && Object.hasOwn(words, word);
		}
		before = kin ? '' : word;
	}
	return { parts, feeling, typed, mended, turned, lost };
}
/** What these parts add up to for the mood at `i`: their hundredths, over the square root of `n`, the number of parts in the whole sentence, and in the usual spread of that mood. `lean` is this over every part, and why.ts asks it for one part at a time. */
export const sum = (all: number[][], i: number, n: number, spread: number[]): number => all.reduce((s, w) => s + w[i], 0) / 100 / Math.sqrt(n) / spread[i];
/** How far a sentence leans to each mood, in the usual spread of that mood. Null when it has no word we know. */
export function lean(text: string, list: Words, areas: Area[] = []): Lean | null {
	const { parts, feeling } = weighed(text, list, areas), n = parts.size, all = [...parts.values()];
	return n && feeling ? (Object.fromEntries(list.keys.map((k, i) => [k, sum(all, i, n, list.spread)])) as Lean) : null;
}
/** `as` is the listed word whose weight was used, when `word` is one the model never learned. */
export type Pull = { word: string; mood: Eight; toward: boolean; as?: string };
/** One reading, as the panel under the mood box shows it: what moved it, the plain asks, the mood, how long `lean` took here and how many words and pairs the list holds. */
export type Reading = { pulls: Pull[]; asks: [string, string][]; mood: Eight | null; chose?: boolean; ms: number; holds: number };
/** The words and pairs that moved `lean` most, strongest first, each with the mood it moved most and which way. A weight is measured in the usual spread of its mood, as the sum is. Empty when `lean` is null. */
export function strongest(text: string, list: Words, areas: Area[] = [], most = 5): Pull[] {
	const { parts, feeling, typed } = weighed(text, list, areas), far = (w: number[], i: number) => Math.abs(w[i] / list.spread[i]);
	if (!feeling) return [];
	return [...parts].map(([word, w]) => { const i = w.reduce((top, _, j) => (far(w, j) > far(w, top) ? j : top), 0); return { word, mood: list.keys[i], much: w[i] / list.spread[i] }; })
		.filter((p) => p.much).sort((a, b) => Math.abs(b.much) - Math.abs(a.much) || a.word.localeCompare(b.word)).slice(0, most).map(({ word, mood, much }) => ({ word: typed.get(word) ?? word, mood, toward: much > 0, ...(typed.has(word) && { as: word }) }));
}
export const reading = (text: string, list: Words, areas: Area[], mood: Eight | null, ms: number): Reading => ({ pulls: strongest(text, list, areas), asks: picked(ask(text, areas)), mood, ms, holds: Object.keys(list.words).length });
