import { CITY } from './city.ts';
import type { Place } from './data.ts';

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY = 24 * 60, DAY_MS = DAY * 60_000;
type Span = [start: number, end: number];

const TOKEN = /\s*(?:(Mo|Tu|We|Th|Fr|Sa|Su)(?:\s?-\s?(Mo|Tu|We|Th|Fr|Sa|Su))?(?=[\s,])|(\d\d?):(\d\d)\s?-\s?(\d\d?):(\d\d)(?![\d+])|(off|closed)\b|(,))/y;

/** Minutes open on each day, Monday first. Null for any rule outside the common forms. */
export function parseWeek(raw: string): Span[][] | null {
	const week: Span[][] = DAYS.map(() => []);
	if (raw.trim() === '24/7') return DAYS.map(() => [[0, DAY]]);
	for (const rule of raw.split(';').map((r) => r.trim())) {
		if (!rule) continue;
		let days: number[] = [], spans: Span[] = [], off = false, before = ',', first = true;
		// A new rule after ";" replaces the days it names. A further group after "," adds to them.
		const apply = () => {
			if (!off && !spans.length) return false;
			for (const d of days.length ? days : DAYS.keys()) week[d] = off ? [] : first ? spans : [...week[d], ...spans];
			[days, spans, off, first] = [[], [], false, false];
			return true;
		};
		TOKEN.lastIndex = 0;
		while (TOKEN.lastIndex < rule.length) {
			const t = TOKEN.exec(rule);
			if (!t) return null;
			const kind = t[1] ? 'day' : t[3] ? 'time' : t[7] ? 'off' : ',';
			if (kind === ',') {
				if (before === ',' || before === 'off') return null;
			} else if (kind === 'day') {
				if (before !== ',') return null;
				if ((spans.length || off) && !apply()) return null;
				const a = DAYS.indexOf(t[1]), b = t[2] ? DAYS.indexOf(t[2]) : a;
				for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === b) break; }
			} else if (kind === 'time') {
				// A comma between days and their hours, as in "Mo, 10:00-12:00", is not a common form.
				if (off || before === 'time' || (before === ',' && days.length && !spans.length)) return null;
				const [h1, m1, h2, m2] = t.slice(3, 7).map(Number);
				const start = h1 * 60 + m1;
				let end = h2 * 60 + m2;
				if (h1 > 23 || m1 > 59 || m2 > 59 || end > 2 * DAY || end === start) return null;
				if (end < start) end += DAY;
				// "20:00-19:00" is somebody's slip of the finger, not a shop that shuts for an hour.
				if (end - start > 20 * 60 && end - start < DAY) return null;
				// "18:00-12:00" meant midnight, and "10:00-05:00" meant five in the afternoon. Only a late bar runs until five in the morning.
				if (end - start < DAY && (end > DAY + 300 || (end === DAY + 300 && h1 < 11))) return null;
				spans.push([start, end]);
			} else {
				if (before !== 'day') return null;
				off = true;
			}
			before = kind;
		}
		if (before === ',' || !apply()) return null;
	}
	return week.some((d) => d.length) ? week : null;
}

