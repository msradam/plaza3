import { MOMENT_KEYS } from '../moments.ts';
import { hasContact, PARTS } from '../ui.ts';
import { REASONS } from '../reasons.ts';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PLACE = /^[nwr][0-9]{1,15}$/;
/** Whole text of a fair length, counted in letters and not in bytes. The try box on About measures by the same rule as a note. */
export const text = (v: unknown, min: number, max: number): v is string =>
	typeof v === 'string' && v.isWellFormed() && !v.includes('\0') && [...v.trim()].length >= min && [...v].length <= max;
const one = (v: unknown, of: readonly string[]) => typeof v === 'string' && of.includes(v);
const id = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

export type Checked = { kind: 'story' | 'request'; entry: Record<string, unknown> } | { wrong: string };
const BAD: Checked = { wrong: 'Something in that was not right, so it was not saved.' };

/** Reads what a browser sent. Only the fields named here go any further. */
export function check(sent: unknown): Checked {
	if (typeof sent !== 'object' || sent === null) return BAD;
	const s = sent as Record<string, unknown>;
	if (!id(s.id)) return BAD;
	if (s.kind === 'story') {
		const { place_id, moment, body, quote, joins = null, started = null, day = null, part = null } = s;
		if (typeof place_id !== 'string' || !PLACE.test(place_id) || !one(moment, [...MOMENT_KEYS, 'other'])) return BAD;
		if (!text(body, 15, 400) || !text(quote, 2, 400) || !body.includes(quote)) return BAD;
		if (joins !== null && !id(joins)) return BAD;
		if (started !== null && !text(started, 5, 140)) return BAD;
		if (day !== null && !(Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)) return BAD;
		if (part !== null && !one(part, Object.keys(PARTS))) return BAD;
		if (hasContact(body) || (started && hasContact(started as string))) return { wrong: 'Your note was not saved. Please leave out emails, phone numbers, web addresses and @names.' };
		return { kind: 'story', entry: { id: s.id, place_id, moment, body, quote, joins, started, day, part } };
	}
	if (s.kind === 'request') {
		const { story_id = null, place_id = null, reason, note = null } = s;
		const about = story_id !== null ? 'story' : 'place';
		if (about === 'story' ? !id(story_id) || place_id !== null : typeof place_id !== 'string' || !PLACE.test(place_id)) return BAD;
		if (!one(reason, Object.keys(REASONS[about])) || (note !== null && !text(note, 1, 300))) return BAD;
		return { kind: 'request', entry: { id: s.id, story_id, place_id, reason, note } };
	}
	return BAD;
}
