import type { Place } from './data.ts';

/** Things people have mentioned at a place, found by classifier/things.py. With something small to do with it, in our words. What asks for one is in ask.ts, which the first page does not load. They may be gone by now, so nothing here says that they are there. */
type Thing = {
	says: string;
	/** What to try, under 60 characters, and how to ask about it afterwards. */
	try?: string; ask?: string;
	/** Kinds that have it as a matter of course, or sell it, where the suggestion would be odd. */
	not?: Place['kind'][];
};
export const THINGS: Record<string, Thing> = {
	cat: { says: 'a cat', try: 'Say hello to the cat, if it’s in today.', ask: 'meet the cat' },
	dogs: { says: 'dogs being welcome', try: 'Count the dogs. Zero is a fine number.', ask: 'count any dogs' },
	yard: { says: 'a patio or garden', try: 'Find the patio or garden. A peek is plenty.', ask: 'find the patio or garden' },
	roof: { says: 'a rooftop', try: 'Go up, if it’s open, and pick a favorite roof.', ask: 'pick a favorite roof' },
	fire: { says: 'a fireplace', try: 'Sit near the fire, if it’s lit.', ask: 'find the fire' },
	games: { says: 'games to play', try: 'Pick a game you haven’t played in years.', ask: 'pick a game', not: ['game'] },
	pool: { says: 'a pool table', try: 'Play one game of pool, or just watch one.', ask: 'see a game of pool' },
	darts: { says: 'darts', try: 'Throw three darts. Nobody is keeping score.', ask: 'throw three darts' },
	pinball: { says: 'pinball or arcade machines', try: 'Play one machine, badly or well.', ask: 'play a machine' },
	jukebox: { says: 'a jukebox', try: 'Pick one song on the jukebox.', ask: 'pick a song' },
	photobooth: { says: 'a photo booth', try: 'Take one very serious photo booth picture.', ask: 'take a photo booth picture' },
	piano: { says: 'a piano', try: 'Find the piano. Playing is optional.', ask: 'find the piano' },
	live: { says: 'live music', try: 'Find out who’s playing here next.', ask: 'find out who’s playing', not: ['museum', 'library'] },
	karaoke: { says: 'karaoke', try: 'Choose your karaoke song. Singing is optional.', ask: 'choose a karaoke song' },
	trivia: { says: 'trivia nights', try: 'Find out which night is trivia night.', ask: 'find out about trivia night' },
	dance: { says: 'a dance floor', try: 'Dance to half a song. Tapping a foot counts.', ask: 'dance a little' },
	vinyl: { says: 'records playing', try: 'Find out which record is playing.', ask: 'find out what was playing', not: ['music'] },
	art: { says: 'art on the walls', try: 'Pick the picture you’d take home from the wall.', ask: 'pick a picture', not: ['museum', 'gallery'] },
	mural: { says: 'a mural', try: 'Find the mural, then its smallest detail.', ask: 'find the mural' },
	plants: { says: 'plants', try: 'Find the plant that’s having the best day.', ask: 'find the happiest plant' },
	couch: { says: 'couches or armchairs', try: 'Find the softest seat in the room.', ask: 'find the softest seat' },
	window: { says: 'window seats or big windows', try: 'Sit by a window for one whole song.', ask: 'get a window seat' },
	view: { says: 'a view', try: 'Find the view people talk about.', ask: 'find the view' },
	used: { says: 'used books', try: 'Find a used book somebody wrote in.', ask: 'find a book somebody wrote in' },
	rare: { says: 'rare or old books', try: 'Find the oldest book you’re allowed to touch.', ask: 'find an old book' },
	readings: { says: 'readings or book events', try: 'Look for a poster about the next reading.', ask: 'find the next reading' },
	fish: { says: 'a fish tank', try: 'Give one fish a name.', ask: 'name a fish' },
	popcorn: { says: 'popcorn', try: 'Find the best-looking piece of popcorn.', ask: 'try the popcorn' },
	typewriter: { says: 'a typewriter', try: 'Find the typewriter. What would you write?', ask: 'find the typewriter' },
	glass: { says: 'stained glass', try: 'Find your favorite color in the stained glass.', ask: 'pick a color of glass' },
	lamps: { says: 'chandeliers', try: 'Look up. Give the chandelier a name.', ask: 'name the chandelier' },
	tin: { says: 'a tin ceiling', try: 'Look up and find the pattern in the ceiling.', ask: 'look up' }
};
/** What the map itself lists, which is not the same as somebody having mentioned it. */
const MAPPED = { out: { says: 'seats outside' }, wifi: { says: 'wifi' }, chair: { says: 'wheelchair access' }, free: { says: 'free entry' }, comics: { says: 'comics' }, brew: { says: 'their own beer' } } as const;

/** Whether anybody, or the map, says that a place has it. Seats outside do for a patio. */
export const holds = (p: Pick<Place, 'has' | 'out' | 'wifi' | 'chair' | 'fee' | 'sort'> & { kind?: Place['kind']; name?: string }, thing: string): boolean => (thing === 'comics' ? p.sort === 'Comic shop' : thing === 'brew' ? p.kind === 'bar' && /\b(?:brew(?:ing|ery|eries|pub)|taproom)\b/i.test(p.name ?? '') : thing === 'chair' ? p.chair === 'yes' : thing === 'wifi' ? !!p.wifi : thing === 'free' ? p.fee === 'no' || (p.kind === 'library' && p.fee !== 'yes') : thing === 'games' && p.kind === 'game' ? true : !!p.has?.includes(thing) || (thing === 'yard' && (!!p.out || !!p.has?.includes('roof'))));

const list = (some: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(some);
export const called = (things: string[]): string => list(things.map((k) => (THINGS[k] ?? MAPPED[k as keyof typeof MAPPED]).says));
/** "People have mentioned a cat and a fireplace." Those asked for come first. */
export function mentioned({ has = [] }: Pick<Place, 'has'>, first: string[] = [], most = 4): string {
	const some = [...has.filter((k) => first.includes(k)), ...has.filter((k) => !first.includes(k))].filter((k) => THINGS[k]).slice(0, most);
	return some.length ? `People have mentioned ${called(some)}.` : '';
}
/** "Seats outside. Wifi. Mexican food." */
export const mapped = ({ out, wifi, food }: Pick<Place, 'out' | 'wifi' | 'food'>): string => [out && 'Seats outside.', wifi && 'Wifi.', food && `${list(food)} food.`].filter(Boolean).join(' ');
/** The things here with something small to do, as names such as "thing-cat". */
export const doable = ({ has = [], kind, sort }: Pick<Place, 'has' | 'kind' | 'sort'>): string[] => has.filter((k) => THINGS[k]?.try && !(k === 'cat' && sort === 'Cat cafe') && !THINGS[k].not?.includes(kind)).map((k) => `thing-${k}`);
