// The later times a deal can be for. Fetched once the front page is up, since the first paint has no use for it. What a card says of such a time is in how.ts, which comes with the first card.
import { cityTime, holiday } from './opening.ts';

const MIN = 60_000, DAY = 24 * 60;
/** A time to deal for, as the minute it is, counted from 1970, and what the choice calls it. */
export type Later = { at: number; says: string };
/** The later times somebody can be dealt a place for, all by the city's own clock: this evening while it is before 5 pm, tomorrow morning and afternoon, and the coming Saturday when that is neither today nor tomorrow. A holiday is left out, since its hours are a guess. */
export function laters(now: Date): Later[] {
	const { day, minute, date } = cityTime(now), saturday = (12 - day) % 7;
	// On a day when the clocks change, a count of minutes is an hour off. The city's clock is read again and the hour put right.
	const at = (days: number, m: number) => { const t = Math.floor(+now / MIN) + days * DAY + m - minute; return t + m - cityTime(new Date(t * MIN)).minute; };
	return ([[0, 1110, 'This evening', minute < 1020], [1, 630, 'Tomorrow morning', true], [1, 840, 'Tomorrow afternoon', true], [saturday, 840, 'Saturday afternoon', saturday > 1]] as const)
		.filter(([days, , , offered]) => offered && !holiday(date + days * DAY * MIN)).map(([days, m, says]) => ({ at: at(days, m), says }));
}
