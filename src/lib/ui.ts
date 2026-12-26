import type { Kind, Part, Place, Story } from './data.ts';
import type { Eight, Moment } from './moments.ts';
import { openNow } from './opening.ts';

/** A visitor's own story, kept on this device until it has been read and published. */
export type Mine = Omit<Story, 'example'> & { example: false; waiting: true };
/** `picks` holds the place chosen on each form, by the address the form was opened from. `from` is the latest address. `sent` is the last try at saving, so another try is known to be the same story. */
export type Draft = { placeId: string | null; body: string; started: string; day: number | null; part: Part | null; choice: Moment | null; joining: string | null; from: string | null; picks: Record<string, string | null>; sent: { id: string; of: string } | null };
export const blank = (): Draft => ({ placeId: null, body: '', started: '', day: null, part: null, choice: null, joining: null, from: null, picks: {}, sent: null });

/** The place a form starts with. A followed link decides; a reload or Back keeps what the person last had there. */
export function arrive(draft: Draft, story: string | null, place: string | null, followed: boolean): Draft {
	const from = `${story ?? ''}/${place ?? ''}`;
	const picks = draft.from === null ? draft.picks : { ...draft.picks, [draft.from]: draft.placeId };
	const placeId = !followed && from in picks ? picks[from] : (place ?? (draft.body.trim() ? draft.placeId : null));
	// A choice made against one story should not carry over to another.
	return { ...draft, from, picks, placeId, joining: story, choice: draft.joining === story ? draft.choice : null };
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

/** Each moment as a note about reviews, read as "Somebody was remembered in 12 of 40". */
export const PENCIL_SAYS: Record<Eight, string> = {
	reciprocity: 'Somebody was remembered',
	communication_activity: 'People got talking',
	relationship_initiation: 'Somebody met someone',
	equalizer: 'Anyone could take part',
	active_passive: 'Somebody stayed a while',
	playful_mood: 'People laughed',
	cognitive_separation: 'It was a break',
	people_over_place: 'Somebody came for the people'
};

/** Splits words around the evidence phrase so it can be marked. */
export function around(body: string, quote: string): [string, string, string] {
	const at = quote ? body.indexOf(quote) : -1;
	return at < 0 ? [body, '', ''] : [body.slice(0, at), quote, body.slice(at + quote.length)];
}

/** The quoted words as a cover shows them: a capital to start, and the writer's own full stop if there was one. */
export function headline(s: Pick<Story, 'body' | 'quote'>): string {
	const stop = around(s.body, s.quote)[2][0] ?? '';
	return s.quote[0].toUpperCase() + s.quote.slice(1) + (/[.!?]/.test(stop) ? stop : '');
}

export const PAINT = ['#ff6a45', '#a9c8ff', '#ffcf45', '#9be3bd', '#ffb8d2', '#cdbbff'];
export type Drawing = 'cup and dice' | 'board' | 'dice' | 'open book' | 'stack' | 'book and cup' | 'cup and cookie' | 'two cups' | 'cup and notebook' | 'lamp';
const TABLE: Record<Kind, Drawing[]> = {
	game: ['cup and dice', 'board', 'dice'],
	book: ['stack', 'open book', 'book and cup'],
	cafe: ['cup and cookie', 'two cups', 'cup and notebook'],
	library: ['open book', 'lamp', 'stack']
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

/** A slack line between two points, like string laid on the map: bowed to one side, and downward where it can be. */
export function string(a: [number, number], b: [number, number], steps = 40): [number, number][] {
	const SQUASH = 0.76; // a degree of longitude over a degree of latitude, at New York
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

/** Somebody means to go to `place` and do what `story` did, decided at `at`. Kept on this device only. */
export type Plan = { story: string; place: string; at: number };
const HOUR = 3_600_000;
export const loadPlans = () => load<Plan>('third-plaza:plans');
export const keepPlans = (plans: Plan[]) => keep('third-plaza:plans', plans);
/** The oldest plan worth asking about: made at least two hours ago, and not so long ago that the question is odd. */
export const due = (plans: Plan[], now: number): Plan | undefined =>
	plans.filter((p) => now - p.at >= 2 * HOUR && now - p.at < 30 * 24 * HOUR).sort((a, b) => a.at - b.at)[0];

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
