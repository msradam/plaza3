import type { Place } from './data.ts';
import { cityTime, clock, dated, isHoliday, openNow, parseWeek } from './opening.ts';

const DAY = 24 * 60;
/** When the happy hour that is on now ends, as "7 pm". Empty unless the map's happy hours read the way opening hours do and cover this minute of today. One that runs past midnight is left out. */
export function happy(raw: string | undefined, now: Date): string {
	const { day, minute } = cityTime(now), end = (raw ? parseWeek(raw) : null)?.[day].find(([a, b]) => a <= minute && minute < b && b <= DAY)?.[1];
	return end ? clock(end) : '';
}
/** Whether today is the one day it stays open latest: until 7 pm or after, and an hour or more past every other day it opens, of which there are at least three. True from five in the morning until it closes. */
export function late(raw: string | undefined, now: Date): boolean {
	const week = raw ? parseWeek(raw) : null, { day, minute } = cityTime(now);
	// Hours from midnight on can be the end of the night before, and then no day's last hour is plain to read.
	if (!week || week.some((spans) => spans.some(([a]) => !a))) return false;
	const ends = week.map((spans) => Math.max(0, ...spans.map(([, b]) => b))), others = ends.filter((end, d) => d !== day && end);
	return minute >= 300 && minute < ends[day] && ends[day] >= 19 * 60 && others.length >= 3 && ends[day] - Math.max(...others) >= 60;
}
/** One more line that the map says in so many words, or nothing. The order is fixed: what is on now, then tonight, then the year it opened. The first two are read from hours, so they keep quiet on a holiday and when nobody has looked at the hours for two years. */
export function fact(p: Pick<Place, 'hours' | 'checked' | 'edited' | 'happy' | 'since'>, now: Date): string {
	const sure = !isHoliday(now) && !dated(p, now), until = sure && openNow(p.hours, now) ? happy(p.happy, now) : '';
	return until ? `Happy hour until ${until} today` : sure && late(p.hours, now) ? 'Tonight is its late night' : p.since ? `Opened in ${p.since}` : '';
}
/** What to know before going in, with the age the map gives in the place of our guess about bars. */
export const admits = ({ age }: Pick<Place, 'age'>, heads: string): string => (age ? `${age} and over. ${heads.replace(/^(?:May be )?\d+ and over\.\s*/, '')}`.trim() : heads);
