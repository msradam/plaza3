import type { Area, Kind } from './data.ts';
import { wished } from './things.ts';

/** What somebody asked for outright, and the rest of their words. All of it is read here in the page. */
export type Asked = {
	kinds: Kind[]; refused: Kind[];
	/** Neighborhoods they named, and ones they said no to. */
	areas: Area[]; avoid: string[];
	/** A whole borough, as its neighborhoods. One of those named by itself comes before it. */
	borough: { name: string; areas: string[] } | null;
	/** True for "near me" and the like. */
	near: boolean;
	/** Things they want there, such as a fireplace, and things they do not. */
	things: string[]; without: string[];
	/** The other words, for the mood. `no` is true after a "not". An empty word is where a phrase ends. */
	rest: { word: string; no: boolean }[];
};

const KIND: Record<Exclude<Kind, 'chess'>, RegExp> = {
	game: /\b(?:board ?games?|games?|gaming|chess|checkers|dice|puzzles?)\b/,
	library: /\blibrar(?:y|ies)\b/,
	book: /\b(?:books|book ?(?:shops?|stores?))\b/,
	cafe: /\b(?:coff?ee|cafes?|coffeehouses?|espresso|latte|cappuccino|tea)\b/,
	bar: /\b(?:bars?(?! exam)|pubs?|taverns?|beers?|wine|cocktails?|alcohol|booze|drink(?:s|ing)?(?! (?:some |a |my )?(?:coffee|tea|water)))\b/,
	museum: /\b(?:museums?|exhibits?|exhibitions?|art)\b/,
	gallery: /\b(?:galler(?:y|ies)|art)\b/,
	music: /\b(?:records|vinyls?|(?:record|music) ?(?:shops?|stores?))\b/
};
const LONG_KINDS = ['library', 'libraries', 'bookstore', 'bookstores', 'bookshop', 'bookshops', 'coffee', 'espresso', 'cappuccino', 'cocktail', 'cocktails', 'museum', 'museums', 'gallery', 'galleries', 'exhibition'];

const NOT = /^(?:no|not|nothing|nobody|none|nor|neither|never|without|less|avoid|skip|except|besides|hate|cannot|(?:do|does|did|is|are|was|were|ca|wo|would|could|should|have|has|had|ai|need)nt)$/;
/** Phrases with a "not" in them that refuse nothing. */
const IDLE = /\b(?:not (?:sure|just|only|far|too far|picky|fussy)|(?:dont|do not) (?:know|mind|care|have)|(?:cant|cannot|can not) (?:find|wait|decide|think)|no (?:matter|idea|rush|hurry|plans?|preference)|never been|why not)\b/g;
/** Phrases that refuse what follows without a "not" in them. */
const RATHER = /\b(?:(?:anything|anywhere|everything|somewhere) but|(?:instead|sick|tired) of|(?:rather|other) than)\b/g;
/** Somebody who says so wants no bar. The comma ends what is refused there. */
const SOBER = /\b(?:sober|non ?alcoholic|alcohol free)\b/g;
const NEAR = /\b(?:near ?by|near (?:me|here)|close ?by|close to (?:me|here)|around (?:me|here)|(?:within )?walking distance)\b/g;

/** Neighborhoods whose names are ordinary words. "A mission" and "a lake view" are not places, but "in the Mission" is. */
const ORDINARY = new Set(['admiral', 'carpenter', 'cascade', 'clearing', 'corona', 'excelsior', 'fishers', 'high point', 'highland', 'hillside', 'lake view', 'magnolia', 'meridian', 'mission', 'nomad', 'ocean view', 'old city', 'old town', 'palms', 'poplar', 'riverside', 'south shore', 'the flats', 'the loop', 'the port', 'utopia']);
const TO = new Set(['in', 'near', 'around', 'at', 'by', 'to', 'from', 'within', 'into']);

