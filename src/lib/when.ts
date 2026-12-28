// Picking a time for one visit, and the calendar file for it. All of it happens in the browser.
import { CITY } from './city.ts';
import type { Place } from './data.ts';
import { cityTime, clock, holiday, LONG, openFor, openLikely } from './opening.ts';
import { LEFT, unkind } from './ui.ts';

const HOUR = 3_600_000, DAY_MS = 24 * HOUR;
export type Time = { at: number; says: string };
/** Up to three whole hours today and up to three other days this week, all in the city's own time. Only when the hours can be read for that very day, so never on a guess, and the place is open for at least 45 minutes more. */
export function times(place: Place, now: Date, id = ''): { today: Time[]; later: Time[]; /** Holidays in the next four days, which are left out because the hours may differ. */ closed: string[] } {
	const { date } = cityTime(now), days = new Map<number, { at: number; day: number; minute: number }[]>();
	// The reminder is half an hour before, so nothing sooner than an hour from now.
	for (let at = Math.ceil((+now + HOUR) / HOUR) * HOUR; at < +now + 7 * DAY_MS; at += HOUR) {
		const then = new Date(at), t = cityTime(then);
		if (t.minute < 540 || t.minute > (place.kind === 'bar' ? 1380 : 1260) || t.date - date > 6 * DAY_MS || (place.kind === 'bar' && t.minute < 1020) || unkind(then).includes(id)) continue;
		if ((openFor(place.hours, then) ?? 0) < LEFT || (openLikely(place, then) ?? 0) < LEFT) continue;
		days.set(t.date, [...(days.get(t.date) ?? []), { at, day: t.day, minute: t.minute }]);
	}
	// The line does not suit any of these hours, but the place does.
	if (id && !days.size) return times(place, now);
	const today = days.get(date) ?? [], off = [1, 2, 3, 4].map((n) => date + n * DAY_MS).filter((d) => holiday(d) && !days.has(d));
	days.delete(date);
	// After work in the week and early in the afternoon at the weekend, or the nearest hour to that.
	const best = [...days].map(([on, hours]) => { const free = hours[0].day > 4 ? 840 : 1080, one = [...hours].sort((a, b) => Math.abs(a.minute - free) - Math.abs(b.minute - free))[0]; return { ...one, on }; });
	// The first day that works, then the weekend, then the rest.
	const later = [...best.slice(0, 1), ...best.slice(1).sort((a, b) => Number(b.day > 4) - Number(a.day > 4))].slice(0, 3).sort((a, b) => a.at - b.at);
	return {
		closed: later.length ? off.map((d) => LONG[(new Date(d).getUTCDay() + 6) % 7]) : [],
		today: [...new Set([0, Math.floor((today.length - 1) / 2), today.length - 1])].flatMap((i) => (today[i] ? [{ at: today[i].at, says: clock(today[i].minute) }] : [])),
		later: later.map(({ at, day, minute, on }) => ({ at, says: `${on - date === DAY_MS ? 'Tomorrow' : LONG[day]}, ${clock(minute)}` }))
	};
}
/** "Tomorrow, 6 pm", for a time that was picked before. */
export function named(at: number, now: Date): string {
	const { date } = cityTime(now), t = cityTime(new Date(at));
	return `${t.date === date ? 'Today' : t.date - date === DAY_MS ? 'Tomorrow' : LONG[t.day]}, ${clock(t.minute)}`;
}

/** The rules for summer time are the same in all seven cities: from the second Sunday in March to the first in November. */
const RULES: Record<string, [name: string, winter: number]> = { 'America/New_York': ['E', 5], 'America/Chicago': ['C', 6], 'America/Los_Angeles': ['P', 8] };
const two = (n: number) => String(n).padStart(2, '0');
const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, '');
/** The city's own clock, as a calendar writes it. */
const local = (at: number) => { const { date, minute } = cityTime(new Date(at)); return `${stamp(date).slice(0, 9)}${two(Math.floor(minute / 60))}${two(minute % 60)}00`; };
const plain = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** A line may hold 75 bytes, and what is left goes on the next one after a space. */
function fold(line: string): string {
	let out = '', bytes = 0;
	for (const c of line) { const n = new TextEncoder().encode(c).length; if (bytes + n > 74) { out += '\r\n '; bytes = 1; } out += c; bytes += n; }
	return out;
}
export function calendar({ place, text, link, at, now }: { place: Place; text: string; link: string; at: number; now: number }): string {
	const [zone, winter] = RULES[CITY.zone], off = (h: number) => `-${two(h)}00`;
	const change = (kind: string, name: string, from: number, to: number, start: string, rule: string) => [`BEGIN:${kind}`, `TZNAME:${zone}${name}`, `TZOFFSETFROM:${off(from)}`, `TZOFFSETTO:${off(to)}`, `DTSTART:${start}`, `RRULE:FREQ=YEARLY;${rule}`, `END:${kind}`];
	return [
		'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//plaza3//A little plan//EN', 'CALSCALE:GREGORIAN',
		'BEGIN:VTIMEZONE', `TZID:${CITY.zone}`, ...change('DAYLIGHT', 'DT', winter, winter - 1, '20070311T020000', 'BYMONTH=3;BYDAY=2SU'), ...change('STANDARD', 'ST', winter - 1, winter, '20071104T020000', 'BYMONTH=11;BYDAY=1SU'), 'END:VTIMEZONE',
		'BEGIN:VEVENT', `UID:${place.id}-${at}@plaza3`, `DTSTAMP:${stamp(now)}`, `DTSTART;TZID=${CITY.zone}:${local(at)}`, `DTEND;TZID=${CITY.zone}:${local(at + LEFT * 60_000)}`,
		`SUMMARY:${plain(place.name)}`, `LOCATION:${plain([place.name, place.street, place.area, CITY.name].filter(Boolean).join(', '))}`, `DESCRIPTION:${plain(`${text}\n\nHours may change, so check before you go.\n${link}`)}`, `GEO:${place.at[1]};${place.at[0]}`, `URL:${link}`,
		'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${plain(place.name)}`, 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'
	].map((l) => `${fold(l)}\r\n`).join('');
}
