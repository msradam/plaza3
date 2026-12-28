import type { Kind, Place } from './data.ts';
import type { Eight } from './moments.ts';
import { doable, THINGS } from './things.ts';

/** Little things to try, written by plaza³. They are ours: never a visitor's note, and never proof that anybody did them. Under 60 characters each. */
export type Tried = Exclude<Kind, 'chess'> | 'any';
export const TRIES: Record<Tried, string[]> = {
	book: [
		'Find a cover that matches the sky.', 'Read the first line of a book at random.', 'Find the tiniest book on one shelf.', 'Choose a book by its spine color.',
		'Find a title that sounds like a secret.', 'Read one poem. No need to finish the book.', 'Ask for a staff pick, if they’re not busy.', 'Find a book about something you know nothing about.',
		'Ask which book they’d press on a friend, if it’s quiet.', 'Tell somebody a title you love, if they look friendly.', 'Tell somebody “good pick”, or just think it loudly.'
	],
	cafe: [
		'Give your cup a very serious name.', 'Notice three different cup shapes.', 'Take three slow sips and do nothing else.', 'Find the quietest color in the room.',
		'Draw your cup in ten seconds.', 'Read the menu like it’s a tiny poem.', 'Ask for the house favorite, if there’s no line.', 'Spot one detail someone chose with care.',
		'Ask a neighbor what they’re drinking, if they look up.', 'Ask the barista about their day, if there’s no line.', 'Say “that looks good” to a neighbor. A smile counts, too.'
	],
	library: [
		'Pick a shelf by its color, not its label.', 'Read one page from a book you didn’t expect.', 'Find a title that makes you smile.', 'Look up a word you’ve always wondered about.',
		'Read a poem silently, just once.', 'Find the oldest date on a nearby book.', 'Sit quietly for two minutes. That’s the whole plan.', 'Find a book about a place you’ve never been.',
		'Ask a librarian for an odd fact, if they’re not busy.', 'Ask what gets borrowed most, if the desk is quiet.', 'Whisper hello to whoever is at the desk, if they’re free.'
	],
	game: [
		'Pick a game by its box art.', 'Find the smallest game on the shelf.', 'Read one rule from a game you’ve never played.', 'Spot the game with the funniest name.',
		'Notice one clever move in a nearby game.', 'Count the dice on three game boxes.', 'Ask about a free demo, only if staff are free.', 'Find a solo puzzle or game to try.',
		'Ask who’s winning, if a table looks chatty.', 'Ask to watch a round. “Maybe later” is a fine answer.', 'Ask for somebody’s favorite game, if they’re between turns.'
	],
	bar: [
		'Order something with a name you can’t explain.', 'Find the oddest thing on the wall.', 'Pick a seat you wouldn’t usually pick.', 'Ask what’s good without alcohol.',
		'Guess the next song before it starts.', 'Find the oldest-looking thing in the room.', 'Invent a name for a new drink.', 'Count the lamps. Pick a favorite.',
		'Ask the bartender for a good story, if it’s quiet.', 'Ask a neighbor what they’re having, if they look up.', 'Say cheers to somebody nearby. A raised glass counts.'
	],
	museum: [
		'Find the smallest thing on display.', 'Choose one thing you’d show a friend.', 'Find the object with the longest story.', 'Look at one thing for a whole minute.',
		'Find the oldest thing in one room.', 'Find something you’d like to ask about.', 'Read only the last line of three labels.', 'Find an object you can’t explain.',
		'Ask a guard for their favorite thing here, if it’s quiet.', 'Ask somebody “what do you see?” A shrug is an answer.', 'Tell somebody which thing you’d keep, if they look up.'
	],
	gallery: [
		'Pick the piece you’d hang in your kitchen.', 'Guess a title before you read the label.', 'Stand far away, then very close.', 'Find the color that’s in every piece.',
		'Find the smallest mark in one picture.', 'Give one piece a silly new name.', 'Look at your least favorite for a full minute.', 'Find a shape you’ve seen today already.',
		'Ask which piece people stop at most, if staff are free.', 'Ask somebody “would you hang it?” A shrug is an answer.', 'Tell the front desk your favorite, if they’re not busy.'
	],
	music: [
		'Pick a record by its cover alone.', 'Find a band name that sounds like a dessert.', 'Find an album from the year you were born.', 'Find the funniest face on a cover.',
		'Look through one crate from front to back.', 'Notice what’s playing. Would you keep it?', 'Find a cover that matches your shoes.', 'Ask what they’d play right now, if they’re not busy.',
		'Ask what they put on to close up, if it’s quiet.', 'Tell somebody “great record”, or just nod at it.', 'Ask somebody what they’re hunting for, if they look up.'
	],
	any: [
		'Find something shaped like a tiny moon.', 'Count three shades of blue.', 'Notice one sound that isn’t a voice.', 'Picture the room as a tiny map.',
		'Find one detail you nearly walked past.', 'Find a good view from where you’re already sitting.', 'Invent a name for the nearest chair.', 'Leave with one new word from a sign.'
	]
};

