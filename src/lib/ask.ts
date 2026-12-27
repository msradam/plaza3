import type { Area, Kind } from './data.ts';
import { WISHES, wished } from './things.ts';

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
	game: /\b(?:board ?games?|games?(?! of pool)|gaming|chess|checkers|dice|puzzles?)\b/,
	library: /\blibrar(?:y|ies)\b/,
	book: /\b(?:books|book ?(?:shops?|stores?))\b/,
	cafe: /\b(?:coff?ee(?:shops?|houses?)?|cafes?|espresso|latte|cappuccino|tea)\b/,
	bar: /\b(?:bars?(?! exam)|pubs?|taverns?|beers?|wine|cocktails?|alcohol|booze|drink(?:s|ing)?(?! (?:some |a |my )?(?:coffee|tea|water)))\b/,
	museum: /\b(?:museums?|exhibits?|exhibitions?|art)\b/,
	gallery: /\b(?:galler(?:y|ies)|art)\b/,
	music: /\b(?:records|vinyls?|(?:record|music) ?(?:shops?|stores?))\b/
};
const LONG_KINDS = ['library', 'libraries', 'bookstore', 'bookstores', 'bookshop', 'bookshops', 'coffee', 'espresso', 'cappuccino', 'cocktail', 'cocktails', 'museum', 'museums', 'gallery', 'galleries', 'exhibition'];

const NOT = /^(?:no|not|dnt|nowhere|nothing|nobody|none|nor|neither|never|without|less|avoid|skip|except|besides|hate|cannot|(?:do|does|did|is|are|was|were|ca|wo|would|could|should|have|has|had|ai|need)nt)$/;
/** Phrases with a "not" in them that refuse nothing. */
const IDLE = /\b(?:not (?:sure|just|only|far|too far|picky|fussy)|(?:dont|do not) (?:know|mind|care|have)|(?:cant|cannot|can not) (?:find|wait|decide|think)|no (?:matter|idea|rush|hurry|plans?|preference)|never been(?! (?:an?|much|into|big)\b)|nowhere (?:to|else)|why not|(?:wouldnt|would not|wont) (?:mind|say no)|not from (?:here|around here|town|the area)|(?<!\bi )(?:are|is|do|does|did|was|were|ca|wo|would|could|should|have|has)nt (?:there|you(?! dare)|we|they|i|it)|(?:havent|have not|hasnt) (?:been|seen|visited|tried|had(?! (?:\w+ )?luck)|gone)|nothing (?:too )?(?:fancy|special|serious|crazy|big)|(?:my|our) (?:\w+ )?\w+ (?:just |recently )?(?:died|passed away)|(?:miss|lost) (?:my|our) (?:cat|dog|kitten|puppy))\b/g;
/** Phrases that refuse what follows without a "not" in them. */
const RATHER = /\b(?:(?:anything|anywhere|everything|somewhere) but|(?:instead|sick|tired) of|(?:rather|other) than|(?:allergic to|(?:afraid|scared|terrified|frightened) of)(?= (?:the |my |any |big )?(?:cat|dog|kitt|pup)))\b/g;
/** Somebody who says so wants no bar. The comma ends what is refused there. */
const SOBER = /\b(?:sober|non ?alcoholic|alcohol free|(?:quit|quitting|stopped|gave up|given up|giving up) (?:drinking|alcohol|booze|beer|wine))\b/g;
/** Changing their mind halfway, as people do out loud. What comes after it counts, and so does what came before if they do not say it again. */
const INSTEAD = /\b(?:(?:no|nah|nope) (?:wait(?! (?:times?|lists?|staff))|sorry|(?:actually )?i mean(?! it))|wait no|(?:actually no|no actually)(?= (?:an?|the|not|in|i|lets|make|maybe)\b)|never ?mind(?! (?:the|about|if|that|how|what)\b)|scratch that|on second thoughts?|make (?:that|it) (?=an?\b)|i mean(?! it))\b/g;
const NEAR = /\b(?:near ?by|near (?:me|here)|close ?by|close to (?:me|here)|around (?:me|here)|(?:within )?walking distance)\b/g;

/** Stands in for all of those, and is no word anybody types. */
const HERE = 'zznearzz';

