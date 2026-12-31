// Loaded when somebody presses for something else to try. The first page has no use for it.
import type { Place } from './data.ts';
import type { Eight } from './moments.ts';
import { pickTry } from './tries.ts';
import { late, unkind } from './ui.ts';

/** Something else to try at the same place. `shown` is what this place has had on this visit, the one on the screen last. None of those comes back until all that fits has had its turn. Then they start over, and only the one on the screen is left out. What a deal keeps from a suggestion is kept from this one too: the patio on a January night, and a sight too far to walk to late. */
export function another(place: Place, now: Date, mood: Eight | null, shown: string[], r = Math.random()): { name: string; shown: string[] } {
	const out = [...unkind(now), ...(late(place, now) ? ['near-1', 'near-2'] : [])], pick = (not: string[]) => pickTry(place, r, mood, [], [...out, ...not]);
	const name = pick(shown), on = shown.slice(-1);
	return shown.includes(name) ? { name: pick(on), shown: [...on, pick(on)] } : { name, shown: [...shown, name] };
}
