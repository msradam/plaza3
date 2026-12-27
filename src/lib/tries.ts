import type { Kind, Place } from './data.ts';
import type { Eight } from './moments.ts';
import { doable, THINGS } from './things.ts';

/** Little things to try, written by plaza³. They are ours: never a visitor's note, and never proof that anybody did them. Under 60 characters each. */
type Tried = Exclude<Kind, 'chess'> | 'any';
export const TRIES: Record<Tried, string[]> = {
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
	bar: [
		'Order something with a name you can’t explain.', 'Find the oddest thing on the wall.', 'Pick a seat you wouldn’t usually pick.', 'Ask what’s good without alcohol.',
		'Guess the next song before it starts.', 'Find the oldest-looking thing in the room.', 'Invent a name for a new drink.', 'Count the lamps. Pick a favorite.'
	],
	museum: [
		'Find the smallest thing on display.', 'Choose one thing you’d put on your shelf.', 'Give one object a new title.', 'Look at one thing for a whole minute.',
		'Find the oldest thing in one room.', 'Find something you’d like to ask about.', 'Read only the last line of three labels.', 'Find an object you can’t explain.'
	],
	gallery: [
		'Pick the piece you’d hang in your kitchen.', 'Guess a title before you read the label.', 'Stand far away, then very close.', 'Find the color that’s in every piece.',
		'Find the smallest mark in one picture.', 'Give one piece a silly new name.', 'Look at your least favorite for a full minute.', 'Find a shape you’ve seen today already.'
	],
	music: [
		'Pick a record by its cover alone.', 'Find a band name that sounds like a dessert.', 'Find an album from the year you were born.', 'Find the funniest face on a cover.',
		'Look through one crate from front to back.', 'Notice what’s playing. Would you keep it?', 'Find a cover that matches your shoes.', 'Ask what they’d play right now, if they’re free.'
	],
	any: [
		'Find something shaped like a tiny moon.', 'Count three shades of blue.', 'Notice one sound that isn’t a voice.', 'Picture the room as a tiny map.',
		'Find one detail you nearly walked past.', 'Find a good view from where you’re already sitting.', 'Invent a name for the nearest chair.', 'Leave with one new word from a sign.'
	]
};

/** What choosing something to try needs to know about a place. */
type Here = Pick<Place, 'kind' | 'has'>;
/** The words behind a name such as "book-3" or "thing-cat", if they suit the place. */
export function trying(name: string | null, here: Here): string | null {
	const { kind } = here, [of, n] = (name ?? '').split('-');
	if (of === 'thing') return doable(here).includes(name!) ? THINGS[n].try! : null;
	return of === kind || of === 'any' ? (TRIES[of as Tried]?.[Number(n) - 1] ?? null) : null;
}
/** How to ask about each of them afterwards, in the same order. The place's name comes next. */
const ASKS: typeof TRIES = {
	book: ['find a cover to match the sky', 'read a first line at random', 'find the tiniest book', 'choose a book by its spine', 'find a title that sounds like a secret', 'read one poem', 'get a staff pick', 'find a book about something new to you'],
	cafe: ['name your cup', 'spot three cup shapes', 'take three slow sips', 'find the quietest color', 'draw your cup', 'read the menu like a poem', 'ask for the house favorite', 'spot something chosen with care'],
	library: ['pick a shelf by its color', 'read a page you didn’t expect', 'find a title that made you smile', 'look up your word', 'read a poem', 'find an old date', 'get your two quiet minutes', 'find a book about a new place'],
	game: ['pick a game by its box', 'find the smallest game', 'read a rule', 'find the funniest name', 'spot a clever move', 'count the dice', 'ask about a demo', 'find a solo game'],
	bar: ['order something with an odd name', 'find the oddest thing on the wall', 'try a different seat', 'ask what’s good without alcohol', 'guess the next song', 'find something old', 'name a new drink', 'pick a favorite lamp'],
	museum: ['find the smallest thing', 'choose something for your shelf', 'give an object a new title', 'look at one thing for a minute', 'find the oldest thing', 'find something to ask about', 'read three last lines', 'find an object you couldn’t explain'],
	gallery: ['pick a piece for your kitchen', 'guess a title', 'stand far away and very close', 'find the color in every piece', 'find the smallest mark', 'give a piece a silly name', 'look at your least favorite', 'find a familiar shape'],
	music: ['pick a record by its cover', 'find a dessert of a band name', 'find an album from your birth year', 'find the funniest face', 'look through one crate', 'notice what was playing', 'match a cover to your shoes', 'ask what they’d play'],
	any: ['find a tiny moon', 'count three blues', 'catch a sound that isn’t a voice', 'picture the room as a map', 'find a hidden detail', 'find a good view', 'name a chair', 'leave with a new word']
};
/** "Did you find the tiniest book at Books Are Magic?" A plan that came from a note asks only whether they made it. */
export function asking(plan: string, where: string): string {
	const [of, n] = plan.split('@')[0].split('-'), did = of === 'thing' && Object.hasOwn(THINGS, n) ? THINGS[n].ask : Object.hasOwn(ASKS, of) ? ASKS[of as Tried][Number(n) - 1] : undefined;
	return did ? `Did you ${did} at ${where}?` : `Did you make it to ${where}?`;
}

/** Things to do alone and in silence, which would be an odd answer to somebody who wants company. */
const HUSH = new Set(['cafe-3', 'library-5', 'library-7', 'museum-4', 'gallery-7']);
const COMPANY = new Set<Eight | null>(['playful_mood', 'communication_activity', 'relationship_initiation', 'equalizer', 'people_over_place']);
/** Things to do from a chair, and the places that seldom have one to spare. */
const SEATED = new Set(['any-6', 'any-7']), STANDING = new Set<Place['kind']>(['book', 'music', 'gallery']);
/** A name for something to try at this place. What they asked for comes first. Otherwise it is about something people have mentioned there two times in three, when there is any, and then three times in four one made for the kind. `r` is from 0 up to 1. */
export function pickTry(here: Here, r: number, mood: Eight | null = null, things: string[] = []): string {
	const { kind } = here, own = doable(here), asked = own.filter((k) => things.includes(k.slice(6))), some = asked.length ? asked : own, much = asked.length ? 1 : some.length ? 2 / 3 : 0;
	if (r < much) return some[Math.floor((r / much) * some.length)];
	r = (r - much) / (1 - much);
	const of = r < 0.75 && kind !== 'chess' ? kind : 'any', part = r < 0.75 ? r / 0.75 : (r - 0.75) / 0.25;
	const names = TRIES[of].map((_, i) => `${of}-${i + 1}`).filter((n) => !(COMPANY.has(mood) && HUSH.has(n)) && !(SEATED.has(n) && STANDING.has(kind)));
	return names[Math.floor(part * names.length)];
}
