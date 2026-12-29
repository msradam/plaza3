import type { Eight } from './moments.ts';

/** What the empty box shows and then types by itself, once in each tab, and the cover each one gets. The mood is kept here so that the word list is not needed yet. A test checks it against the real reader. */
export const SHOW: [wish: string, mood: Eight][] = [['Somewhere quiet, but not lonely', 'cognitive_separation'], ['Meet someone', 'relationship_initiation']];
/** How long to wait before it starts, for each letter, and for each finished wish to stay. In milliseconds. */
const START = 1000, LETTER = 45, STAY = 1500;
/** What ends it at once. */
const ENDS = ['pointerdown', 'touchstart', 'keydown', 'focusin', 'scroll', 'wheel'];

/** Plays it, if this tab has not seen it. `draw` is given what to show, and null when it is over. Returns what stops it. */
export function show(draw: (now: { text: string; mood: Eight | null } | null) => void): () => void {
	try {
		if (sessionStorage.getItem('shown')) return () => {};
		sessionStorage.setItem('shown', '1');
	} catch { return () => {}; } // It could not remember, and would play on every visit.
	let timer: ReturnType<typeof setTimeout>;
	const stop = () => { clearTimeout(timer); for (const e of ENDS) removeEventListener(e, stop, true); document.removeEventListener('visibilitychange', stop); draw(null); };
	const steps = SHOW.flatMap(([wish, mood], i) => [...wish].map((_, n) => ({ text: wish.slice(0, n + 1), mood: n + 1 === wish.length ? mood : i ? SHOW[i - 1][1] : null, wait: n + 1 === wish.length ? STAY : LETTER })))
		.slice(SHOW[0][0].length - 1); // The first one is already there as the placeholder, so only its cover is new.
	const next = (n: number) => { if (n === steps.length) return stop(); draw(steps[n]); timer = setTimeout(() => next(n + 1), steps[n].wait); };
	for (const e of ENDS) addEventListener(e, stop, { capture: true, passive: true });
	document.addEventListener('visibilitychange', stop);
	timer = setTimeout(() => next(0), START);
	return stop;
}
