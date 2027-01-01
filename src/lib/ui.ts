import type { Asked } from './ask.ts';
import { within, type Area, type Kind, type Part, type Place, type Story } from './data.ts';
import { CITY, ROOT } from './city.ts';
import type { Eight } from './moments.ts';
import { cityTime, dated, doors, openFor, openLikely, openNow, LONG } from './opening.ts';
import { holds } from './things.ts';
import { pickTry } from './tries.ts';

/** A visitor's own story, kept on this device until it has been read and published. */
export type Mine = Omit<Story, 'example'> & { example: false; waiting: true };
/** `picks` holds the place chosen on each form, by the address the form was opened from. `from` is the latest address. `sent` is the id this note will have, and what was in it at the last try at saving, so another try is known to be the same note. */
export type Draft = { placeId: string | null; body: string; line: number; started: string; day: number | null; part: Part | null; joining: string | null; from: string | null; picks: Record<string, string | null>; sent: { id: string; of: string | null } | null };
export const blank = (): Draft => ({ placeId: null, body: '', line: 0, started: '', day: null, part: null, joining: null, from: null, picks: {}, sent: null });

/** The place a form starts with. A followed link decides; a reload or Back keeps what the person last had there. */
export function arrive(draft: Draft, story: string | null, place: string | null, followed: boolean): Draft {
	const from = `${story ?? ''}/${place ?? ''}`;
	const picks = draft.from === null ? draft.picks : { ...draft.picks, [draft.from]: draft.placeId };
	const placeId = !followed && from in picks ? picks[from] : (place ?? (draft.body.trim() ? draft.placeId : null));
	return { ...draft, from, picks, placeId, joining: story };
}

/** Open now first, then unknown, then closed. The order inside each group stays as it was. */
export function openFirst<T extends { place: Place }>(items: T[], now: Date): T[] {
	const rank = ({ place }: T) => { const is = doors(place, now).open; return is ? 0 : is === null ? 1 : 2; };
	return items.map((item) => ({ item, r: rank(item) })).sort((a, b) => a.r - b.r).map((x) => x.item);
}

