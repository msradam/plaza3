import type { Kind } from './data.ts';

/** Little things to try, written by plaza³. They are ours: never a visitor's note, and never proof that anybody did them. Under 60 characters each. */
export const TRIES: Record<Kind | 'any', string[]> = {
	book: [
		'Find a cover that matches the sky.', 'Read the first line of a book at random.', 'Find the tiniest book on one shelf.', 'Choose a book by its spine color.',
		'Find a title that sounds like a secret.', 'Read one poem. No need to finish the book.', 'Ask for a staff pick, only if they’re free.', 'Find a book about something you know nothing about.'
	],
	cafe: [
		'Give your cup a very serious name.', 'Notice three different cup shapes.', 'Take three slow sips and do nothing else.', 'Find the quietest color in the room.',
		'Draw your cup in ten seconds.', 'Read the menu like it’s a tiny poem.', 'Ask for the house favorite, if there’s no line.', 'Spot one detail someone chose with care.'
	],
	library: [
		'Pick a shelf by its color, not its label.', 'Read one page from a book you didn’t expect.', 'Find a title that makes you smile.', 'Look up a word you’ve always wondered about.',
		'Read a poem silently, just once.', 'Find the oldest date on a nearby book.', 'Sit quietly for two minutes. That’s the whole plan.', 'Find a book about a place you’ve never been.'
	],
	game: [
		'Pick a game by its box art.', 'Find the smallest game on the shelf.', 'Read one rule from a game you’ve never played.', 'Spot the game with the funniest name.',
		'Notice one clever move in a nearby game.', 'Count the dice on three game boxes.', 'Ask about a free demo, only if staff are free.', 'Find a solo puzzle or game to try.'
	],
	any: [
		'Find something shaped like a tiny moon.', 'Count three shades of blue.', 'Notice one sound that isn’t a voice.', 'Picture the room as a tiny map.',
		'Find one detail you nearly walked past.', 'Find a good view from where you’re already sitting.', 'Invent a name for the nearest chair.', 'Leave with one new word from a sign.'
	]
};

/** The words behind a name such as "book-3", if they suit the kind of place. */
export function trying(name: string | null, kind: Kind): string | null {
	const [of, n] = (name ?? '').split('-');
	return of === kind || of === 'any' ? (TRIES[of as Kind | 'any'][Number(n) - 1] ?? null) : null;
}
/** A name for something to try at this kind of place. Three times in four it is one made for the kind. `r` is from 0 up to 1. */
export function pickTry(kind: Kind, r: number): string {
	const of = r < 0.75 ? kind : 'any', part = r < 0.75 ? r / 0.75 : (r - 0.75) / 0.25;
	return `${of}-${Math.floor(part * TRIES[of].length) + 1}`;
}