export function clock(minute: number): string {
	const m = minute % DAY;
	if (m === 0) return 'midnight';
	if (m === 720) return 'noon';
	const h = Math.floor(m / 60), mm = m % 60;
	return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

const clocks = new Map<string, Intl.DateTimeFormat>();
const clockIn = (timeZone: string) => new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
let last = { at: NaN, zone: '', time: { day: 0, minute: 0, date: 0 } };
/** The weekday with Monday as 0, the minute of the day, and the date as midnight UTC so it can be counted from. */
export function cityTime(now: Date): { day: number; minute: number; date: number } {
	// Thousands of places are asked about at one moment, and working out the city's clock is the slow part.
	if (last.at === now.getTime() && last.zone === CITY.zone) return last.time;
	let inCity = clocks.get(CITY.zone);
	if (!inCity) clocks.set(CITY.zone, (inCity = clockIn(CITY.zone)));
	const part = Object.fromEntries(inCity.formatToParts(now).map((p) => [p.type, p.value]));
	last = { at: now.getTime(), zone: CITY.zone, time: { day: LONG.indexOf(part.weekday), minute: Number(part.hour) * 60 + Number(part.minute), date: Date.UTC(+part.year, +part.month - 1, +part.day) } };
	return last.time;
}

/** US federal holidays, the weekday they are observed on, Christmas Eve and New Year's Eve. Takes a date as midnight UTC. */
export function holiday(date: number): boolean {
	const fixed = (ms: number) => { const d = new Date(ms); return ['1-1', '6-19', '7-4', '11-11', '12-25'].includes(`${d.getUTCMonth() + 1}-${d.getUTCDate()}`); };
	const d = new Date(date), month = d.getUTCMonth() + 1, n = d.getUTCDate(), weekday = d.getUTCDay(), nth = Math.ceil(n / 7);
	if (fixed(date) || (month === 12 && (n === 24 || n === 31))) return true;
	if (weekday === 1) return ['1-3', '2-3', '9-1', '10-2'].includes(`${month}-${nth}`) || (month === 5 && n > 24) || fixed(date - DAY_MS);
	if (weekday === 4) return month === 11 && nth === 4;
	return weekday === 5 && fixed(date + DAY_MS);
}

/** The span that is open now or opens next, in minutes from last midnight in the city. It starts at Infinity when it is closed now and a holiday comes before the next opening. Null when we cannot be sure. With `usual`, a holiday counts as any other day. */
function next(raw: string | undefined, now: Date, usual = false): { week: Span[][]; day: number; minute: number; start: number; end: number } | null {
	const week = raw ? parseWeek(raw) : null;
	if (!week) return null;
	const { day, minute, date } = cityTime(now);
	// Minutes counted from last midnight, from two days back to nine days on, with touching spans joined.
	const spans: Span[] = [], unknown: Span[] = [];
	for (let d = -2; d < 10; d++) {
		// "00:00-02:00" under Monday is the end of Sunday night, when Sunday runs up to midnight.
		const late = week[(day + d + 13) % 7].some(([, b]) => b === DAY), known = (n: number) => usual || !holiday(date + n * DAY_MS);
		for (const [a, b] of week[(day + d + 14) % 7]) (known(late && a === 0 && b <= 300 ? d - 1 : d) ? spans : unknown).push([a + d * DAY, b + d * DAY]);
	}
	const merged: Span[] = [];
	for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
		const last = merged.at(-1);
		if (last && a <= last[1]) last[1] = Math.max(last[1], b);
		else merged.push([a, b]);
	}
	const found = merged.find(([, end]) => end > minute);
	const [start, end] = found ?? [Infinity, Infinity], after = unknown.filter(([a, b]) => b > minute && a < start);
	if (start > minute && ((!usual && holiday(date)) || (!found && !after.length) || after.some(([a]) => a <= minute))) return null;
	return { week, day, minute, start: after.length ? Infinity : start, end };
}

/** The date it is, and until five in the morning the one before as well, because last night's hours still run. */
const tonight = ({ date, minute }: { date: number; minute: number }) => (minute < 300 ? [date, date - DAY_MS] : [date]);
export const isHoliday = (now: Date): boolean => holiday(cityTime(now).date);