/** "12/24/2026", "2026/12/24", "2019/2020", "9/10" or "95/100", by itself. */
const DATE = /(?<![0-9/])(?:[0-9]{1,2}\/[0-9]{1,2}(?:\/(?:19|20)?[0-9]{2})?|(?:19|20)[0-9]{2}\/[0-9]{1,2}\/[0-9]{1,2}|(?:19|20)[0-9]{2}(?:\/(?:19|20)[0-9]{2})+|[0-9]{1,3}\/100(?! ?[0-9]+(?![0-9/])))(?![0-9/-])/g;
/** Emails, phone numbers, web addresses and handles. The database checks most of these again. */
export const hasContact = (body: string): boolean =>
	/https?:\/\/|www\./i.test(body) || /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(body) || /([0-9][ ().+/\u00a0\u202f\u2010-\u2015-]*){10}/.test(body.replace(DATE, ', '))
	|| /(^|[\s(])@[a-z0-9_.]{2,}/i.test(body) || /\b[a-z0-9-]+\.[a-z]{2,}\/\S/i.test(body)
	|| /\b[a-z0-9-]+\.(com|net|org|info|io|shop|xyz|ru|nyc|app)\b/i.test(body) || /[A-Za-z0-9-]{2}\.co\b(?!-)/.test(body);

export const KINDS: Record<Kind, string> = { book: 'Bookstore', cafe: 'Cafe', library: 'Library', game: 'Game cafe', bar: 'Bar', museum: 'Museum', gallery: 'Gallery', music: 'Record store', chess: 'Outdoors' };
/** Whether there is a way in without steps, when the map says. */
export const access = ({ chair }: Pick<Place, 'chair'>): string => (chair ? { yes: 'Wheelchair access', limited: 'Some wheelchair access', no: 'No wheelchair access' }[chair] : '');
/** What to know before going in, when there is something. */
export const heads = ({ kind, fee, floor, chair, sort }: Pick<Place, 'kind' | 'fee' | 'floor' | 'chair' | 'sort'>): string => [
	kind === 'bar' ? 'May be 21 and over.' : fee === 'yes' ? 'Entry costs money.' : fee === 'no' ? 'Free to enter.' : kind === 'museum' || sort === 'Cat cafe' ? 'Entry may cost money.' : '',
	floor && (floor > 0 ? 'Upstairs.' : 'Downstairs.'),
	chair && `${access({ chair })}.`
].filter(Boolean).join(' ');

/** The sentences of a note, exactly as written, so that one can go on the cover. */
export const sentences = (body: string): string[] => body.split(/\n+|(?<=[。！？])(?![。！？」』）”’])|(?<=[.!?…]["'”’)]*)(?<!\b(?:Mr|Mrs|Ms|Dr|St|Mt|Jr|Sr|vs)\.)(?<!\b[ap]\.m\.(?=\s+\p{Ll}))(?<!(?<![.\p{L}])[A-HJ-Z]\.)\s+/u).map((s) => s.trim()).filter((s) => /[^\s.!?…"'“”‘’)]/.test(s) && [...s].length >= 2);

/** Splits words around the evidence phrase so it can be marked. */
export function around(body: string, quote: string): [string, string, string] {
	const at = quote ? body.indexOf(quote) : -1;
	return at < 0 ? [body, '', ''] : [body.slice(0, at), quote, body.slice(at + quote.length)];
}

/** Two strangers' notes about the same kind of moment in two places, one following the other. Made-up examples and waiting notes never count. */
export type Pair = { id: string; from: Story; to: Story };
/** Whether a string can join the two. The same place twice, a made-up example and a mood we could not tell never get one. */
export const follows = (from: Story, to: Story | Mine): boolean => !from.example && from.place_id !== to.place_id && from.moment === to.moment && to.moment !== 'other';
export function pairs(all: (Story | Mine)[]): Pair[] {
	const real = new Map(all.filter((s): s is Story => !('waiting' in s) && !s.example).map((s) => [s.id, s]));
	return [...real.values()].flatMap((to) => {
		const from = real.get(to.joins ?? '');
		return from && follows(from, to) ? [{ id: to.id, from, to }] : [];
	});
}

/** The quoted words as a cover shows them: a capital to start, and the writer's own full stop if there was one. */
export function headline(s: Pick<Story, 'body' | 'quote'>): string {
	const stop = around(s.body, s.quote)[2][0] ?? '';
	return s.quote[0].toUpperCase() + s.quote.slice(1) + (/[.!?]/.test(stop) ? stop : '');
}

export const PAINT = ['#ff6a45', '#a9c8ff', '#ffcf45', '#9be3bd', '#ffb8d2', '#cdbbff'];
export type Drawing = 'seats' | 'two seats' | 'many seats' | 'cup and dice' | 'board' | 'dice' | 'open book' | 'stack' | 'book and cup' | 'cup and cookie' | 'two cups' | 'cup and notebook' | 'lamp' | 'mugs' | 'tall drink' | 'vase' | 'picture' | 'pictures' | 'globe' | 'record player' | 'record' | 'crate';
const TABLE: Record<Kind, Drawing[]> = {
	game: ['cup and dice', 'board', 'dice'],
	book: ['stack', 'open book', 'book and cup'],
	cafe: ['cup and cookie', 'two cups', 'cup and notebook'],
	library: ['open book', 'lamp', 'stack'],
	bar: ['mugs', 'tall drink', 'two seats'],
	museum: ['vase', 'picture', 'globe'],
	gallery: ['picture', 'pictures', 'vase'],
	music: ['record player', 'record', 'crate'],
	chess: ['board', 'board', 'two seats']
};
/** The cover a mood paints while somebody types a wish. */
export const MOOD_LOOK: Record<Eight, { paint: string; drawing: Drawing }> = {
	communication_activity: { paint: '#ffcf45', drawing: 'two seats' },
	equalizer: { paint: '#9be3bd', drawing: 'board' },
	reciprocity: { paint: '#ffb8d2', drawing: 'cup and cookie' },
	playful_mood: { paint: '#ffcf45', drawing: 'dice' },
	active_passive: { paint: '#9be3bd', drawing: 'cup and notebook' },
	cognitive_separation: { paint: '#a9c8ff', drawing: 'open book' },
	relationship_initiation: { paint: '#ffb8d2', drawing: 'two cups' },
	people_over_place: { paint: '#cdbbff', drawing: 'many seats' }
};
/** Things partly made of the paint behind them, which would lose a chair or half a mug to it. */
const MELTS: Record<string, Drawing[]> = {
	'#ff6a45': ['stack', 'two seats', 'many seats', 'mugs', 'tall drink', 'dice', 'board', 'lamp', 'pictures'],
	'#ffcf45': ['many seats', 'mugs', 'tall drink', 'cup and dice', 'cup and notebook', 'board', 'pictures']
};
// Any seed works. This one spreads the paints well over the first stories.
const SEED = 1253118;
/** The paint and drawing for a cover. The same kind and id always give the same pair. `tint` asks for a paint. */
export function look(kind: Kind, id: string, tint?: string): { paint: string; drawing: Drawing } {
	let h = SEED;
	for (const c of kind + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	h = (h ^ (h >>> 15)) >>> 0;
	const shows = (paint: string) => TABLE[kind].filter((d) => !MELTS[paint]?.includes(d));
	let paint = tint ?? PAINT[h % PAINT.length];
	if (!shows(paint).length) paint = PAINT[1];
	const drawings = shows(paint);
	return { paint, drawing: drawings[Math.floor(h / PAINT.length) % drawings.length] };
}

/** Directions, leaving the way of travel to the map app. */
export const directions = (p: Place) => `https://www.google.com/maps/dir/?api=1&destination=${p.at[1]},${p.at[0]}`;

export const WEEK = [LONG[6], ...LONG.slice(0, 6)];
export const PARTS: Record<Part, string> = { morning: 'morning', afternoon: 'afternoon', evening: 'evening', late: 'late at night' };
/** "Friday evening", or as much of it as was told. */
export function when({ day, part }: { day?: number | null; part?: Part | null }): string {
	const time = part ? PARTS[part] : '';
	if (day == null) return time && (part === 'late' ? 'Late at night' : `In the ${time}`);
	return [WEEK[day], time].filter(Boolean).join(part === 'late' ? ', ' : ' ');
}
const ended = (s: string) => (/[.!?…]["'”’)]?$/.test(s) ? s : `${s}.`);
/** "Friday evening. I asked what everyone was playing." */
export const beginning = (s: Pick<Story, 'started' | 'day' | 'part'>): string =>
	[when(s), s.started].filter((x): x is string => !!x).map(ended).join(' ');
export const about = (p: Place): string => [p.sort ?? KINDS[p.kind], p.area].filter(Boolean).join(', ');

/** Every note this page can show, newest first. Once a note is public, the public copy stands in for the one kept here. */
export const together = (mine: Mine[], approved: Story[]): (Story | Mine)[] =>
	[...mine.filter((m) => !approved.some((s) => s.id === m.id)), ...approved].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));

/** Everyone who followed a story, and everyone who followed them, oldest first. */
export function followers<T extends Pick<Story, 'id' | 'joins' | 'created_at'>>(id: string, all: T[]): T[] {
	const found: T[] = [], from = [id];
	for (const parent of from) for (const s of all) if (s.joins === parent && !from.includes(s.id)) { from.push(s.id); found.push(s); }
	return found.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Miles between two points, close enough across one city. */
export function miles(a: [number, number], b: [number, number]): number {
	const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) * Math.PI) / 360);
	return Math.hypot(x, b[1] - a[1]) * 69.1;
}
/** The middle of the places in each neighborhood, by name in the order of the alphabet. A neighborhood somebody starts from is measured from there. */
export function middles(places: Iterable<Place>): Map<string, [number, number]> {
	const sums = new Map<string, [number, number, number]>();
	for (const { area, at } of places) if (area) { const s = sums.get(area) ?? [0, 0, 0]; sums.set(area, [s[0] + at[0], s[1] + at[1], s[2] + 1]); }
	return new Map([...sums].sort(([a], [b]) => a.localeCompare(b)).map(([name, [x, y, n]]) => [name, [x / n, y / n]]));
}
/** Open places, nearest first, going by the usual hours on a holiday. When none is, `sure` is false and only places known to be closed are left out. */
export function nearest(places: Iterable<Place>, from: [number, number], now: Date): { sure: boolean; found: { place: Place; far: number }[] } {
	const all = [...places].map((place) => ({ place, far: miles(from, place.at), left: openLikely(place, now) })).sort((a, b) => a.far - b.far);
	const open = all.filter((x) => x.left);
	return { sure: open.length > 0, found: open.length ? open : all.filter((x) => x.left === null) };
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/['’.,]/g, '').replace(/-/g, ' ').toLowerCase();
const ALSO: Record<Kind, string> = { game: 'game cafe board games chess', book: 'bookstore bookshop books', cafe: 'cafe coffee shop', library: 'library libraries', bar: 'bar pub tavern beer', museum: 'museum', gallery: 'art gallery', music: 'record store shop vinyl music', chess: 'outdoor chess tables' };
/** Whether two words differ by at most one letter added, dropped, changed or swapped with its neighbor. */
export function oneOff(a: string, b: string): boolean {
	let i = 0, x = a.length, y = b.length;
	while (i < x && i < y && a[i] === b[i]) i++;
	while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
	return (x - i <= 1 && y - i <= 1) || (x - i === 2 && y - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}
/** Every typed word must be in the name, street, neighborhood or kind. When that finds fewer than three, words of four letters or more may have one typo. */
export function findPlaces(places: Iterable<Place>, query: string, limit = 20): Place[] {
	const q = plain(query.trim()).replace(/^the (?=\S)/, '');
	if (!q) return [];
	const words = q.split(/\s+/);
	const all = [...places].map((p) => ({ p, name: plain(p.name).replace(/^the /, ''), text: plain(`${p.name} ${p.street ?? ''} ${p.area ?? ''} ${ALSO[p.kind]}`) }));
	const exact = all.filter((x) => words.every((w) => x.text.includes(w)));
	const close = exact.length > 2 ? [] : all.filter((x) => !exact.includes(x) && words.every((w) => x.text.includes(w) || (w.length > 3 && x.text.split(/\s+/).some((t) => oneOff(w, t)))));
	const rank = ({ name }: { name: string }) => (name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2);
	const sorted = (some: typeof all) => some.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
	return [...sorted(exact), ...sorted(close)].slice(0, limit).map((x) => x.p);
}

/** Words that ask for a kind of place, even when a place is called that: "The Coffee Shop", "A Bar". */
const COMMON = new Set('a an art at bar board book books cafe cat club coffee game gallery good in jazz library museum music pub record shop store tea the wine'.split(' '));
/** The one place with this whole name, give or take a "the", an "&" or a "please". */
export function titled(places: Iterable<Place>, text: string): Place | undefined {
	const bare = (s: string) => plain(s.trim()).replace(/&/g, ' and ').replace(/^the |[!?]+$| please$/g, '').replace(/\s+/g, ' ').trim(), q = bare(text), words = q.split(' ');
	if (plain(text.trim()).split(/\s+/).length < 2 || words.every((w) => COMMON.has(w))) return;
	const found = [...places].filter((p) => bare(p.name) === q);
	return found.length === 1 ? found[0] : undefined;
}

/** Neighborhoods whose name starts with what was typed, or has a word that does. When none does, and no place is called that either, each word may have one typo. */
export function findAreas(areas: Area[], places: Iterable<Place>, query: string, limit = 3): Area[] {
	const q = plain(query.trim()).replace(/^the /, '');
	if (q.length < 2) return [];
	const all = [...places], used = new Set(all.map((p) => p.area));
	return byName(areas.filter(([n]) => used.has(n)), all, q, limit);
}
/** Landmarks by name, in the same way. One that is a museum already `found` by the same words is left to the places. */
export function findMarks(marks: Area[], places: Iterable<Place>, query: string, found: Place[], limit = 3): Area[] {
	const q = plain(query.trim()).replace(/^the /, '');
	if (q.length < 3) return [];
	const bare = (s: string) => plain(s).replace(/^the /, '');
	const near = found.filter((p) => p.kind === 'museum' || p.kind === 'library');
	// A library named after the park it is on is not the park.
	return byName(marks.filter(([n, lng, lat, , also = []]) => !near.some((p) => (p.kind === 'museum' || /librar/i.test(n)) && miles([lng, lat], p.at) < 0.15 && [n, ...also].some((x) => bare(p.name).includes(bare(x)) || bare(x).includes(bare(p.name))))), [...places], q, limit);
}
function byName(areas: Area[], all: Place[], q: string, limit: number): Area[] {
	const words = q.split(/\s+/);
	const like = (is: (name: string) => boolean) => areas.filter(([n, , , , also = []]) => [n, ...also].some((x) => is(plain(x).replace(/^the /, ''))));
	const exact = like((x) => x.startsWith(q) || x.includes(` ${q}`)), typo = !exact.length && q.length > 3 && !all.some((p) => plain(p.name).includes(q));
	return (typo ? like((x) => { const has = x.split(/\s+/); return has.length === words.length && words.every((w, i) => w === has[i] || (w.length > 3 && oneOff(w, has[i]))); }) : exact).sort((a, b) => Number(plain(b[0]).startsWith(q)) - Number(plain(a[0]).startsWith(q)) || a[0].localeCompare(b[0])).slice(0, limit);
}

/** A slack line between two points, like string laid on the map: bowed to one side, and downward where it can be. */
export function string(a: [number, number], b: [number, number], steps = 40): [number, number][] {
	const SQUASH = 0.76; // a degree of longitude over a degree of latitude, near New York
	const dx = (b[0] - a[0]) * SQUASH, dy = b[1] - a[1], down = dx > 0 ? 1 : -1;
	const mid = [(a[0] + b[0]) / 2 + (dy * 0.36 * down) / SQUASH, (a[1] + b[1]) / 2 - dx * 0.36 * down];
	return Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps, u = 1 - t;
		return [0, 1].map((k) => u * u * a[k] + 2 * u * t * mid[k] + t * t * b[k]) as [number, number];
	});
}

function load<T>(key: string): T[] {
	try {
		const kept = JSON.parse(localStorage.getItem(key) ?? '[]');
		return Array.isArray(kept) ? kept : [];
	} catch { return []; }
}
/** False when the browser refuses storage, so the page can say so. */
function keep(key: string, items: unknown[]): boolean {
	try { localStorage.setItem(key, JSON.stringify(items)); return true; } catch { return false; }
}
/** A story nobody has published after 14 days is not going to be, so its copy goes. */
export const recent = (mine: Mine[], now: number) => mine.filter((m) => now - Date.parse(m.created_at) < 14 * 86_400_000);
export const keepMine = (mine: Mine[]) => keep('third-plaza:mine', mine);
/** Copies older than 14 days are taken off the device, and not only left out. */
export function loadMine(): Mine[] {
	const all = load<Mine>('third-plaza:mine'), left = recent(all, Date.now());
	if (left.length < all.length) keepMine(left);
	return left;
}
/** Where deals start from: "me", or a neighborhood of the city it was chosen in. Only the choice is kept, never where they are. */
export function loadStart(): string { const [from, city] = load<string>('third-plaza:from'); return typeof from === 'string' && (from === 'me' || city === CITY.slug) ? from : ''; }
export const keepStart = (from: string) => keep('third-plaza:from', from ? [from, CITY.slug] : []);
/** The minutes somebody can say they have. Nothing kept, or anything else, is no limit. Only the choice is kept. */
export const SPARES = [30, 60, 90];
export const loadSpare = (): number => { const [n] = load<number>('third-plaza:spare'); return SPARES.includes(n) ? n : 0; };
export const keepSpare = (n: number) => keep('third-plaza:spare', n ? [n] : []);
/** Places dealt on this device, the newest last, so that the next visit does not start with the same ones. */
export const loadDealt = () => load<string>('third-plaza:dealt');
export const keepDealt = (ids: string[]) => keep('third-plaza:dealt', ids);
export const loadSaved = () => load<string>('third-plaza:saved');
export const keepSaved = (ids: string[]) => keep('third-plaza:saved', ids);

/** Something somebody means to try at a place, kept on this device until they finish with it. `id` is a story's, or "book-3@n123". `shown` is when we last asked how it went, `asked` when they last answered, `went` that they did, `told` that they left a note. `on` is the time they picked, if they picked one. `where` lets static/plan.html show the way without a connection. A stop of a hop that was taken whole has the code of that hop as `hop`, and as `minute` when they would get there, in minutes from 1970, which is also its place in the order. */
export type Plan = { id: string; place: string; text: string; story?: string; at: number; where?: Pick<Place, 'name' | 'street' | 'area' | 'hours' | 'at'>; asked?: number; shown?: number; went?: true; told?: true; on?: number; hop?: string; minute?: number };
const HOUR = 3_600_000, WEEK_MS = 7 * 24 * HOUR;
export const loadPlans = () => load<Plan>('third-plaza:plans').filter((p) => typeof p?.id === 'string' && typeof p.text === 'string' && typeof p.place === 'string');
export const keepPlans = (plans: Plan[]) => keep('third-plaza:plans', plans);
/** When somebody could first have gone: when the plan was made, or once the place opened after that. Read by the hour. */
const began = (p: Plan, now: number): number => { let t = Math.max(p.at, p.on ?? 0); while (t <= now && openNow(p.where?.hours, new Date(t)) === false) t += HOUR; return t; };
/** The oldest plan here worth asking about: possible for at least two hours, not asked about for a week, and not so long ago that the question is odd. A question stays for an hour, so that it does not go while somebody looks at the map. */
export const due = (plans: Plan[], now: number, here: (p: Plan) => boolean = () => true): Plan | undefined =>
	{
		// One question left alone keeps the others waiting too. A time still to come is from a clock that was wrong.
		const left = plans.find((p) => p.shown && p.shown <= now && now - p.shown < WEEK_MS && !p.went && !((p.asked ?? 0) >= p.shown));
		if (left && now - left.shown! >= HOUR) return;
		// One question a day is plenty, however many plans there are.
		if (plans.some((p) => p.asked && p.asked <= now && now - p.asked < 20 * HOUR)) return;
		return (left ? [left] : plans).filter((p) => here(p) && !p.told && !p.went && (!p.asked || p.asked > now || now - p.asked >= WEEK_MS) && now - p.at < 30 * 24 * HOUR && now - began(p, now) >= 2 * HOUR).sort((a, b) => a.at - b.at)[0];
	};
export const planHref = (p: Plan): string => (p.story ? `${ROOT}?story=${p.story}&card=1` : `${ROOT}?go=${p.place}&try=${p.id.split('@')[0]}&card=1`);

/** The least time a place must still be open for us to send somebody there, and the time we would rather have. */
export const LEFT = 45;
const RATHER = 90;
/** Minutes to walk a mile as a straight line is measured. A mile of streets takes about 20, and on a grid the streets are about a quarter longer than the line. One pace for all of it: the hours left when somebody gets there, the time they said they have, and what the card says. */
const WALK = 25;
/** What a card says of a walk, going by the miles as the card writes them. */
export const strolled = (far: number): number => Math.round(Number(far.toFixed(1)) * WALK);
/** The shortest stay worth going out for, in minutes. */
export const STAY = 20;
/** How a visit fits the minutes somebody has: the walk each way as the card estimates it, and the minutes that leaves at the place, which end early when it closes first (`shut`). `left` is the minutes until it closes. `far` is in miles, and null when there is no start to walk from, so that no walk is counted. Null when less than STAY is left there. */
export function fit(spare: number, left: number, far: number | null): { walk: number | null; there: number; shut: boolean } | null {
	const walk = far === null ? null : strolled(far), free = spare - 2 * (walk ?? 0), open = left - (walk ?? 0);
	return Math.min(free, open) >= STAY ? { walk, there: Math.min(free, open), shut: open < free } : null;
}
/** Some corner shops are mapped as cafes. They stay on the map, but nobody is sent to one by surprise. */
const shop = (p: Place) => p.kind === 'cafe' && /\b(market|juice|deli)\b/i.test(p.name);
/** Where board games are for sale rather than for playing. */
const SELLS: Kind[] = ['book', 'music', 'museum', 'gallery'];
const OFTEN: Record<Kind, number> = { cafe: 4, book: 3, library: 2, game: 1, bar: 2, museum: 2, gallery: 1, music: 1, chess: 0 };
/** Nobody is sent to a bar by surprise from five in the morning until five in the afternoon, unless they ask for one. */
const early = (now: Date) => { const { minute } = cityTime(now); return minute >= 300 && minute < 1020; };

export type Want = Partial<Pick<Asked, 'kinds' | 'refused' | 'areas' | 'avoid' | 'borough' | 'things' | 'without' | 'young'>> & {
	mood?: Eight | null;
	/** Places by how well they suit the mood, best first. */
	order?: string[];
	/** Where the person is, if they pressed for it. A neighborhood they name comes before it. */
	from?: [number, number] | null;
	/** The minutes they have, when they said: 30, 60 or 90. The walk there and back and a stay of STAY or more must fit. */
	spare?: number;
	/** The deal is for a later time. Then only hours that can be read for that very day count, never a guess, and none that nobody has looked at for years. */
	ahead?: boolean;
	/** The device only knows roughly where they are, so no walk from there is counted against the minutes they have. */
	rough?: boolean;
	/** Places already dealt on this visit, the newest last. */
	not?: string[];
	/** Places dealt on this device before. They wait until the rest of what fits has been dealt. */
	seen?: string[];
	/** Names of the suggestions already dealt. */
	tried?: string[];
	/** Somebody to meet, when the place has to fit two people: the neighborhood they start from, its middle, and the minutes they have. It goes with a neighborhood in `areas` and with `spare`, which are the first person's. */
	both?: { name: string; at: [number, number]; spare: number };
	/** Told what was looked at when nothing is found, so that a page can show where the places went. */
	missed?: (miss: Pick<Dealt, 'steps' | 'out'>) => void;
	random?: () => number;
};
/** `as` is what a count depends on: a distance, a neighborhood, a kind or how many things. */
/** Kinds where only a place or two has moods. Keeping to those would give everybody the same bar. */
export const moodless = (k: Kind): boolean => ['bar', 'museum', 'gallery', 'music'].includes(k);
export type Step = { what: 'all' | 'open' | 'shop' | 'no' | 'borough' | 'walk' | 'time' | 'both' | 'dry' | 'chair' | 'paid' | 'kind' | 'games' | 'things' | 'fresh' | 'again' | 'near' | 'long' | 'mood' | 'inside' | 'nearest' | 'best' | 'drawn' | 'branch'; n: number; as?: string | number };
/** A dealt place, what to try there, and what had a part in choosing it. */
export type Dealt = {
	place: Place; name: string;
	kind: boolean; mood: boolean;
	/** The neighborhood it was measured from, and how far that is in miles. */
	area?: string; far?: number;
	/** When they said how long they have: those minutes, the walk each way (null when none was counted), the minutes left at the place, and whether that is because it closes first. */
	time?: { spare: number } & NonNullable<ReturnType<typeof fit>>;
	/** The same for the person they are meeting, from that person's own start. */
	their?: { spare: number } & NonNullable<ReturnType<typeof fit>>;
	/** Kinds they named, when this is not one of them. `spent` is true when that is because each one within reach has been dealt. */
	missing: Kind[]; spent: boolean;
	/** Things they asked for: those this place has, and those we found nowhere within reach. */
	things: string[]; lacking: string[];
	/** Of those it lacks: the ones nothing within reach has, whether only bars have them before evening, and whether every place with all of them has been dealt. */
	nowhere: string[]; barred: boolean; gone: boolean;
	/** Whether a kind they said no to has all of those. */
	spurned: boolean;
	/** True when only places with wheelchair access were looked at, since they need it and some are within reach. */
	able: boolean;
	/** How many places were left after each thing that had a part in this pick, in the order they were looked at. */
	steps: Step[];
	/** Where each place went: the number of the step in `steps` that left it out, or the number after the last for those that were still there when one was drawn. The place that was dealt is not in it. A map can show the same sifting the counts tell of, since both are written down in the same pass. */
	out: Map<string, number>;
	/** How many places the deal could have given: those left once everything they said, the hours and the walk were looked at, and before anything was chosen. */
	reach: number;
	/** The kind that sat out after coming up twice in a row, and how many of the last ones this device had not been dealt before, when that left fewer. */
	rested?: Kind; unmet?: number;
};

/** Numbers from 0 up to 1 that are the same every time for the same seed (this one is called mulberry32), so that a draw can be run again. */
export const seeded = (seed: number) => (): number => { let t = (seed = (seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
/** One place that is surely open for a while, and something to try there. Null when no place is. What they refused is never dealt. */
export function deal(places: Iterable<Place>, now: Date, { kinds = [], refused = [], areas = [], avoid = [], borough, things = [], without = [], mood, order, from, spare, ahead, rough, both, missed, not = [], seen = [], tried = [], random = Math.random }: Want = {}): Dealt | null {
	const centers = areas.length ? areas.map(([name, lng, lat]) => ({ name, at: [lng, lat] as [number, number] })) : from ? [{ name: undefined, at: from }] : [];
	const dry = early(now) && !kinds.includes('bar');
	const heard = new Set<string>();
	const list = [...places], lefts = new Map(list.map((p) => [p, ((!ahead || (!dated(p, now) && openFor(p.hours, now) !== null)) && openLikely(p, now)) || 0]));
	const no = (p: Place) => refused.includes(p.kind) || without.some((k) => holds(p, k)) || (avoid.length > 0 && (!p.area || avoid.includes(p.area)));
	// The time we would rather have is never longer than the time they have: somebody with half an hour has no use for 90 minutes of opening.
	const rather = Math.min(RATHER, spare ?? RATHER), paced = centers.length > 0 && !(rough && !areas.length);
	const reached = list.flatMap((place) => {
		if (not.includes(place.id)) heard.add(place.name);
		if (place.kind === 'chess' || shop(place) || without.some((k) => holds(place, k)) || (avoid.length && (!place.area || avoid.includes(place.area))) || (borough && !borough.areas.includes(place.area ?? ''))) return [];
		const left = lefts.get(place)!;
		if (left < LEFT) return [];
		const near = centers.map((c) => ({ ...c, far: miles(c.at, place.at) })).sort((a, b) => a.far - b.far)[0];
		const stay = left - (areas.length ? 0 : Math.min(near?.far ?? 0, 2) * WALK);
		// For two, a place is as far as the longer of their two walks.
		const theirs = both ? miles(both.at, place.at) : 0;
		return stay < LEFT ? [] : [{ place, stay, area: near?.name, far: near?.far ?? 0, span: Math.max(near?.far ?? 0, theirs), time: spare ? fit(spare, left, paced ? near!.far : null) : null, their: both ? fit(both.spare, left, theirs) : null }];
	});
	// The 45 minutes above stand whatever the limit is. The limit only takes away: a walk too long for it, or a place that closes before a stay worth going for.
	const every = (spare ? reached.filter((x) => x.time) : reached).filter((x) => !both || x.their);
	const open = every.filter((x) => !refused.includes(x.place.kind));
	type One = (typeof open)[number];
	const fair = open.filter((x) => !(dry && x.place.kind === 'bar'));
	// Only the better half for a mood can be said to suit it.
	const good = new Set(kinds.length && kinds.every(moodless) ? [] : order?.slice(0, Math.ceil(order.length / 2))), rank = new Map(order?.map((id, i) => [id, i]));
	const fresh = (x: One) => !not.includes(x.place.id), named = (x: One) => kinds.includes(x.place.kind), suits = (x: One) => good.has(x.place.id);
	// Each step is as far as we look before going further. Inside a named neighborhood comes before next to it.
	const inside = (x: One) => x.place.area === x.area && x.far <= 1, within = (n: number) => (x: One) => x.span <= n;
	// For two there is no inside: the first person's own neighborhood would win every time.
	const steps = !centers.length ? [[() => true]] : areas.length && !both ? [[inside, within(0.4), within(1)], [within(2)]] : [[within(0.5)], [within(1)], [within(2)]];

	type Found = { from: One[]; mood: boolean; far?: number; long?: boolean; ring?: number };
	function choose(some: One[]): Found | null {
		for (const step of steps) {
			const reach = some.filter(step.at(-1)!), long = reach.filter((x) => x.stay >= rather), pool = long.length ? long : reach;
			for (const test of [suits, () => true]) for (const [i, ring] of step.entries()) { const found = pool.filter((x) => test(x) && ring(x)); if (found.length) return { from: found, mood: test === suits, far: steps.indexOf(step), long: !!long.length, ring: i }; }
		}
		return null;
	}
	// A way in is no extra. With one within reach, nothing else is looked at, and with none, not a place that is known to have none.
	const need = things.includes('chair'), ramp = fair.filter((x) => holds(x.place, 'chair')), able = need && !!choose(ramp), maybe = fair.filter((x) => x.place.chair !== 'no');
	const seated = able ? ramp : need && maybe.length ? maybe : fair;
	// Somebody who asked for free is not sent where the map says it costs money, while anywhere else is within reach. A place that does not say may still charge, and the card says so.
	const unpaid = things.includes('free') ? seated.filter((x) => x.place.fee !== 'yes') : seated, all = unpaid.length ? unpaid : seated;
	/** Past two miles there is no choosing, only the nearest. */
	const closest = (some: One[]): Found | null => (some.length ? { from: [some.reduce((a, b) => (b.span < a.span ? b : a))], mood: false } : null);
	// The same way again, one thing at a time, to say how many were left after each. What changed nothing had no part. Each place that a step leaves out is written down with the number of that step.
	const trail: Step[] = [{ what: 'all', n: list.length }], ones = new Map(reached.map((x) => [x.place, x])), ready = new Set(seated), free = new Set(all), out = new Map<string, number>();
	let left = list;
	const sift = (what: Step['what'], test: (p: Place) => boolean, as?: Step['as']) => {
		const next = left.filter(test);
		if (next.length < left.length) { trail.push({ what, n: next.length, as }); const kept = new Set(next); for (const p of left) if (!kept.has(p)) out.set(p.id, trail.length - 1); }
		left = next;
	};
	const sifted = (what: Step['what'], test: (x: One) => boolean, as?: Step['as']) => sift(what, (p) => test(ones.get(p)!), as);
	sift('open', (p) => lefts.get(p)! >= LEFT);
	sift('shop', (p) => p.kind !== 'chess' && !shop(p));
	sift('no', (p) => !no(p));
	if (borough) sift('borough', (p) => borough.areas.includes(p.area ?? ''), borough.name);
	sift('walk', (p) => ones.has(p));
	if (spare) sifted('time', (x) => !!x.time, spare);
	if (both) sifted('both', (x) => !!x.their, both.spare);
	sift('dry', (p) => !(dry && p.kind === 'bar'));
	sifted('chair', (x) => ready.has(x), able ? 1 : 0);
	sifted('paid', (x) => free.has(x));
	const reach = left.length;
	const asked = all.filter(named), again = all.filter((x) => x.place.id !== not.at(-1));
	// Somebody who asked for a fireplace gets one if there is one within reach, in the kind of place they named if they named one.
	const likely = asked.length ? asked : all, held = (x: One) => things.filter((k) => holds(x.place, k)).length;
	// All of what they asked for, or else as much of it as there is.
	const wanted = () => { for (let n = things.length; n; n--) { const found = choose(likely.filter((x) => fresh(x) && held(x) === n)); if (found) return { ...found, by: [...(asked.length ? ['kind' as const] : []), 'fresh' as const], held: n }; } return null; };
	// There are few game cafes. A cafe or bar with games to play is the next best thing.
	const games = (x: One) => kinds.includes('game') && !!x.place.has?.includes('games') && !SELLS.includes(x.place.kind);
	const by = (found: Found | null, ...by: Step['what'][]) => found && { ...found, by, held: 0 };
	const got = wanted() ?? by(choose(asked.filter(fresh)), 'kind', 'fresh') ?? by(choose(all.filter((x) => games(x) && fresh(x))), 'games', 'fresh') ?? by(choose(all.filter(fresh)), 'fresh') ?? by(closest(asked.filter(fresh)), 'kind', 'fresh') ?? by(closest(all.filter(fresh)), 'fresh') ?? by(choose(again), 'again') ?? by(choose(all)) ?? by(closest(again), 'again') ?? by(closest(all));
	if (!got) { missed?.({ steps: trail, out }); return null; }

	for (const what of got.by) sifted(what, { kind: named, games, fresh, again: (x: One) => x.place.id !== not.at(-1) }[what as 'fresh'], what === 'kind' ? kinds.join() : undefined);
	if (got.held) sifted('things', (x) => held(x) === got.held, got.held < things.length ? 0 : 1);
	if (got.far === undefined) sifted('nearest', (x) => x === got.from[0]);
	else {
		sifted('near', steps[got.far].at(-1)!, (areas.length && !both ? [1, 2] : [0.5, 1, 2])[got.far]);
		if (got.long) sifted('long', (x) => x.stay >= rather, rather);
		if (got.mood) sifted('mood', suits);
		sifted('inside', steps[got.far][got.ring!], got.ring);
	}

	let pool = got.from;
	/** One more thing that left fewer. */
	const fewer = (what: Step['what'], next: One[], as?: string) => {
		if (next.length < pool.length) { trail.push({ what, n: next.length, as }); const kept = new Set(next); for (const x of pool) if (!kept.has(x)) out.set(x.place.id, trail.length - 1); }
		pool = next;
	};
	// A visit starts with nothing dealt, so without this the next one could open with the same places. Those wait until the others that fit have had their turn.
	const met = new Set(seen), unmet = (some: One[]) => { const left = some.filter((x) => !met.has(x.place.id)); return left.length ? left : some; };
	// Each kind is drawn afresh, so one could come up six times running. After two in a row it sits out a turn, when another kind fits.
	const [a, b] = not.slice(-2).map((id) => list.find((p) => p.id === id)?.kind);
	const varied = (some: One[]) => { const left = some.filter((x) => !a || a !== b || x.place.kind !== b); return left.length ? left : some; };
	let rested = false;
	if (got.mood) fewer('best', [...pool].sort((a, b) => rank.get(a.place.id)! - rank.get(b.place.id)!).slice(0, 8));
	else {
		// There are ten times as many cafes as bookstores, so the kind is drawn first, from the kinds that still have something new.
		const first = unmet(pool), live = varied(first), some = [...new Set(live.map((x) => x.place.kind))];
		rested = live.length < first.length;
		// The only bookstore open at eight in the morning would come up every morning.
		const often = (k: Kind) => OFTEN[k] * Math.min(1, live.filter((x) => x.place.kind === k).length / 4);
		let r = random() * some.reduce((s, k) => s + often(k), 0);
		const kind = some.find((k) => (r -= often(k)) < 0) ?? some[0];
		fewer('drawn', pool.filter((x) => x.place.kind === kind), kind);
	}
	// Among the eight that suit best, the better ones come up more often.
	// Another branch of the place they just saw feels like the same place again.
	const apart = pool.filter((x) => !heard.has(x.place.name));
	if (apart.length) fewer('branch', apart);
	// What the device has had, and the kind that came up twice, bear on the last draw too. The counts above stay as they are, since each is true.
	const whole = pool.length, last = unmet(pool);
	pool = varied(last);
	rested ||= pool.length < last.length;
	const draw = () => pool[Math.floor(random() * pool.length)];
	let one = draw();
	// Hours nobody has looked at for years get a second draw, so they come up less often.
	if (dated(one.place, now)) one = draw();
	// A place we know little about gives way once to one that people have said something about.
	else if (!one.place.has) { const next = draw(); if (next.place.has && !dated(next.place, now)) one = next; }
	// Whatever was still there when one was drawn went with the draw.
	for (const p of list) if (p !== one.place && !out.has(p.id)) out.set(p.id, trail.length);
	const here = things.filter((k) => holds(one.place, k)), play = games(one) && !here.includes('games') ? ['games'] : [], lacking = things.filter((k) => !here.includes(k));
	const wide = fair.some(named) ? fair.filter(named) : fair, nowhere = lacking.filter((k) => !choose(wide.filter((x) => holds(x.place, k))));
	// Nobody wants the patio on a January night or the fire in July, unless they asked for one.
	const wish = [...things, ...play], name = pickTry(one.place, random(), mood, wish, [...unkind(now), ...(late(one.place, now) ? ['near-1', 'near-2'] : []), ...tried]);
	const spurned = nowhere.length > 0 && !!choose(every.filter((x) => refused.includes(x.place.kind) && nowhere.every((k) => holds(x.place, k))));
	return { place: one.place, name, steps: trail, out, reach, ...(both && one.their && { their: { spare: both.spare, ...one.their } }), ...(rested && { rested: b }), ...(last.length < whole && { unmet: last.length }), spurned, able, things: [...here, ...play], lacking, nowhere, barred: dry && !kinds.length && nowhere.length > 0 && nowhere.every((k) => choose(open.filter((x) => x.place.kind === 'bar' && holds(x.place, k)))), gone: lacking.length > 0 && !!choose(likely.filter((x) => held(x) === things.length)), kind: named(one), mood: got.mood, ...(centers.length && { area: one.area, far: one.far }), ...(one.time && { time: { spare: spare!, ...one.time } }), missing: named(one) ? [] : kinds, spent: !named(one) && !!choose(asked) };
}

export const ONE: Record<Kind, string> = { book: 'a bookstore', cafe: 'a cafe', library: 'a library', game: 'a game cafe', bar: 'a bar', museum: 'a museum', gallery: 'a gallery', music: 'a record store', chess: 'a chess table' }, MANY: Record<Kind, string> = { book: 'bookstores', cafe: 'cafes', library: 'libraries', game: 'game cafes', bar: 'bars', museum: 'museums', gallery: 'galleries', music: 'record stores', chess: 'chess tables' };
export const either = (some: string[]) => (some.length > 2 ? `${some.slice(0, -1).join(', ')} or ${some.at(-1)}` : some.join(' or '));
/** A neighborhood the way people say it: "in the Mission", "near the Upper West Side", "in Harlem". */
export const the = (name: string) => (/^The /.test(name) ? `t${name.slice(1)}` : / (?:Side|District|Triangle|Addition|Mile|Corridor|Yard|Bronx)$|^(?:Gayborhood|Seaport|Waterfront|(?:Inner|Outer) (?:Sunset|Richmond)|(?:East|West) Village|(?:South|West) Loop|(?:Outer )?Mission|Tenderloin|Gold Coast|(?:North|South|West) End)$/.test(name) ? `the ${name}` : name);
/** "On the Upper West Side", "at MIT", "in Harlem". */
export const inside = (name: string) => `${name === 'MIT' ? 'at' : / (?:Side|Mile|Row)$|^(?:Waterfront|Staten Island|Roosevelt Island|City Island)$/.test(name) ? 'on' : 'in'} ${the(name)}`;
/** Whether the sight close by is more than about a minute away, after 10 pm. */
export const late = ({ by, at }: Place, now: Date): boolean => { const { minute } = cityTime(now); return !!by && (minute >= 1320 || minute < 360) && miles([by[2], by[3]], at) > 0.06; };
/** What not to suggest at this time of the year and the day: a fire in the warm months, sitting outside on a cold evening, and sitting outside at any hour from December to February, except in Los Angeles. ponytail: by the calendar and not the weather, so a warm day in January still gets no patio. */
export function unkind(now: Date): string[] {
	const { date, minute } = cityTime(now), month = new Date(date).getUTCMonth();
	return warmer(now) ? ['thing-fire'] : (month > 10 || month < 2 ? CITY.slug !== 'la' : (minute >= 1020 || minute < 300) && (month > 9 || month < 3)) ? ['thing-yard', 'thing-roof'] : [];
}

/** In an order of its own for each day, so that the same names are not always first. Corner shops stay out. */
export const shuffled = (places: Place[], now: Date): Place[] => places.filter((p) => !shop(p)).map((p) => ({ p, r: today(now, Number(p.id.slice(1)) || 0) })).sort((a, b) => a.r - b.r).map((x) => x.p);

/** June to September, when nobody wants to sit by a fire. */
const warmer = (now: Date): boolean => { const month = new Date(cityTime(now).date).getUTCMonth(); return month > 4 && month < 9; };
/** A number from 0 up to 1 that is the same for a whole day in this city and different on the next. */
const today = (now: Date, id = 0): number => ((cityTime(now).date / 86_400_000) * 0.618034 + id * 0.414214) % 1;
/** Something small to try at a place on the front page, the same one all day, and none that was `told` already. Nothing about a patio, which may be cold. */
export function daily(place: Place, now: Date, mood: Eight | null = null, told: string[] = []): string {
	// Not in step with the number that chose the place, or the chosen ones would get the same few things. Hence the square.
	const r = ((cityTime(now).date / 86_400_000) * 0.754878 + ((Number(place.id.slice(1)) || 0) % 9973) ** 2 * 0.56984) % 1;
	return pickTry(place, r, mood, [], [...told, 'thing-yard', 'thing-roof', ...(warmer(now) ? ['thing-fire'] : [])]);
}
/** A few places that are open for a while, one or two of each kind, from all over the city. The same ones all day for as long as they are open, and others tomorrow. */
export function few(places: Iterable<Place>, now: Date): Place[] {
	const open = [...places].filter((p) => (openLikely(p, now) ?? 0) >= LEFT);
	const kinds = (['book', 'cafe', 'library', 'museum', 'music', early(now) ? 'game' : 'bar'] as const).filter((k) => open.some((p) => p.kind === k)), each = kinds.length > 3 ? 1 : 2;
	return kinds.flatMap((kind) => {
		return shuffled(open.filter((p) => p.kind === kind), now).slice(0, each);
	});
}

/** An unfinished story lasts as long as the tab. */
export function loadDraft(): Draft {
	try {
		const kept = JSON.parse(sessionStorage.getItem('third-plaza:draft') ?? 'null');
		if (typeof kept?.body === 'string' && typeof kept.picks === 'object') return { ...blank(), ...kept };
	} catch { /* Blocked or spoiled storage means starting fresh. */ }
	return blank();
}
export function keepDraft(draft: Draft): void {
	try {
		if (draft.body || draft.started || draft.placeId) sessionStorage.setItem('third-plaza:draft', JSON.stringify(draft));
		else sessionStorage.removeItem('third-plaza:draft');
	} catch { /* The draft still lives in the page. */ }
}

/** Where the sight is that a suggestion is about. */
export function way({ at, by }: Pick<Place, 'at' | 'by'>): { says: string; href: string } | null {
	if (!by) return null;
	const [, , lng, lat] = by;
	const far = feet(miles(at, [lng, lat]));
	return { says: `${far[0].toUpperCase()}${far.slice(1)}.`, href: seen(lng, lat) };
}
/** "about 200 feet away". */
export const feet = (far: number): string => { const n = Math.round((far * 5280) / 50) * 50; return n < 100 ? 'right next door' : `about ${n} feet away`; };
export const seen = (lng: number, lat: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** Something to look for on the way to a place. Come too late, it would push the buttons out from under a finger, so then it stays away until the next time. */
export const sight = async (p: Place) => (typeof document === 'undefined' ? null : within(700, import('./Nearby.svelte').then(async (m) => ({ Nearby: m.default, found: await m.nearby(p) }))));
/** Each line of a count as its number and the rest, so that a page can stand the numbers in a column of their own. A line with no number has none. Here and not with the count itself, which is fetched with the first card. */
export const tally = (says: string): string[][] => says.split('\n').map((line) => /^([\d,]+|One)( .*)$/.exec(line)?.slice(1) ?? ['', line]);
