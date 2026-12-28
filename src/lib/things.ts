import type { Place } from './data.ts';

/** Things people have mentioned at a place, found by classifier/things.py. The wish that asks for one, and something small to do with it, in our words. They may be gone by now, so nothing here says that they are there. */
type Thing = {
	says: string; wish?: RegExp;
	/** What to try, under 60 characters, and how to ask about it afterwards. */
	try?: string; ask?: string;
	/** Kinds that have it as a matter of course, or sell it, where the suggestion would be odd. */
	not?: Place['kind'][];
};
export const THINGS: Record<string, Thing> = {
	cat: { says: 'a cat', wish: /\b(?:cats?|kitt(?:y|ies|ens?))\b/, try: 'Say hello to the cat, if it’s in today.', ask: 'meet the cat' },
	dogs: { says: 'dogs being welcome', wish: /(?<!\bhot )\b(?:dogs?|pups?|pupp(?:y|ies))\b/, try: 'Count the dogs. Zero counts, too.', ask: 'count any dogs' },
	yard: { says: 'a patio or garden', wish: /\b(?:patios?|back ?yards?|court ?yards?|(?<!\b(?:square|lefferts|carroll|kew|gramercy) )gardens?|outdoors?|al fresco|(?:sit|sitting|seats?|seating|tables?|somewhere|be|go|read|work|drinks?|coffee) outside|outside (?:seats?|seating|tables?))\b/, try: 'Find the patio or garden. A peek counts, too.', ask: 'find the patio or garden' },
	roof: { says: 'a rooftop', wish: /\broof ?(?:tops?|deck)?\b/, try: 'Go up, if it’s open, and pick a favorite roof.', ask: 'pick a favorite roof' },
	fire: { says: 'a fireplace', wish: /\b(?:fire ?places?|fire ?pits?|(?:by|near) (?:a|the) fire)\b/, try: 'Sit near the fire, if it’s lit.', ask: 'find the fire' },
	games: { says: 'games to play', try: 'Pick a game you haven’t played in years.', ask: 'pick a game', not: ['game'] },
	pool: { says: 'a pool table', wish: /\b(?:pool (?:tables?|halls?)|billiards?|(?:play|shoot|game of|with|has|some) (?:some |a )?pool)\b/, try: 'Play one game of pool, or just watch one.', ask: 'see a game of pool' },
	darts: { says: 'darts', wish: /\bdarts?\b/, try: 'Throw three darts. Nobody is keeping score.', ask: 'throw three darts' },
	pinball: { says: 'pinball or arcade machines', wish: /\b(?:pin ?ball|arcades?)\b/, try: 'Play one machine, badly or well.', ask: 'play a machine' },
	jukebox: { says: 'a jukebox', wish: /\bjuke ?box(?:es)?\b/, try: 'Pick one song on the jukebox.', ask: 'pick a song' },
	photobooth: { says: 'a photo booth', wish: /\bphoto ?booths?\b/, try: 'Take one very serious photo booth picture.', ask: 'take a photo booth picture' },
	piano: { says: 'a piano', wish: /\bpianos?\b/, try: 'Find the piano. Playing is optional.', ask: 'find the piano' },
	live: { says: 'live music', wish: /\b(?:live (?:music|bands?|jazz|blues)|jazz|open mics?|concerts?)\b/, try: 'Find out who’s playing here next.', ask: 'find out who’s playing' },
	karaoke: { says: 'karaoke', wish: /\bkaraoke\b/, try: 'Choose your karaoke song. Singing is optional.', ask: 'choose a karaoke song' },
	trivia: { says: 'trivia nights', wish: /\b(?:trivia|quiz(?:zes)?)\b/, try: 'Find out which night is trivia night.', ask: 'find out about trivia night' },
	dance: { says: 'a dance floor', wish: /\b(?:dance|dancing|dance ?floor)\b/, try: 'Dance to half a song. Tapping a foot counts.', ask: 'dance a little' },
	vinyl: { says: 'records playing', try: 'Find out which record is playing.', ask: 'find out what was playing', not: ['music'] },
	art: { says: 'art on the walls', try: 'Pick the picture you’d take home from the wall.', ask: 'pick a picture', not: ['museum', 'gallery'] },
	mural: { says: 'a mural', wish: /\bmurals?\b/, try: 'Find the mural, then its smallest detail.', ask: 'find the mural' },
	plants: { says: 'plants', wish: /\bplants?\b/, try: 'Find the plant that’s having the best day.', ask: 'find the happiest plant' },
	couch: { says: 'couches or armchairs', wish: /\b(?:couch(?:es)?|sofas?|arm ?chairs?|comfy chairs?)\b/, try: 'Find the softest seat in the room.', ask: 'find the softest seat' },
	window: { says: 'window seats or big windows', wish: /\b(?:windows?|window seats?|natural light)\b/, try: 'Sit by a window for one whole song.', ask: 'get a window seat' },
	view: { says: 'a view', wish: /\bviews?\b/, try: 'Find the view people talk about.', ask: 'find the view' },
	used: { says: 'used books', wish: /\b(?:used|second ?hand) books?\b/, try: 'Find a used book somebody wrote in.', ask: 'find a book somebody wrote in' },
	rare: { says: 'rare or old books', wish: /\b(?:(?:rare|antique) books?|first editions?)\b/, try: 'Find the oldest book you’re allowed to touch.', ask: 'find an old book' },
	readings: { says: 'readings or book events', wish: /\b(?:poetry (?:readings?|nights?|slams?)|(?:book|author) (?:readings?|events?|clubs?|signings?))\b/, try: 'Look for a poster about the next reading.', ask: 'find the next reading' },
	fish: { says: 'a fish tank', wish: /\b(?:fish ?tanks?|aquariums?)\b/, try: 'Give one fish a name.', ask: 'name a fish' },
	popcorn: { says: 'popcorn', wish: /\bpopcorn\b/, try: 'Find the best-looking piece of popcorn.', ask: 'try the popcorn' },
	typewriter: { says: 'a typewriter', wish: /\btypewriters?\b/, try: 'Find the typewriter. What would you write?', ask: 'find the typewriter' },
	glass: { says: 'stained glass', wish: /\bstained glass\b/, try: 'Find your favorite color in the stained glass.', ask: 'pick a color of glass' },
	lamps: { says: 'chandeliers', wish: /\bchandeliers?\b/, try: 'Look up. Give the chandelier a name.', ask: 'name the chandelier' },
	tin: { says: 'a tin ceiling', wish: /\btin ceilings?\b/, try: 'Look up and find the pattern in the ceiling.', ask: 'look up' }
};
/** What the map itself lists, which is not the same as somebody having mentioned it. */
const MAPPED = { out: { says: 'seats outside', wish: THINGS.yard.wish! }, wifi: { says: 'wifi', wish: /\b(?:wi ?fi|internet|laptop)\b/ }, chair: { says: 'wheelchair access', wish: /\b(?:wheel ?chairs?|(?:step|barrier) ?free|accessible(?! by\b)|disabled|ramps?|rollators?|crutches|mobility scooters?|power ?chairs?|(?:use|uses|using|with|on|has|have) (?:an? |my |her |his |their )?(?:walker|cane|crutches)|(?:is|are|im|hes|shes|theyre) in a chair|strollers?|push ?chairs?|elevators?(?! music)|ground floor)\b/ }, free: { says: 'free entry', wish: /(?<!\b(?:step|barrier) )\bfree (?:entry|entrance|admission|(?:art )?(?:museums?|galler(?:y|ies))|exhibits?|exhibitions?|art)\b|\b(?:museums?|galler(?:y|ies)) (?:thats? |that is |with )?free\b/ } } as const;

