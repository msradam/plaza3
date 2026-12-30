/**
 * Plain word lists that advise a reviewer. They decide nothing. They WILL miss things: other languages, odd spellings, names in lower case,
 * and anything said sideways. A story with no hint has not been cleared.
 */
/** Why the first look held a note, for the reviewer. */
export const HELD = {
	person: 'It may point at a private person.',
	insult: 'It may insult somebody.',
	claim: 'It may accuse a person or a business.',
	sexual: 'It may be sexual.',
	ad: 'It may be an ad.',
	unsure: 'It was not clear enough to publish.'
};
const NAMED = /\b(?:named|called|name (?:is|was|’s|'s)|Mr|Mrs|Ms|Dr|my (?:friend|neighbou?r|boss|teacher|sister|brother|wife|husband|son|daughter|ex))\.? ([A-Z][\p{L}'’-]+)/u;
const PERSON = /\b(tattoos?|bald|beard|wheelchair|blind|deaf|accent|pregnant|homeless|drunk|sick|cancer|hiv|disabled|autistic|immigrant|undocumented|\w+[ -]years?[ -]old|(?:works?|worked) (?:at|for|as)|lives? (?:at|on|near|above|next door)|(?:his|her|their) (?:wife|husband|kids?|son|daughter|boyfriend|girlfriend|ex)|with (?:the )?(?:red|blue|pink|green|grey|gray|long|curly) hair)\b/i;
const NOT_NAMES = new Set(('I I’m I’d I’ve I’ll I\'m I\'d I\'ve I\'ll Sunday Monday Tuesday Wednesday Thursday Friday Saturday January February March April May June July August September October November December '
	+ 'New York City NYC Manhattan Brooklyn Queens Bronx Staten Island Harlem English Spanish French Chinese Christmas Thanksgiving Halloween TV DJ OK').split(' '));

/** What in a story may point at a private person, or null. `known` is text whose capitals are fine, such as the place's own name. */
export function person(text: string, known = ''): string | null {
	const named = NAMED.exec(text)?.[1];
	if (named) return `It may name somebody: “${named}”.`;
	const fine = new Set(known.split(/[^\p{L}'’-]+/u));
	// A capital in the middle of a sentence is usually a name.
	for (const [, word] of text.matchAll(/(?<=[\p{L}\d,;] )(\p{Lu}[\p{L}'’-]*)/gu)) if (!NOT_NAMES.has(word) && !fine.has(word)) return `It may name somebody: “${word}”.`;
	const like = PERSON.exec(text)?.[0];
	return like ? `It may describe somebody closely enough to find them: “${like}”.` : null;
}