/** "Not in Harlem" and "I don't want to go to Harlem" refuse Harlem. "Not a cafe in Harlem" does not. */
const GO = new Set([...TO, 'the', 'want', 'wanna', 'like', 'go', 'going', 'be', 'stay', 'too', 'anywhere', 'somewhere']);

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/(?<=\p{L})['’](?=\p{L})/gu, '').replace(/\bst\b\.?/g, 'saint');
const split = (s: string) => plain(s).match(/[\p{L}\p{N}]+|[.,;:!?()\n]/gu) ?? [];
const isWord = (s: string | undefined): s is string => !!s && /[\p{L}\p{N}]/u.test(s);

/** Whether `typed` is `real` with two neighbors swapped, or one letter missing or extra. A changed letter often makes another word ("lonely", "lovely"), so it is not forgiven. */
export function slip(typed: string, real: string): boolean {
	const a = typed.length, b = real.length;
	if (typed[0] !== real[0] || a < 5 || Math.abs(a - b) > 1 || (a !== b && Math.min(a, b) < 6)) return false;
	let i = 0;
	while (i < a && typed[i] === real[i]) i++;
	if (a < b) return typed.slice(i) === real.slice(i + 1);
	if (a > b) return typed.slice(i + 1) === real.slice(i);
	return i < a - 1 && typed[i] === real[i + 1] && typed[i + 1] === real[i] && typed.slice(i + 2) === real.slice(i + 2);
}
/** The known word a typo was meant to be, when there is only one. */
export function meant(typed: string, known: Iterable<string>): string {
	let found = '';
	for (const k of known) if (slip(typed, k)) { if (found) return typed; found = k; }
	return found || typed;
}

export function ask(text: string, areas: Area[] = []): Asked {
	const all = split(plain(text).replace(IDLE, ' ').replace(SOBER, ' without alcohol , ').replace(RATHER, ' without ').replace(NEAR, (m) => ` ${m.replaceAll(' ', '')}zz `));
	const names = areas.map((area) => ({ area, parts: split(area[0]).filter(isWord) })), boroughs = new Set(areas.flatMap((a) => a[3] ?? []));
	const found: Asked = { kinds: [], refused: [], areas: [], avoid: [], borough: null, near: false, things: [], without: [], rest: [] };
	const stop = () => { if (found.rest.at(-1)?.word) found.rest.push({ word: '', no: false }); };
	/** `no` is true after a "not", and `whole` while nothing but going somewhere has been refused yet. */
	let no = false, whole = false;
	for (let i = 0; i < all.length; i++) {
		const word = all[i];
		if (!isWord(word) || word === 'but') { no = false; stop(); continue; }
		if (NOT.test(word)) { no = whole = true; stop(); continue; }
		if (word.endsWith('zz')) { found.near ||= !(no && whole); stop(); continue; }
		let best: (typeof names)[number] | undefined;
		for (const n of names) {
			if (n.parts.length <= (best?.parts.length ?? 0) || !n.parts.every((p, k) => all[i + k] === p || (p.length > 6 && isWord(all[i + k]) && slip(all[i + k], p)))) continue;
			const before = all[i - 1] === 'the' ? all[i - 2] : all[i - 1];
			if (ORDINARY.has(n.parts.join(' ')) && !TO.has(before) && (isWord(before) || isWord(all[i + n.parts.length]))) continue;
			best = n;
		}
		if (best) {
			if (no && whole) found.avoid.push(best.area[0]);
			else if (!found.areas.includes(best.area)) found.areas.push(best.area);
			i += best.parts.length - 1;
			stop();
			continue;
		}
		const borough = [...boroughs].find((b) => split(b).filter((p) => p !== 'the').every((p, k) => all[i + k] === p));
		if (borough) {
			const its = areas.filter((a) => a[3] === borough).map((a) => a[0]);
			if (no && whole) found.avoid.push(...its);
			else found.borough = { name: borough, areas: its };
			if (borough.includes(' ') && !borough.startsWith('The ')) i++;
			stop();
			continue;
		}
		if (!GO.has(word)) whole = false;
		found.rest.push({ word: meant(word, LONG_KINDS), no });
	}
	if (found.areas.length) found.borough = null;
	const said = (no: boolean) => found.rest.map((r) => (r.word && r.no === no ? r.word : '|')).join(' ');
	const yes = said(false), nope = said(true);
	for (const k of Object.keys(KIND) as (keyof typeof KIND)[]) {
		if (KIND[k].test(nope)) found.refused.push(k);
		else if (KIND[k].test(yes)) found.kinds.push(k);
	}
	found.without = wished(nope);
	found.things = wished(yes).filter((k) => !found.without.includes(k));
	return found;
}