/** All of the words for them. */
export const WISHES = [...Object.values(THINGS), ...Object.values(MAPPED)].flatMap((t) => ('wish' in t && t.wish ? [t.wish.source] : [])).join('|');
/** The things a sentence asks for by name. Its words are already plain and in lower case. */
export const wished = (words: string): string[] => [...Object.entries(THINGS), ...Object.entries(MAPPED)].flatMap(([k, t]) => (k !== 'out' && t.wish?.test(words) ? [k] : []));
/** Whether anybody, or the map, says that a place has it. Seats outside do for a patio. */
export const holds = (p: Pick<Place, 'has' | 'out' | 'wifi' | 'chair' | 'fee'> & { kind?: Place['kind'] }, thing: string): boolean => (thing === 'chair' ? p.chair === 'yes' : thing === 'wifi' ? !!p.wifi : thing === 'free' ? p.fee === 'no' || (p.kind === 'library' && p.fee !== 'yes') : thing === 'games' && p.kind === 'game' ? true : !!p.has?.includes(thing) || (thing === 'yard' && (!!p.out || !!p.has?.includes('roof'))));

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
export const doable = ({ has = [], kind }: Pick<Place, 'has' | 'kind'>): string[] => has.filter((k) => THINGS[k]?.try && !THINGS[k].not?.includes(kind)).map((k) => `thing-${k}`);
