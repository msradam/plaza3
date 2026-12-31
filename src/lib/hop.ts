// Loaded when somebody rolls a hop: up to three places in a row, each a short walk from the last. Every stop is dealt by the dealer itself, so its rules hold at each one.
import { CITY } from './city.ts';
import type { Place } from './data.ts';
import { hood, how, proof, writeRoll, type Draw } from './how.ts';
import { deal, miles, seeded, type Dealt, type Plan, type Want } from './ui.ts';

/** One walk through the stops of a hop in order: from the first to the last, by way of those between. Nobody's own whereabouts are in it. */
export const route = (stops: [number, number][]) => { const [from, ...by] = stops.map(([lng, lat]) => `${lat},${lng}`); return `https://www.google.com/maps/dir/?api=1&origin=${from}&destination=${by.pop()}${by.length ? `&waypoints=${by.join('%7C')}` : ''}&travelmode=walking`; };

/** The farthest the next stop may be from the last, in miles in a straight line. At the pace the cards use, that is about ten minutes on foot. */
export const REACH = 0.5;
/** The minutes we suppose somebody stays at a stop, and the minutes we allow for getting to the next one. */
export const STAY = 45, BETWEEN = 10;
/** Stops are close together, so two of them can have the same statue or fountain close by. Once a stop is about a sight, no later stop is. */
const SIGHTS = ['near-1', 'near-2'];
export type Stop = {
	found: Dealt;
	/** When they would get there, in minutes from 1970. The dealer was asked about this very minute. */
	minute: number;
	/** Miles from the stop before, in a straight line. */
	far?: number;
	/** How it was picked, in counts from the dealer. */
	says: string;
};
/** What no code carries: where the visitor is, the places this device was dealt before, and the mood they chose with the places in the order they suit it. A hop that went by any of these lasts as long as the page. */
export type Own = Pick<Want, 'from' | 'seen' | 'mood' | 'order'>;

/**
 * The same hop for the same seed, minute and start, wherever it is run. Stop one is dealt as any card is. Each next stop is dealt from the places within reach of the last one,
 * at the minute somebody would get there, and of a kind the hop has not had. A bar ends a hop, so one is dealt only when nothing else fits, or as the third stop.
 * Fewer than three stops come back when nothing fits, and none when nothing is open. A chosen mood is given to the dealer at every stop, which goes by it where it can, as it does for a card. The order has no part without one.
 */
export function hop(places: Iterable<Place>, { seed, minute, start }: Draw, { from, seen, mood, order }: Own = {}): Stop[] {
	const list = [...places], areas = hood(list, start), stops: Stop[] = [];
	// Arrivals fall on a five, so the time on the screen is the time the hours were checked for.
	for (let at = minute; stops.length < 3; at = Math.ceil((at + STAY + BETWEEN) / 5) * 5, seed = (seeded(seed)() * 2 ** 32) >>> 0) {
		const last = stops.at(-1)?.found.place, had = stops.map((s) => s.found.place.kind), gone = stops.map((s) => s.found.place.id);
		const near = last ? list.filter((p) => !gone.includes(p.id) && miles(last.at, p.at) <= REACH) : list;
		const turn = (bar: boolean) => deal(near, new Date(at * 60_000), { ...(!last && { areas, from }), seen, ...(mood && { mood, order }), tried: stops.flatMap((s) => (s.found.name.startsWith('near-') ? SIGHTS : [s.found.name])), refused: [...had, ...(bar ? [] : ['bar' as const])], random: seeded(seed) });
		const dry = stops.length < 2 ? turn(false) : null, found = dry ?? turn(true);
		if (!found) break;
		const left = [had.length && 'the kinds this hop has had', dry && 'bars, which come last'].filter(Boolean).join(' and ');
		const says = last ? how(found, `half a mile of ${last.name}`, { mood }).replace(' in ', ' within ').replace(/^1 places/, '1 place') : how(found, CITY.name, { mood, areas });
		stops.push({ found, minute: at, ...(last && { far: miles(last.at, found.place.at) }), says: says.replace('what you said no to', left) });
		if (found.place.kind === 'bar') break;
	}
	return stops;
}

/** A new hop for this device, and what follows "#hop=" for it. A seed whose hop has a place this device was dealt before is thrown again, up to eight times, and the hop with the fewest of those stays. So it can still be dealt anywhere from its seed alone. From where the visitor is there is no such seed, and those places wait inside the deal instead. */
export function fresh(places: Iterable<Place>, start: string, { from, seen = [], mood, order }: Own = {}, now = Date.now(), seed = () => crypto.getRandomValues(new Uint32Array(1))[0]): { code: string; stops: Stop[] } {
	const list = [...places], minute = Math.floor(now / 60_000);
	let best: { met: number; code: string; stops: Stop[] } | undefined;
	for (let tries = 0; tries < 8 && best?.met !== 0; tries++) {
		const draw = { seed: seed(), minute, start: from ? '' : start }, stops = hop(list, draw, from ? { from, seen, mood, order } : { mood, order }), met = from ? 0 : stops.filter((s) => seen.includes(s.found.place.id)).length;
		if (!best || met < best.met) best = { met, code: writeRoll({ ...draw, start: from ? 'me' : start }), stops };
	}
	return best!;
}

/** What had a part in a hop that no code carries, in the words that follow "It also went by". Each is found by dealing the hop without it. With none of them, anybody can deal the hop again. */
export function also(places: Iterable<Place>, stops: Stop[], draw: Draw, { from, seen, mood, order }: Own = {}): string[] {
	const list = [...places], ids = (some: Stop[]) => some.map((s) => s.found.place.id).join(), told = (some: Stop[]) => some.map((s) => `${s.found.place.id} ${s.found.name}\n${s.says}`).join();
	// A mood can change the thing to try and the counts while the places stay, so those are looked at too.
	return [from && 'where you are', mood && told(hop(list, draw, { from, seen })) !== told(stops) && 'the mood you chose', from && ids(hop(list, draw, { from, mood, order })) !== ids(stops) && 'the places this device was dealt before'].filter((x): x is string => !!x);
}
/** The end of "How this was picked": what it takes to deal the hop again, or what else had a part in it, so that nobody can. scripts/rehop.ts takes the seed, the minute and the start. `by` is what also() found, for a page that has asked it already. */
export function again(places: Iterable<Place>, stops: Stop[], draw: Draw, own: Own = {}, by = also(places, stops, draw, own)): string {
	return by.length ? `Nobody else can run this hop again. It also went by ${by.join(', ').replace(/, ([^,]*)$/, ' and $1')}. We leave that out of any code, so this hop has none.` : `Anybody can run this hop again and get the same places and the same counts.\n${proof([...places], draw)}`;
}

/** Plans as Saved lists them, with the stops of a hop that was taken together as one group where its first one stood, in the order of the hop. A hop with one stop left is a plan like any other. */
export const hops = (plans: Plan[]): (Plan | Plan[])[] => plans.flatMap<Plan | Plan[]>((p) => {
	const all = p.hop ? plans.filter((q) => q.hop === p.hop) : [];
	return all.length < 2 ? [p] : all[0] === p ? [all.sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0))] : [];
});
