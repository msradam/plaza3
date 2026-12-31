import type { Place } from './data.ts';
import { dated, doors } from './opening.ts';

const TYPE: Record<string, string> = { n: 'node', w: 'way', r: 'relation' };
/** The page of a place's own entry on OpenStreetMap. An id is the first letter of the entry's type and its number there, as scripts/places.py writes it: "n1853451181". Null for anything else. */
export const entry = (id: string): string | null => {
	const [, type, n] = /^([nwr])([1-9]\d*)$/.exec(id) ?? [];
	return type ? `https://www.openstreetmap.org/${TYPE[type]}/${n}` : null;
};
/** A chess table with no name on the map gets one from us. */
const unnamed = (p: Place) => p.kind === 'chess' && /^Outdoor chess tables?$/.test(p.name);
/** What on a place's page is copied from the tags of its entry, in the order the page says it. */
export const copied = (p: Place): string[] => [
	!unnamed(p) && 'its name', 'what kind of place it is', p.street && 'its street address', p.hours && 'its hours', p.happy && 'its happy hours', p.since && 'the year it opened',
	p.age && 'the youngest age it lets in', p.fee && (p.fee === 'yes' ? 'that entry costs money' : 'that entry is free'), p.floor && (p.floor > 0 ? 'that it is upstairs' : 'that it is downstairs'),
	p.chair && 'whether a wheelchair can get in', p.out && 'seats outside', p.wifi && 'wifi', p.food && 'its food', p.site && 'its website'
].filter((x): x is string => !!x);
/** What on the page is our reading or our guess, in sentences. `line` and `head` are the words the page has under the hours, so that only words on the page are explained. */
export function guessed(p: Place, now: Date, line: string, head: string): string[] {
	const old = dated(p, now) && `The map shows no check of those hours in two years, so we say how old they are${doors(p, now).says.startsWith('Probably') ? ' and “probably”' : ''}.`;
	return [
		unnamed(p) && 'The name is ours, because the map gives it none.',
		p.hours && 'What we say about its hours, such as “Open now”, is how we read the hours on the map.', old,
		line.startsWith('Tonight') && '“Tonight is its late night” is worked out from those hours: today it closes an hour or more later than on any other day.',
		head.startsWith('May be 21') && '“May be 21 and over” is a guess, because the map does not say.',
		head.includes('may cost money') && '“Entry may cost money” is a guess, because the map does not say.',
		p.kind !== 'chess' && `When we suggest it for a mood, that is a guess from public reviews written in 2021 or before.${p.has ? ' “People have mentioned” is from those reviews too.' : ''}`
	].filter((x): x is string => !!x);
}
