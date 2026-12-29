import { ask, meant } from './ask.ts';
import type { Area } from './data.ts';
import type { Lean, Words } from './mood.ts';

export { ask, cannot, elsewhere, plainly, unknown } from './ask.ts';

/** Words that say nothing about a mood, however a sentence is put. */
const FILLER = new Set(('a about am an and any anyone anything anywhere are around as at be bit by can cause could did do does else even ever feel feeling find for from get getting give go going good got great guys have having help here hey hi hoping how id if ill im in into is it its ive just kind kinda know let lets like little ll look looking love lot lots maybe me might mood more much my near need needs of off ok okay on one or our out perfect place places please pretty probably really recommend recommendation recommendations right so some someone something sometime sometimes somewhere sort spot spots suggest suggestion suggestions super than thank thanks that thats the their them then there these they thing things think this those to today tonight too town try trying up us very want wanna wanting was we well were what whats when where which while who will with would you your zone').split(' '));
/** Names for a kind of place, or for paying nothing there. Somebody who asks for "a library" has said where, and not yet what for. */
const WHERE = /^(?:board|games?|chess|librar(?:y|ies)|books|book ?(?:shops?|stores?)|shops?|stores?|coffee|cafes?|espresso|tea|bars?|pubs?|taverns?|beers?|wine|cocktails?|alcohol|drink(?:s|ing)?|museums?|exhibits?|exhibitions?|galler(?:y|ies)|art|records?|vinyls?|music|free)$/;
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