/** Neighborhoods whose names are ordinary words. "A mission" and "a lake view" are not places, but "in the Mission" is. */
const ORDINARY = new Set(['admiral', 'carpenter', 'cascade', 'clearing', 'corona', 'excelsior', 'fishers', 'high point', 'highland', 'hillside', 'lake view', 'loop', 'magnolia', 'marina', 'meridian', 'mission', 'nomad', 'ocean view', 'old city', 'old town', 'palms', 'poplar', 'riverside', 'south shore', 'sunset', 'the flats', 'the loop', 'the port', 'utopia']);
const TO = new Set(['in', 'near', 'around', 'at', 'by', 'to', 'from', 'within', 'into']);

/** "Not in Harlem" and "I don't want to go to Harlem" refuse Harlem. "Not a cafe in Harlem" does not. */
const GO = new Set([...TO, 'the', 'want', 'wanna', 'like', 'go', 'going', 'be', 'stay', 'too', 'anywhere', 'somewhere', 'or']);

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/(?<=\p{L})['’](?=\p{L})/gu, '').replace(/\bw\/o\b/g, 'without').replace(/\bw\/ ?/g, 'with ').replace(/(?<=\p{L}) ?\/ ?(?=\p{L})/gu, ' or ').replace(/\p{Extended_Pictographic}/gu, ' . ').replace(/\bst\b\.?/g, 'saint');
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

/** Whether they said something plain enough to go by without a mood. */
export const plainly = ({ kinds, refused, areas, avoid, borough, near, things, without }: Asked): boolean => near || !!borough || [kinds, refused, areas, avoid, things, without].some((x) => x.length);

/** What follows a comma when a refusal goes on: "no cafes, bars or museums", "not a cafe, a bar, or a library". "Not a cafe, a library" asks for a library, and so does "not a cafe, a library or a bookstore". */
const ITEM = "(?!(?:somewhere|something|anywhere|anything|maybe|perhaps|just|even|want|wanna|need|give|show|find|i|its|please|but|in|at|near|with|for|to)\\b)[^ ,]+(?: [^ ,]+)?", BARE = `(?!(?:an?|the|any|some)\\b)${ITEM}`;
const GOES_ON = new RegExp(`^(?:${BARE}(?: , ${BARE})*(?: ,)? |${ITEM}(?: , ${ITEM})* , )?n?or ${ITEM}`);
const goesOn = (after: string[]) => { const end = after.findIndex((w) => (w !== ',' && !isWord(w)) || w === 'but' || (w !== 'nor' && NOT.test(w))); return GOES_ON.test(after.slice(0, end < 0 ? undefined : end).join(' ')); };

/** What a refusal is about: a kind of place or a thing in it. */
const KINDS = Object.values(KIND).map((k) => k.source).join('|');
const OBJECT = new RegExp(`^(?:(?:wine|beer|cocktails?|sports|dive|art|(?:board ?)?games?|coffee|tea|books?|records?|music|jazz|comics?|cats?|dogs?|karaoke|piano) (?:bars?|cafes?|shops?|stores?|houses?|museums?|galler(?:y|ies)|clubs?|rooms?)\\b|${KINDS}|${WISHES})`), A_KIND = new RegExp(`^(?:${KINDS})`), LISTED = new RegExp(`^(?:(?:${KINDS}) )+n?or\\b`);
/** A refusal ends once it has said what it is about, unless one of these comes next: "no bars or cafes", "not a bar that is loud", "no cafes bars or museums". */
const GOES = new Set(['or', 'nor', 'with', 'that', 'which', 'because', 'cuz', 'too', 'person', 'people', 'guy', 'girl', 'gal', 'fan', 'lover', 'type']);
const stillNo = (after: string[]) => !isWord(after[0]) || GOES.has(after[0]) || (after[0] === 'and' && !/^(?:an?|the|some|i|want|need)$/.test(after[1] ?? '')) || LISTED.test(after.join(' '));
/** These end one anywhere, and these once it has said something: "I do not speak good English want coffee". */
const ENDS = new Set(['just', 'only', 'maybe', 'perhaps', 'pls', 'plz', 'please', 'thanks', 'though', 'so']), ASKS = new Set(['want', 'wanna', 'need', 'id', 'give', 'show', 'find', 'lets', 'looking', 'with']);
const SOFT = new Set(['a', 'an', 'any', 'the', 'to', 'i', 'im', 'really', 'even', 'actually', 'think', 'know', 'feel', 'feeling', 'like', 'ever', 'in', 'at', 'for', 'of', 'mood', 'go', 'going', 'want', 'wanna', 'need', 'looking', 'me', 'give', 'show', 'find', 'be', 'place', 'places', 'somewhere', 'anywhere', 'spot', 'you', 'dare']);
const DEGREE = new Set(['too', 'very', 'so', 'super', 'overly', 'really', 'that']);

/** "Not a loud bar" and "no art museums" refuse some bars and museums, not all of them. */
const LIKE = `(?!${KINDS}|(?:or|and|for|with|of|to|in|at|near|by|from|that|which|is|are|be|want|like|need)\\b)[^ |]+`;
const SOME = new RegExp(`\\bart museums?\\b|(\\ban? (?:${LIKE} ){1,2}|\\b(?:loud|noisy|crowded|packed|busy|fancy|posh|expensive|pricey|sports?|dive|chain|hotel|touristy?|trendy|smoky|dark|big|huge|small|tiny|science|history|childrens|kids) )(?:${KINDS})(?! (?:person|people|guy|girl|gal|fan|lover|type|or|nor)\\b)`, 'g');
/** "A bookshop with a cafe inside" is a bookshop. */
const INSIDE = new RegExp(`((?:${KINDS})[^|]*? with an? (?:[^ |]+ )?)(?:cafe|coffee ?shop|bar|library|gallery|bookshop|bookstore)\\b`, 'g');

/** A place they named with a capital letter that is not a neighborhood here, so that the card can say so. */
export function unknown(text: string, { areas, avoid, borough }: Asked, city: string): string {
	if (areas.length || avoid.length || borough || text === text.toUpperCase()) return '';
	const name = /\b(?:in|near|around|(?<!\b(?:books?|something|anything|music|records?|poems?|art|painted|written) )by|at|next to|close to) (?:the )?(\p{Lu}[\p{L}'’-]*(?: \p{Lu}[\p{L}'’-]*)*)/u.exec(text)?.[1] ?? '';
	return /^(?:|I|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day.*|January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Fall|Autumn|Winter|English|Spanish|French|Chinese|NYC|SF|LA|DTLA|Philly|Town)$/.test(name) || plain(city).includes(plain(name)) ? '' : name;
}

