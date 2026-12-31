// Loaded with the first card, since the first page has no use for it.
import type { Kind } from './data.ts';
import { MOMENTS } from './moments.ts';
import { called } from './things.ts';
import { either, inside, MANY, ONE, the, type Dealt, type Step, type Want, moodless } from './ui.ts';

/** How a place was picked, in counts, one step to a line: "1,680 places in New York. 912 open long enough. One drawn." */
export function how({ steps, rested, unmet }: Pick<Dealt, 'steps' | 'rested' | 'unmet'>, city: string, { mood, areas = [] }: Pick<Want, 'mood' | 'areas'> = {}): string {
	const there = areas.map((a) => the(a[0])).join(' or '), off = (n: number) => `${n === 0.5 ? 'half a mile' : n === 1 ? 'a mile' : `${n} miles`}${there && ` of ${there}`}`;
	const says: Record<Step['what'], (as: never, n: number) => string> = {
		all: () => `places in ${city}`, open: () => 'open long enough', shop: () => 'after leaving out corner shops', no: () => 'after leaving out what you said no to', borough: (b: string) => inside(b), walk: () => 'with time left after the walk',
		dry: () => 'after leaving out bars, since it is before 5 pm', chair: (sure: number) => (sure ? 'with wheelchair access' : 'after leaving out those without wheelchair access'), kind: (k: string) => `after keeping to ${either(k.split(',').map((x) => MANY[x as Kind]))}`, games: () => 'with games to play',
		things: (all: number) => `with ${all ? '' : 'some of '}what you asked for`, fresh: () => 'you have not seen yet', again: () => 'apart from the one you just saw', near: (n: number) => `within ${off(n)}`, long: () => 'after keeping to those open for 90 minutes or more', mood: () => `that may be good ${mood ? MOMENTS[mood].good : ''}`,
		inside: (i: number) => (i ? `within ${off(0.4)}` : `in ${there}`), nearest: () => 'that is the nearest', best: () => 'that suit it best', drawn: (k: Kind, n: number) => `of them ${n === 1 ? ONE[k] : MANY[k]}, after drawing a kind at random`, branch: () => 'with another name than the last one'
	};
	const sat = rested && `${MANY[rested][0].toUpperCase()}${MANY[rested].slice(1)} sat this one out, after two in a row`;
	return `${[...steps.map(({ what, n, as }) => `${n.toLocaleString('en-US')} ${says[what](as as never, n)}`), sat, unmet && `${unmet.toLocaleString('en-US')} not dealt on this device before`, 'One drawn'].filter(Boolean).join('.\n')}.`;
}
/** A straight line is walked at about 20 minutes a mile. Past a mile and a half, which is half an hour, few would call it a walk, so only the miles are said. */
const PACE = 20, STROLL = 1.5;
/** How far a card's place is from where deals start, with the walk when it is one: "0.4 miles from you, about 8 minutes on foot". `from` is "you", or "the middle of NoHo". */
export function farFrom(far: number, from = 'you'): string {
	return far < 0.05 ? `Right ${from === 'you' ? 'by you' : `in ${from}`}` : [`${far.toFixed(1)} miles from ${from}`, onFoot(far)].filter(Boolean).join(', ');
}
/** The walk alone, going by the miles as the card says them. Empty when it is no walk, or no distance. */
export function onFoot(far: number): string {
	const n = Number(far.toFixed(1));
	return n >= 0.1 && n <= STROLL ? `about ${Math.round(n * PACE)} minutes on foot` : '';
}
/** Sights so large that a mile from the middle can still be inside them. */
const BIG = new Set(['Central Park', 'Prospect Park', 'Griffith Park', 'Golden Gate Park', 'Discovery Park', 'FDR Park', 'Venice Beach', 'The Walk of Fame', 'The Magnificent Mile', 'Navy Pier']);
/** Why this place, naming only what had a part in choosing it. Empty when nothing they said did. */
export function reason({ place, kind, mood, area, far, missing, spent, things, lacking, nowhere, barred, gone, spurned, able }: Dealt, { kinds = [], refused = [], borough, mood: felt, city, has, rough }: Pick<Want, 'kinds' | 'refused' | 'borough' | 'mood'> & { city: string; /** The device only knew roughly where they are, so a distance would be made up. */ rough?: boolean; /** The kinds this city has at all. */ has: Set<Kind> }): string {
	const by = area ? `near ${the(area)}` : far !== undefined ? 'near you' : borough ? inside(borough.name) : 'right now';
	const where = far === undefined ? (borough ? inside(borough.name) : '') : area && far <= (BIG.has(area) ? 2 : 1) ? place.area === area ? inside(area) : `near ${the(area)}` : rough && !area ? (far < 2 ? 'near you' : `about ${Math.round(far)} miles from you`) : far < 0.1 ? 'right by you' : `${far.toFixed(1)} miles from ${area ? the(area) : 'you'}`;
	const none = missing.filter((k) => !has.has(k)), shut = missing.filter((k) => has.has(k)), names = (some: Kind[]) => either(some.map((k) => MANY[k]));
	const no = kinds.length ? `no ${names(kinds)}` : 'nowhere', wanted = (some: string[]) => called(some).replace('dogs being welcome', 'a welcome for dogs'), both = wanted([...things, ...lacking]);
	const short = gone ? `You have seen the ${kinds.length ? names(kinds) : 'places'} with ${both} open ${by}.`
		: barred ? `Before 5 pm we only know of bars with ${wanted(nowhere)}${by === 'right now' ? '' : ` ${by}`}. Ask for a bar if that is fine.`
			: nowhere.length ? `We found ${no} with ${wanted(nowhere)} open ${by}${spurned ? ', apart from what you said no to' : ''}.` : `We found ${no} open ${by} with ${both} together.`;
	// One nearby may be open and known to have no way in, so it is never said that there is none at all.
	const bare = missing.length > 0 && lacking.includes('chair'), ramps = able ? ' with wheelchair access' : '';
	const sorry = [none.length && `We have no ${names(none)} in ${city}.`, shut.length && (spent ? `You have seen the ${names(shut)}${ramps} open ${by}.` : `We found no ${names(shut)}${bare ? ', or anywhere else, with wheelchair access' : ramps} open ${by}.`), lacking.length && !missing.length && short, bare && (spent || !shut.length) && `We found nowhere with wheelchair access open ${by}.`];
	const what = kind ? (things.includes('comics') ? 'a comic shop' : things.includes('brew') ? 'a brewery' : ONE[place.kind]) : missing.length ? `Here is ${ONE[place.kind]}` : refused.length ? `Not ${either(refused.map((k) => ONE[k]))}` : where ? ONE[place.kind] : '';
	// They named a kind and a mood, and we have no moods for the ones that are open.
	const dark = !mood && felt && kind && moodless(place.kind) && !things.length && !lacking.length ? `We cannot tell which ${MANY[place.kind]} suit a mood.` : '';
	const guess = mood && felt ? `${what ? 'Maybe good' : 'Something that may be good'} ${MOMENTS[felt].good}.` : '';
	const main = [what, where].filter(Boolean).join(what.startsWith('Not') && where ? ', ' : ' ');
	// A rooftop does for a patio, and it is people who mentioned it.
	const seen = things.map((k) => (k === 'yard' && !place.out && !place.has?.includes(k) ? 'roof' : k)).filter((k) => place.has?.includes(k)), onMap = things.filter((k) => k !== 'games' && k !== 'comics' && k !== 'brew' && !(k === 'free' && place.fee !== 'no') && !place.has?.includes(k) && !(k === 'yard' && !place.out));
	const there = [things.includes('free') && place.kind === 'library' && 'Anybody can walk into a library for free.', seen.length && `People have mentioned ${called(seen)}.`, onMap.length && `The map lists ${called(onMap.map((k) => (k === 'yard' ? 'out' : k)))}.`];
	return [...sorry, main && `${main[0].toUpperCase()}${main.slice(1)}${missing.length ? ' instead' : ''}.`, ...there, guess, dark].filter(Boolean).join(' ');
}