/** Things to do with a sight close by, by what it is. `it` is its name, and what it is unless the name says so. */
const NEAR: Record<string, ((it: string) => string)[]> = {
	mural: [(it) => `Find ${it} nearby, then one of its colors in here.`, (it) => `Pick one thing from ${it} nearby. Find its match in here.`],
	statue: [(it) => `Meet ${it} nearby. Decide what it would pick in here.`, (it) => `Find ${it} nearby, then the spot it would like best in here.`],
	sculpture: [(it) => `Look at ${it} nearby, then find its shape in here.`, (it) => `Find ${it} nearby, then something in here to go with it.`],
	artwork: [(it) => `Find ${it} nearby, then a shape from it in here.`, (it) => `Look at ${it} nearby. Give it a new name in here.`],
	fountain: [(it) => `Find ${it} nearby, then something blue in here.`, (it) => `Find ${it} nearby, then the quietest spot in here.`],
	clock: [(it) => `Check the time at ${it} nearby, then lose track of it in here.`]
};
const LIKE: Record<string, string> = { mosaic: 'mural', bust: 'statue', installation: 'sculpture' };
const sayings = ({ by }: Pick<Place, 'by'>): string[] => {
	if (!by) return [];
	const [what, name] = by, it = /\b(?:mural|mosaic|statue|bust|sculpture|fountain|clock|wall|sign)s?\b/i.test(name) ? `“${name}”` : `the ${what} “${name}”`;
	return (NEAR[LIKE[what] ?? what] ?? []).map((say) => say(it));
};
/** What choosing something to try needs to know about a place. */
type Here = Pick<Place, 'kind' | 'has' | 'sort' | 'by'>;
/** What some sorts of place would make odd: poems at a comic shop, or the thing on the wall of a beer garden. */
const ODD: Record<string, string[]> = { 'Comic shop': ['book-6'], 'Kava bar': ['bar-4'], 'Beer garden': ['bar-2', 'bar-6', 'bar-8'] };
/** The words behind a name such as "book-3", "thing-cat" or "near-1", if they suit the place. */
export function trying(name: string | null, here: Here): string | null {
	const { kind } = here, [of, n] = (name ?? '').split('-');
	if (of === 'thing') return doable(here).includes(name!) ? THINGS[n].try! : null;
	const some = of === 'near' ? sayings(here) : of === kind || of === 'any' ? TRIES[of as Tried] : undefined;
	return name === `${of}-${Number(n)}` ? (some?.[Number(n) - 1] ?? null) : null;
}
/** Things to do alone and in silence, which would be an odd answer to somebody who wants company. */
const HUSH = new Set(['cafe-3', 'cafe-4', 'game-8', 'library-5', 'library-7', 'museum-4', 'gallery-7']);
const COMPANY = new Set<Eight | null>(['playful_mood', 'communication_activity', 'relationship_initiation', 'equalizer', 'people_over_place']);
/** Who always gets something small to say to somebody, and who came to be left alone and never does. */
const TALK = new Set<Eight | null>(['communication_activity', 'relationship_initiation']), ALONE = new Set<Eight | null>(['cognitive_separation', 'active_passive']);
/** Not for somebody who wants a break. */
const LOUD = new Set(['thing-karaoke', 'thing-live', 'thing-dance', 'thing-jukebox']);
/** The ninth and later of each list have somebody to talk to, and so do these. Each leaves an easy way out. */
const ASIDE = new Set(['book-7', 'cafe-7', 'game-7', 'music-8']), spoken = (name: string) => ASIDE.has(name) || Number(name.split('-')[1]) > 8;
/** A name for something to try at this place: what they asked for, then something to say if they want to talk, then what people have mentioned there, then a sight close by, then something made for the kind. Those in `not` give way to the next. `r` is from 0 up to 1. */
export function pickTry(here: Here, r: number, mood: Eight | null = null, things: string[] = [], not: string[] = []): string {
	const of = here.kind === 'chess' ? 'any' : here.kind, all = doable(here), own = mood === 'cognitive_separation' ? all.filter((k) => !LOUD.has(k)) : all, asked = all.filter((k) => things.includes(k.slice(6)));
	const made = TRIES[of].map((_, i) => `${of}-${i + 1}`).filter((n) => !(COMPANY.has(mood) && HUSH.has(n)) && !ODD[here.sort ?? '']?.includes(n) && !(ALONE.has(mood) && spoken(n)));
	const say = TALK.has(mood) ? made.filter(spoken) : [], groups = asked.length ? [asked] : say.length ? [say] : [own, sayings(here).map((_, i) => `near-${i + 1}`), made];
	const some = groups.map((g) => g.filter((n) => !not.includes(n))).find((g) => g.length) ?? groups.at(-1)!;
	return some[Math.floor(r * some.length)];
}
