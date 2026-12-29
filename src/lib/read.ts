import { ask, cannot, lacks, meant, plainly as clear, unknown, type Asked } from './ask.ts';
import type { Area } from './data.ts';
import type { Lean, Words } from './mood.ts';
import type { Eight } from './moments.ts';
import { called } from './things.ts';
import { either, inside, MANY, moodless, ONE, the } from './ui.ts';

export { ask, elsewhere, lacks } from './ask.ts';

/** What a word means that the reviews never taught the list. The owner of the site decided each one, and no model may. */
const OWN: Record<string, Eight> = { lonely: 'relationship_initiation' };
/** The owner's word for any place at all, so nobody is told that it was not understood. */
const ANY = 'bored';
export const plainly = (asks: Asked): boolean => clear(asks) || asks.rest.some((r) => r.word === ANY && !r.no);

/** The part of a wish that is not a mood, said back: "A cafe near Harlem", "Somewhere with a fireplace, not a bar". */
export function heard({ kinds, refused, areas, avoid, borough, near, things, without }: Asked): string {
	const say = (some: string[]) => called(some).replace('dogs being welcome', 'a welcome for dogs'), has = things.filter((k) => k !== 'games' || !kinds.includes('game'));
	const where = areas.length ? `near ${either(areas.map((a) => the(a[0])))}` : borough ? inside(borough.name) : near ? 'near you' : '';
	const main = [has.length && `with ${say(has)}`, without.length && `without ${say(without)}`, where].filter(Boolean).join(' '), off = avoid.length && avoid.length < 3 ? `not in ${either(avoid.map(the))}` : '';
	const says = [(kinds.length || main || off) && `${kinds.length ? either(kinds.map((k) => ONE[k])) : 'somewhere'} ${main}`.trim(), off, refused.length && `not ${either(refused.map((k) => ONE[k]))}`].filter(Boolean).join(', ');
	return says && says[0].toUpperCase() + says.slice(1);
}

/** What they asked that we cannot look for. */
export const sorry = (text: string, asks: Asked): string => [lacks(asks), cannot(text)].filter(Boolean).join(' ');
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
/** How far a sentence leans to each mood, in the usual spread of that mood. Null when it has no word we know. Neighborhoods in `areas` are places, not moods. */
export function lean(text: string, { keys, spread, words }: Words, areas: Area[] = []): Lean | null {
	const sum = keys.map(() => 0), seen = new Set<string>();
	const own = (word: string) => Object.hasOwn(OWN, word);
	const add = (word: string, way: number) => { const w = own(word) ? way > 0 && keys.map((k, i) => (k === OWN[word] ? spread[i] * 100 : 0)) : Object.hasOwn(words, word) && words[word]; if (w && !seen.has(word)) { seen.add(word); w.forEach((x, i) => (sum[i] += x * way)); } };
	const known = [...FILLER, ...Object.keys(OWN), ...Object.keys(words)];
	let before = '', refused = 0, feeling = false;
	for (const { word: typed, no } of ask(text, areas).rest) {
		const word = own(typed) || Object.hasOwn(words, typed) || FILLER.has(typed) ? typed : meant(typed, known), dull = FILLER.has(word);
		if (!no) refused = 0;
		if (word.length < 2) { before = ''; continue; }
		// "No talking" leans away from talking. What else is refused after that counts for nothing, rather than for its opposite.
		const way = !no ? 1 : refused ? 0 : -1;
		if (before && !(dull && FILLER.has(before))) add(`${before} ${word}`, way);
		if (!dull) { add(word, way); if (no) refused++; feeling ||= own(word) ? !no : !WHERE.test(word) && Object.hasOwn(words, word); }
		before = word;
	}
	const n = seen.size;
	return n && feeling ? (Object.fromEntries(keys.map((k, i) => [k, sum[i] / 100 / Math.sqrt(n) / spread[i]])) as Lean) : null;
}
