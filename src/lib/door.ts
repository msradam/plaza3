// Loaded when somebody presses for something else to try, or for where to go if the door is shut. The first page has no use for it.
import { CITY, ROOT } from './city.ts';
import type { Place } from './data.ts';
import type { Eight } from './moments.ts';
import { dated } from './opening.ts';
import { holds } from './things.ts';
import { pickTry } from './tries.ts';
import { deal, late, LEFT, miles, unkind, type Want } from './ui.ts';

/** Something else to try at the same place. `shown` is what this place has had on this visit, the one on the screen last. None of those comes back until all that fits has had its turn. Then they start over, and only the one on the screen is left out. What a deal keeps from a suggestion is kept from this one too: the patio on a January night, and a sight too far to walk to late. */
export function another(place: Place, now: Date, mood: Eight | null, shown: string[], r = Math.random()): { name: string; shown: string[] } {
	const out = [...unkind(now), ...(late(place, now) ? ['near-1', 'near-2'] : [])], pick = (not: string[]) => pickTry(place, r, mood, [], [...out, ...not]);
	const name = pick(shown), on = shown.slice(-1);
	return shown.includes(name) ? { name: pick(on), shown: [...on, pick(on)] } : { name, shown: [...shown, name] };
}

/** As far as a spare may be from the first place, in miles and in a straight line. Half a mile is where a deal looks first, too. */
export const REACH = 0.5;
/** Places that are no spare for this one: itself, another branch of it, and whatever is behind the same street door. */
const same = (a: Place, b: Place): boolean => a.id === b.id || a.name === b.name || (!!a.street && a.street === b.street);
/** Every other place within reach of this one, the nearest first. */
export const around = (places: Iterable<Place>, first: Place): { place: Place; far: number }[] =>
	[...places].filter((p) => !same(p, first)).map((place) => ({ place, far: miles(first.at, place.at) })).filter((x) => x.far <= REACH).sort((a, b) => a.far - b.far);
/** How far a spare is from the first place, in the card's own words for a distance. A straight line can cross a river, so no walk is promised. */
export const apart = (far: number, name: string): string => (far < 0.05 ? `Right by ${name}` : `${far.toFixed(1)} miles from ${name} in a straight line`);
/**
 * Where to go if the door of `first` is shut: the nearest place within reach that a deal could send somebody to now, and something to try there.
 * Each one is put to the dealer by itself, from the first place's door, so every check a deal makes is made here: open for 45 minutes after the walk, no corner shop, no bar before five, and nothing they said no to.
 * Somebody who needs a way in gets one with wheelchair access, or else one not known to lack it. Hours that nobody has looked at for two years are what shuts a door in somebody's face, so a place with newer ones comes first when there is one.
 * `shut` are doors they found shut already. Null when nothing fits.
 */
export function spare(places: Iterable<Place>, first: Place, now: Date, want: Want = {}, shut: string[] = []) {
	const list = [...places], near = around(list, first).filter((x) => !shut.includes(x.place.id));
	// Whoever was sent to a bar is fine with a bar.
	const kinds = [...(want.kinds ?? []), ...(first.kind === 'bar' ? ['bar' as const] : [])];
	const open = near.flatMap(({ place, far }) => { const got = deal([place], now, { ...want, kinds, areas: [], order: undefined, from: first.at, not: [], seen: [] }); return got ? [{ place, far, name: got.name }] : []; });
	const need = !!want.things?.includes('chair'), ramp = open.filter((x) => holds(x.place, 'chair')), fit = !need ? open : ramp.length ? ramp : open.filter((x) => x.place.chair !== 'no');
	const fresh = fit.filter((x) => !dated(x.place, now)), [got] = fresh.length ? fresh : fit;
	if (!got) return null;
	const id = got.place.id, n = (some: unknown[]) => some.length.toLocaleString('en-US');
	const says = [`${n(list)} places in ${CITY.name}`, `${n(near)} others within half a mile of ${first.name} in a straight line`, `${n(open)} left after every check a deal makes, such as staying open for ${LEFT} minutes after the walk over`, need && `${n(fit)} ${ramp.length ? 'with wheelchair access' : 'after leaving out those without wheelchair access'}`, fresh.length > 0 && fresh.length < fit.length && `${n(fresh)} after leaving out hours that nobody has looked at for two years`, '1 that is the nearest'].filter(Boolean).join('.\n');
	return {
		place: id, href: `${ROOT}?go=${id}&try=${got.name}`, says: `In case the door at ${first.name} is shut.`, far: apart(got.far, first.name),
		count: { place: id, says: `${says}.`, guess: false, again: 'Nothing was drawn to pick this place, so it has no seed. Only what to try there was picked at random.' }
	};
}
