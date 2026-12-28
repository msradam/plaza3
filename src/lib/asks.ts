// Only somebody with a plan needs these, so they come later than the first page.
import { THINGS } from './things.ts';
import type { Tried, TRIES } from './tries.ts';

/** How to ask about each of them afterwards, in the same order. The place's name comes next. */
const ASKS: typeof TRIES = {
	book: ['find a cover to match the sky', 'read a first line at random', 'find the tiniest book', 'choose a book by its spine', 'find a title that sounds like a secret', 'read one poem', 'get a staff pick', 'find a book about something new to you', 'get a book for a friend', 'share a title you love', 'spot a good pick'],
	cafe: ['name your cup', 'spot three cup shapes', 'take three slow sips', 'find the quietest color', 'draw your cup', 'read the menu like a poem', 'ask for the house favorite', 'spot something chosen with care', 'find out what a neighbor was drinking', 'ask about the barista’s day', 'spot something that looked good'],
	library: ['pick a shelf by its color', 'read a page you didn’t expect', 'find a title that made you smile', 'look up your word', 'read a poem', 'find an old date', 'get your two quiet minutes', 'find a book about a new place', 'get an odd fact', 'find out what gets borrowed most', 'say a small hello'],
	game: ['pick a game by its box', 'find the smallest game', 'read a rule', 'find the funniest name', 'spot a clever move', 'count the dice', 'ask about a demo', 'find a solo game', 'find out who was winning', 'watch a round', 'hear about a favorite game'],
	bar: ['order something with an odd name', 'find the oddest thing on the wall', 'try a different seat', 'ask what’s good without alcohol', 'guess the next song', 'find something old', 'name a new drink', 'pick a favorite lamp', 'get a good story', 'find out what a neighbor was having', 'say cheers'],
	museum: ['find the smallest thing', 'choose something to show a friend', 'find the longest story', 'look at one thing for a minute', 'find the oldest thing', 'find something to ask about', 'read three last lines', 'find an object you couldn’t explain', 'hear a guard’s favorite', 'ask what somebody saw', 'say which thing you’d keep'],
	gallery: ['pick a piece for your kitchen', 'guess a title', 'stand far away and very close', 'find the color in every piece', 'find the smallest mark', 'give a piece a silly name', 'look at your least favorite', 'find a familiar shape', 'find out where people stop', 'ask who would hang it', 'share your favorite'],
	music: ['pick a record by its cover', 'find a band name like a dessert', 'find an album from your birth year', 'find the funniest face', 'look through one crate', 'notice what was playing', 'match a cover to your shoes', 'ask what they’d play', 'find out the last record of the day', 'spot a great record', 'ask what somebody was hunting for'],
	any: ['find a tiny moon', 'count three blues', 'catch a sound that isn’t a voice', 'picture the room as a map', 'find a hidden detail', 'find a good view', 'name a chair', 'leave with a new word']
};
/** "Did you find the tiniest book at Books Are Magic?" A plan that came from a note asks only whether they made it. */
export function asking(plan: string, where: string): string {
	const [of, n] = plan.split('@')[0].split('-'), did = of === 'near' ? 'do both halves of the plan' : of === 'thing' && Object.hasOwn(THINGS, n) ? THINGS[n].ask : Object.hasOwn(ASKS, of) ? ASKS[of as Tried][Number(n) - 1] : undefined;
	return did ? `Did you ${did} at ${where}?` : `Did you make it to ${where}?`;
}
