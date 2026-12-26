import type { Area, Kind, Part, Place, Story } from './data.ts';
import { ROOT } from './city.ts';
import type { Eight } from './moments.ts';
import { openFor, openNow } from './opening.ts';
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
	const rank = ({ place }: T) => { const is = openNow(place.hours, now); return is ? 0 : is === null ? 1 : 2; };
	return items.map((item) => ({ item, r: rank(item) })).sort((a, b) => a.r - b.r).map((x) => x.item);
}

/** Emails, phone numbers, web addresses and handles. The database checks most of these again. */
export const hasContact = (body: string): boolean =>
	/https?:\/\/|www\./i.test(body) || /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(body) || /([0-9][ ().+-]*){10}/.test(body)
	|| /(^|[\s(])@[a-z0-9_.]{2,}/i.test(body) || /\b[a-z0-9-]+\.[a-z]{2,}\/\S/i.test(body)
	|| /\b[a-z0-9-]+\.(com|net|org|info|io|shop|xyz|ru|nyc|app)\b/i.test(body);

/** Why somebody asks for a story to go, or says a place should not be here. The database has the same two lists. */
export const REASONS = {
	story: { wrote: 'I wrote it', about_me: 'It is about me', my_place: 'It is about my business', other: 'Something else' },
	place: { closed: 'It has closed', booking: 'You have to book or belong', no_seats: 'There is nowhere to sit', other: 'Something else' }
} as const;

export const KINDS: Record<Kind, string> = { book: 'Bookstore', cafe: 'Cafe', library: 'Library', game: 'Game cafe' };

/** The sentences of a note, exactly as written, so that one can go on the cover. */
export const sentences = (body: string): string[] => (body.match(/[^.!?…\n]+[.!?…]*["'”’)]*/g) ?? []).map((s) => s.trim()).filter((s) => [...s].length >= 2);

/** Splits words around the evidence phrase so it can be marked. */
export function around(body: string, quote: string): [string, string, string] {
	const at = quote ? body.indexOf(quote) : -1;
	return at < 0 ? [body, '', ''] : [body.slice(0, at), quote, body.slice(at + quote.length)];
}

/** Two strangers' notes about the same kind of moment in two places, one following the other. Made-up examples and waiting notes never count. */
export type Pair = { id: string; from: Story; to: Story };
export function pairs(all: (Story | Mine)[]): Pair[] {
	const real = new Map(all.filter((s): s is Story => !('waiting' in s) && !s.example).map((s) => [s.id, s]));
	return [...real.values()].flatMap((to) => {
		const from = real.get(to.joins ?? '');
		return from && from.place_id !== to.place_id && from.moment === to.moment && to.moment !== 'other' ? [{ id: to.id, from, to }] : [];
	});
}

/** The quoted words as a cover shows them: a capital to start, and the writer's own full stop if there was one. */
export function headline(s: Pick<Story, 'body' | 'quote'>): string {
	const stop = around(s.body, s.quote)[2][0] ?? '';
	return s.quote[0].toUpperCase() + s.quote.slice(1) + (/[.!?]/.test(stop) ? stop : '');
}

export const PAINT = ['#ff6a45', '#a9c8ff', '#ffcf45', '#9be3bd', '#ffb8d2', '#cdbbff'];
export type Drawing = 'seats' | 'two seats' | 'many seats' | 'cup and dice' | 'board' | 'dice' | 'open book' | 'stack' | 'book and cup' | 'cup and cookie' | 'two cups' | 'cup and notebook' | 'lamp';
const TABLE: Record<Kind, Drawing[]> = {
	game: ['cup and dice', 'board', 'dice'],
	book: ['stack', 'open book', 'book and cup'],
	cafe: ['cup and cookie', 'two cups', 'cup and notebook'],
	library: ['open book', 'lamp', 'stack']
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
// Any seed works. This one spreads the paints well over the first stories.
const SEED = 1253118;
/** The paint and drawing for a cover. The same kind and id always give the same pair. */
export function look(kind: Kind, id: string): { paint: string; drawing: Drawing } {
	let h = SEED;
	for (const c of kind + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	h = (h ^ (h >>> 15)) >>> 0;
	return { paint: PAINT[h % PAINT.length], drawing: TABLE[kind][Math.floor(h / PAINT.length) % 3] };
}

/** Directions, leaving the way of travel to the map app. */
export const directions = (p: Place) => `https://www.google.com/maps/dir/?api=1&destination=${p.at[1]},${p.at[0]}`;

export const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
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
export const about = (p: Place): string => [KINDS[p.kind], p.area].filter(Boolean).join(', ');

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
/** Open places, nearest first. When no hours are known, as on a holiday, `sure` is false and only places known to be closed are left out. */
export function nearest(places: Iterable<Place>, from: [number, number], now: Date): { sure: boolean; found: { place: Place; far: number }[] } {
	const all = [...places].map((place) => ({ place, far: miles(from, place.at), open: openNow(place.hours, now) })).sort((a, b) => a.far - b.far);
	const open = all.filter((x) => x.open);
	return { sure: open.length > 0, found: open.length ? open : all.filter((x) => x.open === null) };
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/['’.,]/g, '').replace(/-/g, ' ').toLowerCase();
const ALSO: Record<Kind, string> = { game: 'game cafe board games chess', book: 'bookstore bookshop books', cafe: 'cafe coffee shop', library: 'library libraries' };
/** Whether two words differ by at most one letter added, dropped, changed or swapped with its neighbor. */
export function oneOff(a: string, b: string): boolean {
	let i = 0, x = a.length, y = b.length;
	while (i < x && i < y && a[i] === b[i]) i++;
	while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
	return (x - i <= 1 && y - i <= 1) || (x - i === 2 && y - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}
/** Every typed word must be in the name, street, neighborhood or kind. When that finds fewer than three, words of four letters or more may have one typo. */
export function findPlaces(places: Iterable<Place>, query: string, limit = 20): Place[] {
	const q = plain(query.trim());
	if (!q) return [];
	const words = q.split(/\s+/);
	const all = [...places].map((p) => ({ p, name: plain(p.name), text: plain(`${p.name} ${p.street ?? ''} ${p.area ?? ''} ${ALSO[p.kind]}`) }));
	const exact = all.filter((x) => words.every((w) => x.text.includes(w)));
	const close = exact.length > 2 ? [] : all.filter((x) => !exact.includes(x) && words.every((w) => x.text.includes(w) || (w.length > 3 && x.text.split(/\s+/).some((t) => oneOff(w, t)))));
	const rank = ({ name }: { name: string }) => (name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2);
	const sorted = (some: typeof all) => some.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
	return [...sorted(exact), ...sorted(close)].slice(0, limit).map((x) => x.p);
}

/** Neighborhoods whose name starts with what was typed, or has a word that does. */
export function findAreas(areas: Area[], places: Iterable<Place>, query: string, limit = 3): Area[] {
	const q = plain(query.trim());
	if (q.length < 2) return [];
	const used = new Set([...places].map((p) => p.area));
	return areas.filter(([n]) => used.has(n) && (plain(n).startsWith(q) || plain(n).includes(` ${q}`))).sort((a, b) => Number(plain(b[0]).startsWith(q)) - Number(plain(a[0]).startsWith(q)) || a[0].localeCompare(b[0])).slice(0, limit);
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
export const loadMine = () => recent(load<Mine>('third-plaza:mine'), Date.now());
export const keepMine = (mine: Mine[]) => keep('third-plaza:mine', mine);
export const loadSaved = () => load<string>('third-plaza:saved');
export const keepSaved = (ids: string[]) => keep('third-plaza:saved', ids);

/** Something somebody means to try at a place, kept on this device until they finish with it. `id` is a story's, or "book-3@n123". `asked` is when we last asked how it went, `went` that they did, `told` that they left a note. */
export type Plan = { id: string; place: string; text: string; story?: string; at: number; asked?: number; went?: true; told?: true };
const HOUR = 3_600_000;
export const loadPlans = () => load<Plan>('third-plaza:plans').filter((p) => typeof p?.id === 'string' && typeof p.text === 'string' && typeof p.place === 'string');
export const keepPlans = (plans: Plan[]) => keep('third-plaza:plans', plans);
/** The oldest plan worth asking about: made at least two hours ago, not asked about today, and not so long ago that the question is odd. */
export const due = (plans: Plan[], now: number): Plan | undefined =>
	plans.filter((p) => !p.told && !p.went && now - p.at >= 2 * HOUR && (!p.asked || now - p.asked >= 20 * HOUR) && now - p.at < 30 * 24 * HOUR).sort((a, b) => a.at - b.at)[0];
export const planHref = (p: Plan): string => (p.story ? `${ROOT}?story=${p.story}&card=1` : `${ROOT}?go=${p.place}&try=${p.id.split('@')[0]}&card=1`);

/** The least time a place must still be open for us to send somebody there. */
const LEFT = 45;
/** Some corner shops are mapped as cafes. They stay on the map, but nobody is sent to one by surprise. */
const SHOP = /\b(market|juice|deli)\b/i;
const OFTEN: Record<Kind, number> = { cafe: 4, book: 3, library: 2, game: 1 };
const NAMED: Record<Kind, RegExp> = {
	game: /(?<!\b(?:no|not|without) )\b(?:board ?games?|games?|gaming|chess|checkers|dice|puzzles?)\b/i,
	library: /(?<!\b(?:no|not|without) )\blibrar(?:y|ies)\b/i,
	book: /(?<!\b(?:no|not|without) )\b(?:books|book ?(?:shops?|stores?))\b/i,
	cafe: /(?<!\b(?:no|not|without) )\b(?:coffee|cafes?|cafés?|espresso|latte|cappuccino|tea)(?![\p{L}])/iu
};
/** The kinds of place somebody named outright. "My book" is something to bring, so only "books" and shops count. */
export const named = (wish: string): Kind[] => (Object.keys(NAMED) as Kind[]).filter((k) => NAMED[k].test(wish));

/**
 * One place that is surely open for a while, and something to try there. Null when no place is.
 * `kinds` is what they named, and wins when one of those is open. `order` is places by how well they suit a wish, best first. `from` is where the person is, if they pressed for it. `not` is places already dealt.
 */
export function deal(places: Iterable<Place>, now: Date, { kinds = [], mood, order, from, not = [], random = Math.random }: { kinds?: Kind[]; mood?: Eight | null; order?: string[]; from?: [number, number] | null; not?: string[]; random?: () => number } = {}): { place: Place; name: string } | null {
	let open = [...places].filter((p) => !SHOP.test(p.name) && (openFor(p.hours, now) ?? 0) >= LEFT);
	if (from) { const near = open.filter((p) => miles(from, p.at) < 2); if (near.length) open = near; }
	const fresh = open.filter((p) => !not.includes(p.id));
	if (fresh.length) open = fresh;
	const asked = open.filter((p) => kinds.includes(p.kind));
	if (asked.length) open = asked;
	let best = false;
	if (order?.length) {
		const rank = new Map(order.map((id, i) => [id, i])), known = open.filter((p) => rank.has(p.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
		if (known.length) { open = known.slice(0, 8); best = true; }
	} else {
		// There are thirteen times as many cafes as bookstores, so the kind is drawn first.
		const kinds = [...new Set(open.map((p) => p.kind))];
		let r = random() * kinds.reduce((s, k) => s + OFTEN[k], 0);
		const kind = kinds.find((k) => (r -= OFTEN[k]) < 0) ?? kinds[0];
		open = open.filter((p) => p.kind === kind);
	}
	// Among the eight that suit best, the better ones come up more often.
	const place = open[Math.floor(random() ** (best ? 2 : 1) * open.length)];
	return place ? { place, name: pickTry(place.kind, random(), mood) } : null;
}

/** A few places that are open for a while, two of each kind, from all over the city. The same ones for the same moment. */
export function few(places: Iterable<Place>, now: Date, each = 2): Place[] {
	const open = [...places].filter((p) => !SHOP.test(p.name) && (openFor(p.hours, now) ?? 0) >= LEFT);
	return (['book', 'cafe', 'library'] as const).flatMap((kind) => {
		const some = open.filter((p) => p.kind === kind);
		return some.length <= each ? some : Array.from({ length: each }, (_, i) => some[Math.floor(((i + 0.5) * some.length) / each)]);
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
