// Loaded with the first card, since the first page has no use for it.
import type { Kind } from './data.ts';
import { MOMENTS } from './moments.ts';
import { either, inside, MANY, ONE, the, type Dealt, type Step, type Want } from './ui.ts';

/** How a place was picked, in counts: "1,680 places in New York. 912 open long enough. One drawn." */
export function how({ steps }: Pick<Dealt, 'steps'>, city: string, { mood, areas = [] }: Pick<Want, 'mood' | 'areas'> = {}): string {
	const there = areas.map((a) => the(a[0])).join(' or '), off = (n: number) => `${n === 0.5 ? 'half a mile' : n === 1 ? 'a mile' : `${n} miles`}${there && ` of ${there}`}`;
	const says: Record<Step['what'], (as: never, n: number) => string> = {
		all: () => `places in ${city}`, open: () => 'open long enough', shop: () => 'after leaving out corner shops', no: () => 'after leaving out what you said no to', borough: (b: string) => inside(b), walk: () => 'with time left after the walk',
		dry: () => 'after leaving out bars, since it is before 5 pm', chair: (sure: number) => (sure ? 'with wheelchair access' : 'after leaving out those without wheelchair access'), kind: (k: string) => `after keeping to ${either(k.split(',').map((x) => MANY[x as Kind]))}`, games: () => 'with games to play',
		things: (all: number) => `with ${all ? '' : 'some of '}what you asked for`, fresh: () => 'you have not seen yet', again: () => 'apart from the one you just saw', near: (n: number) => `within ${off(n)}`, long: () => 'after keeping to those open for 90 minutes or more', mood: () => `that may be good ${mood ? MOMENTS[mood].good : ''}`,
		inside: (i: number) => (i ? `within ${off(0.4)}` : `in ${there}`), nearest: () => 'that is the nearest', best: () => 'that suit it best', drawn: (k: Kind, n: number) => `of them ${n === 1 ? ONE[k] : MANY[k]}, after drawing a kind at random`, branch: () => 'with another name than the last one'
	};
	return `${steps.map(({ what, n, as }) => `${n.toLocaleString('en-US')} ${says[what](as as never, n)}`).join('. ')}. One drawn.`;
}