/** Minutes until it closes. 0 when it is closed, and null when we cannot be sure. */
export function openFor(raw: string | undefined, now: Date, usual = false): number | null {
	const span = next(raw, now, usual);
	return span && (span.start <= span.minute ? span.end - span.minute : 0);
}
type Doors = Pick<Place, 'kind' | 'hours' | 'off'> & Parameters<typeof dated>[0];
const NAMED = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', weekday: 'short' });
/** Whether it says that it closes on today's holiday. */
const shutToday = ({ off }: Doors, now: Date): boolean => off === 1 || (!!off && tonight(cityTime(now)).some((date) => shutOn(off, date)));
function shutOn(off: string[], date: number): boolean {
	if (!holiday(date)) return false;
	const { month, day, weekday } = Object.fromEntries(NAMED.formatToParts(date).map((p) => [p.type, p.value]));
	// Those with a weekday fall late in the month, except in September and October. November 11 can be a Thursday too.
	return off.includes(`${month} ${day}`) || ((Number(day) > 14 || month === 'Sep' || month === 'Oct') && off.includes(`${month} ${weekday.slice(0, 2)}`));
}
/** Days on which the city's public libraries close and little else does. Chicago's keep Lincoln's Birthday and Pulaski Day. */
function noBooks({ kind }: Doors, date: number): boolean {
	const d = new Date(date), month = d.getUTCMonth(), n = d.getUTCDate();
	return kind === 'library' && CITY.slug === 'chicago' && ((month === 1 && n === 12) || (month === 2 && n < 8 && d.getUTCDay() === 1));
}
/** The same, and on a holiday what it would be on any other such day. Libraries close on holidays, and so do places that say so, so those stay null. */
export const openLikely = (p: Doors, now: Date): number | null => noBooks(p, cityTime(now).date) ? null : openFor(p.hours, now) ?? (p.kind === 'library' || shutToday(p, now) ? null : openFor(p.hours, now, true));
/** What every screen says about a place's hours: "Open until 5 pm", "Probably open until 5 pm" when nobody has looked at the hours for years, or on a holiday "Usually open until 5 pm" with `guess`. `open` is null when there is nothing to go by. */
export function doors(p: Doors, now: Date): { says: string; open: boolean | null; guess: boolean } {
	const sure = opening(p.hours, now), { date } = cityTime(now), ahead = p.kind === 'library' ? next(p.hours, now) : null;
	if (p.hours && noBooks(p, date)) return { says: 'Closed on holidays, as far as we know', open: false, guess: false };
	if (ahead && ahead.start > ahead.minute && ahead.start < Infinity && noBooks(p, date + Math.floor(ahead.start / DAY) * DAY_MS)) return { says: COMING, open: false, guess: false };
	// A list is where people skim, so the doubt is in the first word there too, and not only on the place's own page.
	if (sure) return { says: dated(p, now) ? sure.replace(/^Open /, 'Probably open ') : sure, open: openNow(p.hours, now), guess: false };
	const usual = opening(p.hours, now, true);
	if (!usual) return { says: `${p.hours ? 'Hours are unclear' : 'Hours not listed'}. Check before you go`, open: null, guess: false };
	if (p.kind === 'library' || shutToday(p, now)) return { says: `Closed ${p.kind === 'library' || p.off === 1 ? 'on holidays' : 'today'}, as far as we know`, open: false, guess: false };
	// Closed now, and the day it would open next is one it closes on.
	const { start, minute } = next(p.hours, now, true)!;
	if (start > minute && Array.isArray(p.off) && shutOn(p.off, cityTime(now).date + Math.floor(start / DAY) * DAY_MS)) return { says: COMING, open: false, guess: false };
	return { says: `Usually ${usual[0].toLowerCase()}${usual.slice(1)}`, open: openFor(p.hours, now, true)! > 0, guess: true };
}
/** Goes with every guess. Past midnight it is no longer the holiday, though last night's hours began on it. */
export const check = (now: Date): string => `${isHoliday(now) ? 'It’s a holiday' : 'Holiday hours may differ'}, so check before you go.`;
const COMING = 'Closed now. A holiday is coming, so hours may differ';
/** All of it in sentences, with how old the hours are. It starts with the words of `doors`, so a list and a place's page never disagree. */
export const hoursOf = (p: Doors, now: Date): string => {
	const { says, guess } = doors(p, now);
	return [says.replace(/^Open /, 'Open now, ').replace(/^Opens/, 'Closed now. Opens'), guess && check(now).slice(0, -1), dated(p, now)].filter(Boolean).join('. ').replace(/(?<=\. .*[^.])$/, '.');
};

/**
 * "Open until 11 pm" or "Opens at 10 am tomorrow", from OpenStreetMap opening hours. Null when we cannot be sure.
 * Hours that start on a holiday are unknown, but a night that began the day before still runs to its end.
 */
export function opening(raw: string | undefined, now: Date, usual = false): string | null {
	const span = next(raw, now, usual);
	if (!span) return null;
	const { week, day, minute, start, end } = span;
	const when = (at: number) => {
		const ahead = Math.floor(at / DAY);
		return ahead < 1 ? '' : ahead === 1 ? ' tomorrow' : ` ${LONG[(day + ahead) % 7]}`;
	};
	if (start === Infinity) return COMING;
	if (start > minute) return `Opens at ${clock(start)}${when(start)}`;
	if (week.every((d) => d.some(([a, b]) => a === 0 && b >= DAY))) return 'Open 24 hours';
	return `Open until ${clock(end)}${end - minute > DAY ? when(end) : ''}`;
}

export const openNow = (raw: string | undefined, now: Date): boolean | null => { const left = openFor(raw, now); return left === null ? null : left > 0; };

/** What we know about the age of hours that nobody has looked at for two years. Empty for newer ones. An edit to the map entry is not a check of its hours. */
export function dated({ hours, checked, edited }: { hours?: string; checked?: string; edited?: string }, now: Date): string {
	const [year, month] = (checked ?? edited ?? '').split('-').map(Number);
	if (!hours || !year || (now.getUTCFullYear() - year) * 12 + now.getUTCMonth() + 1 - month <= 24) return '';
	return checked ? `Hours checked ${new Date(Date.UTC(year, month - 1)).toLocaleString('en-US', { timeZone: 'UTC', month: 'long' })} ${year}.` : `These hours are from ${year} or before.`;
}
