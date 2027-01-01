import type { Area } from './data.ts';
import type { Eight } from './moments.ts';
import type { Words } from './mood.ts';
import { sum, weighed } from './read.ts';
import { either } from './ui.ts';

/** One known word or pair of a sentence, under the word they wrote, with what it adds to each mood in the order of `keys`. Each number is the reader's own for that word, so a column adds up to `lean`. `as` is the listed word that was read in its place: a neighbor when the model never learned theirs, or their own word with a slip of the keys put right when `slip` is true. `no` is true when it came after a "no" and its weights were taken away. */
export type Part = { word: string; as?: string; slip?: true; no: boolean; adds: number[] };

/** Every part of a sentence in the order it was met, and the words that are in no list and in no pair. These are the parts that `lean` adds up, from the same `weighed`. */
export function parts(text: string, list: Words, areas: Area[] = []): { parts: Part[]; lost: string[] } {
	const { parts, typed, mended, turned, lost } = weighed(text, list, areas), n = parts.size, held = new Set([...parts.keys()].flatMap((k) => k.split(' ')));
	return {
		parts: [...parts].map(([key, w]) => {
			const wrote = typed.get(key) ?? mended.get(key);
			return { word: wrote ?? key, ...(wrote && { as: key }), ...(mended.has(key) && { slip: true as const }), no: turned.has(key), adds: list.keys.map((_, i) => sum([w], i, n, list.spread)) };
		}),
		lost: [...lost].filter((w) => !held.has(w))
	};
}

/** How many words and pairs are named, and how many unknown words. */
const MOST = 5, FEW = 3;
/** How much a word counted, beside the strongest one: two thirds of it or more is a lot, a third or more is some. These are words for a weight, and no chance of anything. */
const much = (adds: number, top: number) => (adds >= (top * 2) / 3 ? 'a lot' : adds >= top / 3 ? 'some' : 'a little');
const q = (word: string) => `“${word}”`;

/** What "Why this mood?" shows. `counted` has the parts that lean toward the mood, strongest first and at most five, and `rows` says each one in words. */
export type Why = { counted: Part[]; lead: string; rows: [word: string, much: string][]; notes: string[] };

/** Why a sentence reads as `mood`, from the parts that `lean` added up. `chose` is true when they picked the mood by name after it was read. */
export function why(text: string, list: Words, areas: Area[], mood: Eight, chose = false): Why {
	const { parts: all, lost } = parts(text, list, areas), i = list.keys.indexOf(mood);
	const counted = all.filter((p) => p.adds[i] > 0).sort((a, b) => b.adds[i] - a.adds[i] || a.word.localeCompare(b.word)).slice(0, MOST), some = counted.length;
	const unknown = lost.length > FEW ? [...lost.slice(0, FEW).map(q), `${lost.length - FEW} more of your words`] : lost.map(q);
	return {
		counted,
		lead: chose ? `You picked this one yourself. ${some ? 'These words of yours lean that way too.' : 'None of your words lean that way.'}` : some > 1 ? 'These words of yours counted toward it, strongest first.' : some ? 'One thing you wrote counted toward it.' : 'None of your words lean this way.',
		rows: counted.map((p) => [`${p.no ? 'no ' : ''}${q(p.word)}`, much(p.adds[i], counted[0].adds[i])]),
		notes: [
			counted.some((p) => p.no) && 'A word after a “no” counts the other way.',
			...all.filter((p) => p.as).map((p) => (p.slip ? `${q(p.word)} was taken to mean ${q(p.as!)}.` : `The word model never learned ${q(p.word)}, so it read it as ${q(p.as!)}.`)),
			unknown.length && `The word model does not know ${either(unknown)}, so ${lost.length > 1 ? 'those' : 'that'} counted for nothing.`
		].filter((x) => typeof x === 'string')
	};
}