export function ask(text: string, areas: Area[] = []): Asked {
	const parts = plain(text).replace(/\bbk\b/g, 'brooklyn').split(INSTEAD).filter((x) => x.trim());
	return parts.map((x) => read(x, areas)).reduce((was, now) => {
		const kind = now.kinds.length || now.refused.length ? now : was, thing = now.things.length || now.without.length ? now : was, where = now.areas.length || now.avoid.length || now.borough || now.near ? now : was;
		return { kinds: kind.kinds, refused: kind.refused, areas: where.areas, avoid: where.avoid, borough: where.borough, near: where.near, things: thing.things, without: thing.without, rest: [...was.rest, { word: '', no: false }, ...now.rest] };
	}, read('', []));
}
/** Reads one go at it. */
function read(text: string, areas: Area[]): Asked {
	const all = split(plain(text).replace(IDLE, ' ').replace(SOBER, ' without alcohol , ').replace(RATHER, ' without ').replace(NEAR, ` ${HERE} `));
	const names = areas.flatMap((area) => [area[0], ...(area[4] ?? [])].map((name) => ({ area, parts: split(name).filter(isWord) }))), boroughs = new Set(areas.flatMap((a) => a[3] || []));
	const found: Asked = { kinds: [], refused: [], areas: [], avoid: [], borough: null, near: false, things: [], without: [], rest: [] };
	const stop = () => { if (found.rest.at(-1)?.word) found.rest.push({ word: '', no: false }); };
	/** `no` is true after a "not", and `whole` while nothing but going somewhere has been refused yet. */
	let no = false, whole = false;
	/** Whether a refusal has said anything yet, and whether that was a thing. The word that "not too" is about, and the end of the last thing refused. */
	let past = false, thing = false, degree = -1, last = -1;
	const fixed = all.map((w) => meant(w, LONG_KINDS)), after = (i: number) => fixed.slice(i + 1);
	const end = () => { no = false; stop(); };
	for (let i = 0; i < all.length; i++) {
		const word = all[i];
		if (no && word === ',' && goesOn(all.slice(i + 1)) && !(thing && A_KIND.test(after(i).join(' ')))) { stop(); continue; }
		if (!isWord(word) || word === 'but') { no = false; stop(); continue; }
		if (NOT.test(word)) { no = whole = true; past = thing = false; degree = DEGREE.has(all[i + 1]) && !/^(?:an?|the|into|in|like|want)$/.test(all[i + 2] ?? '') ? i + 2 : -1; stop(); continue; }
		if (word === HERE) { found.near ||= !(no && whole); stop(); continue; }
		let best: (typeof names)[number] | undefined;
		for (const n of names) {
			if (n.parts.length <= (best?.parts.length ?? 0) || !n.parts.every((p, k) => all[i + k] === p || (p.length > 6 && isWord(all[i + k]) && slip(all[i + k], p)))) continue;
			const before = all[i - 1] === 'the' ? all[i - 2] : all[i - 1];
			if (ORDINARY.has(n.parts.join(' ')) && !TO.has(before) && !(/^(?:not|without)$/.test(before) && (n.parts.length > 1 || before !== all[i - 1])) && (isWord(before) || isWord(all[i + n.parts.length]))) continue;
			best = n;
		}
		if (best) {
			if (no && whole) found.avoid.push(best.area[0]);
			else if (!found.areas.includes(best.area)) found.areas.push(best.area);
			i += best.parts.length - 1;
			stop();
			if (no && !stillNo(after(i))) end();
			continue;
		}
		const borough = [...boroughs].find((b) => split(b).filter((p) => p !== 'the').every((p, k) => all[i + k] === p));
		if (borough) {
			const its = areas.filter((a) => a[3] === borough).map((a) => a[0]);
			if (no && whole) found.avoid.push(...its);
			else found.borough = { name: borough, areas: its };
			if (borough.includes(' ') && !borough.startsWith('The ')) i++;
			stop();
			if (no && !stillNo(after(i))) end();
			continue;
		}
		if (no && i !== degree && i !== degree - 1) {
			const was = all[i - 1], noun = /^(?:an?|the)$/.test(word) && past && !/^(?:of|in|at|to|for|like|with|on|into|me)$/.test(was) && all.slice(0, i).findLast((w) => NOT.test(w)) === 'no';
			if (ENDS.has(word) || noun || (ASKS.has(word) && past && !(word === 'with' && (i - 1 === last || /^(?:one|ones|place|places|somewhere|anywhere|nowhere|spot|luck|up|happy|done|bother|deal)$/.test(was))))) end();
		}
		if (!GO.has(word)) whole = false;
		const object = no ? OBJECT.exec(fixed.slice(i).join(' '))?.[0].split(' ') : undefined;
		for (const w of object ?? [fixed[i]]) found.rest.push({ word: w, no });
		if (object) {
			last = i += object.length - 1;
			past = true;
			thing = !A_KIND.test(object.join(' '));
			if (!stillNo(after(i)) || (thing && after(i)[0] === 'with')) end();
		} else if (no) {
			past ||= !SOFT.has(word);
			if (i === degree) { if (/^(?:or|and)$/.test(all[i + 1] ?? '')) degree = i + 2; else if (isWord(all[i + 1])) end(); }
		}
	}
	if (found.areas.length) found.borough = null;
	// A game cafe is one kind of place, and so is an art gallery.
	const said = (no: boolean, less = /^$/g) => found.rest.map((r) => (r.word && r.no === no ? r.word : '|')).join(' ').replace(/\b(games?) (?:cafes?|bars?)\b/g, '$1').replace(less, '$1').replace(/\bart (?=galler|museum)/g, '');
	const yes = said(false).replace(INSIDE, '$1'), nope = said(true, SOME);
	for (const k of Object.keys(KIND) as (keyof typeof KIND)[]) {
		if (KIND[k].test(nope)) found.refused.push(k);
		else if (KIND[k].test(yes)) found.kinds.push(k);
	}
	found.without = wished(nope);
	found.things = wished(yes).filter((k) => !found.without.includes(k));
	return found;
}
