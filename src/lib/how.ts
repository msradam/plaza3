// Loaded with the first card, since the first page has no use for it.
import { CITY, ROOT } from './city.ts';
import type { Area, Kind, Place } from './data.ts';
import { MOMENTS } from './moments.ts';
import { cityTime, clock, holiday, LONG, openFor } from './opening.ts';
import { called } from './things.ts';
import { deal, either, inside, LEFT, MANY, middles, ONE, seeded, SPARES, STAY, strolled, the, type Dealt, type Step, type Want, moodless } from './ui.ts';

/** How a place was picked, in counts, one step to a line: "1,680 places in New York. 912 open for 45 minutes or more. One drawn." */
export const how = (...given: Parameters<typeof lines>): string => `${lines(...given).join('.\n')}.`;
/** A step that leaves out only a place or two of a hundred or more gets no line to itself. It is said with the step before it, in a line that gives the count after both, so every count stays true and none is spent on one place. */
const FEW = 2, CROWD = 100;
/** The line each step of a deal is said in, counted from 0. The first step is every place, and nothing is folded into that. */
const rows = (steps: Pick<Step, 'n'>[]): number[] => { let row = -1; return steps.map(({ n }, i) => (i > 1 && steps[i - 1].n >= CROWD && steps[i - 1].n - n <= FEW ? row : ++row)); };
/** Two steps in one line: "open for 45 minutes or more, after leaving out corner shops". */
const also = (first: string, then: string) => (!then.startsWith('after ') ? `${first}, and ${then}` : first.startsWith('after ') ? `${first}, and ${then.slice(6)}` : `${first}, ${then}`);
/** The same, a line at a time. The first lines stand for `steps` in that order, so a map can go through them: a line each, but for a step that is folded into the one before it. `drawn` is false when nothing was found, and then no draw is claimed. */
export function lines({ steps, rested, unmet }: Pick<Dealt, 'steps'> & Partial<Pick<Dealt, 'rested' | 'unmet'>>, city: string, { mood, areas = [], refused = [], young, both }: Pick<Want, 'mood' | 'areas' | 'refused' | 'young' | 'both'> = {}, drawn = true): string[] {
	const there = areas.map((a) => the(a[0])).join(' or '), long = (n: number) => (n === 0.5 ? 'half a mile' : n === 1 ? 'a mile' : `${n} miles`), off = (n: number) => `${long(n)}${there && ` of ${there}`}`;
	const says: Record<Step['what'], (as: never, n: number) => string> = {
		all: () => `places in ${city}`, open: () => `open for ${LEFT} minutes or more`, shop: () => 'after leaving out corner shops', no: () => `after leaving out ${young ? `${refused.length > 1 ? 'what you said no to, and ' : ''}bars, since a child is coming along` : 'what you said no to'}`, borough: (b: string) => inside(b), walk: () => 'with time left after the walk', time: (m: number) => `that fit in ${both ? `${m} minutes from ${there}` : `your ${m} minutes`}, with the walk there and back and ${STAY} minutes or more there`, both: (m: number) => `that also fit in ${m} minutes from ${the(both?.name ?? '')}`,
		dry: () => 'after leaving out bars, since it is before 5 pm', chair: (sure: number) => (sure ? 'with wheelchair access' : 'after leaving out those without wheelchair access'), kind: (k: string) => `after keeping to ${either(k.split(',').map((x) => MANY[x as Kind]))}`, games: () => 'with games to play',
		things: (all: number) => `with ${all ? '' : 'some of '}what you asked for`, fresh: () => 'you have not seen yet', again: () => 'apart from the one you just saw', paid: () => 'after leaving out places that charge to get in', near: (n: number) => (both ? `no more than ${long(n)} from either start` : `within ${off(n)}`), long: (m = 90) => `open for ${m} minutes or more`, mood: () => `that may be good ${mood ? MOMENTS[mood].good : ''}`,
		inside: (i: number) => (i ? `within ${off(0.4)}` : `in ${there}`), nearest: () => 'that is the nearest', best: () => 'that suit it best', drawn: (k: Kind, n: number) => `of them ${n === 1 ? ONE[k] : MANY[k]}, after drawing a kind at random`, branch: () => 'with another name than the last one'
	};
	const sat = rested && `${MANY[rested][0].toUpperCase()}${MANY[rested].slice(1)} sat this one out, after two in a row`;
	const to = rows(steps), told: { n: number; says: string }[] = [];
	for (const [i, { what, n, as }] of steps.entries()) { const words = says[what](as as never, n), before = told[to[i]]; told[to[i]] = { n, says: before ? also(before.says, words) : words }; }
	return [...told.map(({ n, says }) => `${n.toLocaleString('en-US')} ${says}`), sat, unmet && `${unmet.toLocaleString('en-US')} not dealt on this device before`, drawn && 'One drawn'].filter((x): x is string => !!x);
}
/** What a map needs to show a deal being made: the lines above, where each place went, and the place that came out, which is nothing when none did. All of it is the deal's own. */
export type Trace = { place: string; lines: string[]; steps: number; out: Map<string, number> };
export function trace(found: Pick<Dealt, 'steps' | 'out'> & Partial<Dealt>, city: string, want: Parameters<typeof lines>[2] = {}): Trace {
	// A place left out by a folded step goes with the line that step is said in. One that lost the draw has the number after the last step, and keeps the one after the last line.
	const to = rows(found.steps), steps = (to.at(-1) ?? -1) + 1;
	return { place: found.place?.id ?? '', lines: lines(found, city, want, !!found.place), steps, out: new Map([...found.out].map(([id, step]) => [id, to[step] ?? steps])) };
}
/** Past a mile and a half, which is half an hour on foot, few would call it a walk, so only the miles are said. */
const STROLL = 1.2;
/** How far a card's place is from where deals start, with the walk when it is one: "0.4 miles from you, about 8 minutes on foot". `from` is "you", or "the middle of NoHo". */
export function farFrom(far: number, from = 'you'): string {
	return far < 0.05 ? `Right ${from === 'you' ? 'by you' : `in ${from}`}` : [`${far.toFixed(1)} miles from ${from}`, onFoot(far)].filter(Boolean).join(', ');
}
/** The walk alone, going by the miles as the card says them. Empty when it is no walk, or no distance. */
export function onFoot(far: number): string {
	const n = Number(far.toFixed(1));
	return n >= 0.1 && n <= STROLL ? `about ${strolled(far)} minutes on foot` : '';
}
/** The card's line for somebody who said how long they have. Every number is the dealer's own: the walk as the card estimates it, and the minutes that leaves at the place. */
export function timed({ spare, walk, there, shut }: NonNullable<Dealt['time']>): string {
	// From the whole city, or from a spot the device only knows roughly, there is no walk to put a number on.
	if (walk === null) return `No walk is counted here. It ${shut ? `closes first, after ${there} of your ${spare} minutes` : `is open for all ${spare} of your minutes`}.`;
	return `${walk ? `About ${walk} minutes each way on foot` : 'No walk to speak of'}. ${shut ? 'It closes first, which' : 'That'} leaves ${there} minutes there.`;
}
const DAY = 24 * 60, DAY_MS = DAY * 60_000;
/** A later minute in words: "today at 6:30 pm", "tomorrow at 10:30 am" or "Saturday at 2 pm". when.ts has `named` for the same days, but it comes with the calendar file, which a card that nobody has taken along does not need. */
export function on(minute: number, now: Date): string {
	const t = cityTime(new Date(minute * 60_000)), days = (t.date - cityTime(now).date) / DAY_MS;
	return `${['today', 'tomorrow'][days] ?? LONG[t.day]} at ${clock(t.minute)}`;
}
/** What a card says where "Open now" would be, when it was dealt for a later minute. Empty when that minute has come, is over a week off or falls on a holiday, or when the listed hours do not say it is open then for 45 minutes or more. The card then says what it says of now. */
export function opens(place: Pick<Place, 'hours'>, minute: number, now: Date): string {
	const then = new Date(minute * 60_000), t = cityTime(then), ahead = +then - +now;
	const left = ahead > 0 && ahead < 8 * DAY_MS && !holiday(t.date) ? (openFor(place.hours, then) ?? 0) : 0;
	return left < LEFT ? '' : `Open ${on(minute, now)}${left < DAY ? `, until ${clock(t.minute + left)}` : ''}, by its listed hours. Check before you go.`;
}
/** The least time that finds a place when theirs found none: more minutes, or 0 for no limit. Undefined when no amount of time does. */
export function roomier(places: Iterable<Place>, at: Date, given: Want): number | undefined {
	return roomy(places, at, given)?.more;
}
/** The same, with how many places that much time leaves to choose from, by the deal's own count. */
export function roomy(places: Iterable<Place>, at: Date, given: Want): { more: number; reach: number } | undefined {
	const list = [...places];
	for (const n of [...SPARES, 0]) { const found = (!n || n > given.spare!) && deal(list, at, { ...given, spare: n || undefined, missed: undefined }); if (found) return { more: n, reach: found.reach }; }
}
/** Sights so large that a mile from the middle can still be inside them. */
const BIG = new Set(['Central Park', 'Prospect Park', 'Griffith Park', 'Golden Gate Park', 'Discovery Park', 'FDR Park', 'Venice Beach', 'The Walk of Fame', 'The Magnificent Mile', 'Navy Pier']);
/** Why this place, naming only what had a part in choosing it. Empty when nothing they said did. */
export function reason({ place, kind, mood, area, far, missing, spent, things, lacking, nowhere, barred, gone, spurned, able, time, steps }: Dealt, { kinds = [], refused = [], borough, mood: felt, city, has, rough, slot }: Pick<Want, 'kinds' | 'refused' | 'borough' | 'mood'> & { city: string; /** The device only knew roughly where they are, so a distance would be made up. */ rough?: boolean; /** The kinds this city has at all. */ has: Set<Kind>; /** The later time the deal was for, in words: "tomorrow at 10:30 am". */ slot?: string }): string {
	// What we did not find was looked for inside the minutes they have, when those left places out.
	const by = `${area ? `near ${the(area)}` : far !== undefined ? 'near you' : borough ? inside(borough.name) : slot || 'right now'}${time && steps.some((s) => s.what === 'time') ? ` within your ${time.spare} minutes` : ''}`;
	const where = far === undefined ? (borough ? inside(borough.name) : '') : area && far <= (BIG.has(area) ? 2 : 1) ? place.area === area ? inside(area) : `near ${the(area)}` : rough && !area ? (far < 2 ? 'near you' : `about ${Math.round(far)} miles from you`) : far < 0.1 ? 'right by you' : `${far.toFixed(1)} miles from ${area ? the(area) : 'you'}`;
	const none = missing.filter((k) => !has.has(k)), shut = missing.filter((k) => has.has(k)), names = (some: Kind[]) => either(some.map((k) => MANY[k]));
	const no = kinds.length ? `no ${names(kinds)}` : 'nowhere', wanted = (some: string[]) => called(some).replace('dogs being welcome', 'a welcome for dogs'), both = wanted([...things, ...lacking]);
	const short = gone ? `You have seen the ${kinds.length ? names(kinds) : 'places'} with ${both} open ${by}.`
		: barred ? `Before 5 pm we only know of bars with ${wanted(nowhere)}${by === 'right now' ? '' : ` ${by}`}. Ask for a bar if that is fine.`
			: nowhere.length ? `We found ${no} with ${wanted(nowhere)} open ${by}${spurned ? ', apart from what you said no to' : ''}.` : `We found ${no} open ${by} with ${both} together.`;
	// One nearby may be open and known to have no way in, so it is never said that there is none at all.
	const bare = missing.length > 0 && lacking.includes('chair'), ramps = able ? ' with wheelchair access' : '';
	const sorry = [none.length && `We have no ${names(none)} in ${city}.`, shut.length && (spent ? `You have seen the ${names(shut)}${ramps} open ${by}.` : `We found no ${names(shut)}${bare ? ', or anywhere else, with wheelchair access' : ramps} open ${by}.`), lacking.length && !missing.length && short, bare && (spent || !shut.length) && `We found nowhere with wheelchair access open ${by}.`];
	const what = kind ? (things.includes('comics') ? 'a comic shop' : things.includes('brew') ? 'a brewery' : ONE[place.kind]) : missing.length ? `Here is ${ONE[place.kind]}` : refused.length ? `Not ${either(refused.map((k) => ONE[k]))}` : where ? ONE[place.kind] : '';
	// They named a kind and a mood, and we have no moods for the ones that are open.
	const dark = !mood && felt && kind && moodless(place.kind) && !things.length && !lacking.length ? `We cannot tell which ${MANY[place.kind]} suit a mood.` : '';
	const guess = mood && felt ? `${what ? 'Maybe good' : 'Something that may be good'} ${MOMENTS[felt].good}.` : '';
	const main = [what, where].filter(Boolean).join(what.startsWith('Not') && where ? ', ' : ' ');
	// A rooftop does for a patio, and it is people who mentioned it.
	const seen = things.map((k) => (k === 'yard' && !place.out && !place.has?.includes(k) ? 'roof' : k)).filter((k) => place.has?.includes(k)), onMap = things.filter((k) => k !== 'games' && k !== 'comics' && k !== 'brew' && !(k === 'free' && place.fee !== 'no') && !place.has?.includes(k) && !(k === 'yard' && !place.out));
	const there = [things.includes('free') && place.kind === 'library' && 'Anybody can walk into a library for free.', seen.length && `People have mentioned ${called(seen)}.`, onMap.length && `The map lists ${called(onMap.map((k) => (k === 'yard' ? 'out' : k)))}.`];
	return [...sorry, main && `${main[0].toUpperCase()}${main.slice(1)}${missing.length ? ' instead' : ''}.`, ...there, guess, dark].filter(Boolean).join(' ');
}

/** What it takes to deal a card again anywhere: a seed, the minute it was dealt at, counted from 1970, where it starts, which is nothing for the whole city or the name of a neighborhood, and the time limit when there was one. `rolls` is how many times it was rolled on from the first card. */
export type Draw = { seed: number; minute: number; start: string; rolls?: number; /** The minutes they said they have, when they said. A roll link carries none. */ spare?: number; /** The minute was still to come, so only hours listed for that day counted. A roll link is never dealt so. */ ahead?: boolean; /** Somebody to meet: the neighborhood they start from and the minutes they have. Then `start` and `spare` are the first person's, and both must be there. */ both?: { start: string; spare: number }; /** How many places the file had where the link was made, when the link says. Two phones with different files would deal different cards. */ size?: number };
/** A neighborhood to start from, measured from the middle of its places as the front page does. */
export const hood = (list: Place[], start: string): Area[] => { const at = middles(list).get(start); return at ? [[start, ...at]] : []; };
/** The rolls so far from the last link, so that rolling on deals one card and not all of them again. */
let chain: { key: string; seed: number; cards: (Dealt | null)[] } | undefined;
/** The same card for the same draw, wherever it is run. Each roll after the first gets its seed from the one before and leaves out what those dealt, so phones that roll on stay in step without a word to each other. */
export function redeal(places: Iterable<Place>, { seed, minute, start, rolls = 0, spare, ahead, both }: Draw): Dealt | null {
	const list = [...places], areas = hood(list, start), [other] = both ? hood(list, both.start) : [], key = `${seed} ${minute} ${start} ${list.length} ${spare} ${ahead} ${both?.start} ${both?.spare}`;
	// A place for two needs both starts and both times, or it would be a place for one.
	if (both && !(other && areas.length && spare)) return null;
	if (chain?.key !== key) chain = { key, seed, cards: [] };
	const { cards } = chain;
	while (cards.length <= rolls && cards.at(-1) !== null) {
		cards.push(deal(list, new Date(minute * 60_000), { areas, spare, ahead, both: other && { name: other[0], at: [other[1], other[2]], spare: both!.spare }, not: cards.map((c) => c!.place.id), tried: cards.map((c) => c!.name), random: seeded(chain.seed) }));
		chain.seed = (seeded(chain.seed)() * 2 ** 32) >>> 0;
	}
	return cards[rolls] ?? null;
}
/** The newest month in which the map entry of any place was changed or checked: "December 2026". The file has no date of its own, and this is the latest thing in it. */
export function upTo(places: Iterable<Place>): string {
	let m = '';
	for (const { edited = '', checked = '' } of places) m = [m, edited, checked].sort()[2];
	return m && new Date(`${m}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}
/** What anybody needs to deal the same card, in words. scripts/redeal.ts takes the seed, the minute, the start, the time limit and whether it was dealt ahead. The minute may be still to come, so it "is" a time on the clock and never "was". */
export function proof(list: Place[], { seed, minute, start, rolls, spare, ahead, both }: Draw): string {
	const at = new Date(minute * 60_000), { date, minute: m } = cityTime(at);
	return `Seed ${seed.toString(36)}${rolls ? `, rolled on ${rolls} ${rolls === 1 ? 'time' : 'times'}` : ''}.\nMinute ${at.toISOString().slice(0, 16)}Z, which is ${clock(m)} on ${new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })} in ${CITY.name}.\nStarted from ${start ? the(start) : `all of ${CITY.name}`}.${spare ? `\nTime limit ${spare} minutes.` : ''}${both ? `\nAlso from ${the(both.start)}, with ${both.spare} minutes.` : ''}${ahead ? '\nDealt ahead of time, by listed hours alone.' : ''}\nPlaces file with map changes up to ${upTo(list)}.`;
}
/** What a deal gave, to hold another deal against: the place, the thing to try and the counts. */
const mark = (to: Dealt | null): string => (to ? `${to.place.id} ${to.name}\n${how(to, '')}` : '');
/** A draw anybody can run, with what it gave, so that a card can deal it again where it stands and say whether the same came out. */
export type Run = Draw & { gave: string };
/** The end of "How this was picked", in `again`: what it takes to run the draw again, or what else had a part in it, so that nobody can. With it comes the draw itself, only when anybody can run it. `given` is all the deal was given, and `typed` says that there were words in the box. Whether it can be run again is found by running it. */
export function picked(places: Iterable<Place>, found: Dealt, draw: Draw, given: Want, typed: boolean): { again: string; draw?: Run } {
	const list = [...places], gave = mark(found), like = (to: Dealt | null) => mark(to) === gave;
	if (like(redeal(list, draw))) return { again: `Anybody can run this draw again and get the same place and the same counts.\n${proof(list, draw)}`, draw: { ...draw, gave } };
	const { kinds = [], refused = [], avoid = [], things = [], without = [], borough, areas = [], mood, from } = given;
	const asked = kinds.length + refused.length + avoid.length + things.length + without.length > 0 || !!borough || (areas.length > 0 && areas[0][0] !== draw.start);
	const kept = [from && !areas.length && 'where you are', typed && (asked || mood) && 'the words you typed', !typed && mood && 'the mood you chose', !like(deal(list, new Date(draw.minute * 60_000), { ...given, not: [], seen: [], tried: [], random: seeded(draw.seed) })) && 'the places this device was dealt before'].filter(Boolean);
	return { again: kept.length ? `Nobody else can run this draw again. It also went by ${kept.join(', ').replace(/, ([^,]*)$/, ' and $1')}. We leave ${kept.length > 1 ? 'those' : 'that'} out of any code, so this draw has none.` : '' };
}
/** Deals a draw again where the card stands, and says what came out. What was kept of the first deal is dropped first, or this would only read it back. A match is never said unless the place, the thing to try and the counts all came out the same. */
export function afresh(places: Iterable<Place>, { gave, ...draw }: Run): string {
	chain = undefined;
	const to = redeal(places, draw), near = to && gave.startsWith(`${to.place.id} `) ? ', with another thing to try or other counts' : '';
	return `Dealt again in this browser just now${mark(to) === gave ? `: ${to!.place.name}, with the same counts.` : `, and it did not match. This time it gave ${to ? to.place.name : 'no place'}${near}.`}`;
}

/** One person's way to a place for two, by the neighborhood they start from: the walk as a card estimates it, and the minutes that leaves there. */
const leg = (start: string, { walk, there, shut }: NonNullable<Dealt['time']>): string => `From the middle of ${the(start)}: ${walk ? `about ${walk} minutes each way on foot` : 'no walk to speak of'}, and ${there} minutes there${shut ? ' before it closes' : ''}.`;
/** A roll link is good for this many minutes. A place is dealt only with 45 minutes or more left at the link's minute, so one from a link this old is still open for a quarter of an hour. Forty rolls is as far as one link goes. */
export const FRESH = 30, MOST = 40;
/** What follows "#roll=" in a link: the seed and the minute it was made, both in base 36, the rolls so far, and the start. A roll for two has more after the start, each part behind a "~", which no neighborhood has in its name and no address needs to write another way: the first person's minutes, the second person's start and minutes, and how many places the file had. Null when it is not whole. */
export function readRoll(code: string): (Required<Pick<Draw, 'seed' | 'minute' | 'rolls' | 'start'>> & Pick<Draw, 'spare' | 'both' | 'size'>) | null {
	const [, seed, minute, rolls, rest] = /^([0-9a-z]{1,7})\.([0-9a-z]{1,6})\.(\d\d?)\.(.*)$/.exec(code) ?? [];
	try {
		if (!seed || parseInt(seed, 36) >= 2 ** 32) return null;
		const [start, spare, other, theirs, size, ...more] = rest.split('~'), one = { seed: parseInt(seed, 36), minute: parseInt(minute, 36), rolls: +rolls, start: decodeURIComponent(start) };
		if (spare === undefined) return one;
		return !more.length && start && other && SPARES.includes(+spare) && SPARES.includes(+theirs) && /^[0-9a-z]{1,4}$/.test(size ?? '') ? { ...one, spare: +spare, both: { start: decodeURIComponent(other), spare: +theirs }, size: parseInt(size, 36) } : null;
	} catch { return null; }
}
export const writeRoll = ({ seed, minute, start, rolls = 0, spare, both, size = 0 }: Draw): string => `${seed.toString(36)}.${minute.toString(36)}.${rolls}.${encodeURIComponent(start)}${both ? `~${spare}~${encodeURIComponent(both.start)}~${both.spare}~${size.toString(36)}` : ''}`;
/** What follows "#meet=" in a link that asks somebody where they start: a seed, the asker's minutes and the asker's neighborhood. The seed is made on the asker's phone, and the answer adds the rest. Null when it is not whole. */
export function readMeet(code: string): { seed: number; spare: number; start: string } | null {
	const [, seed, spare, start] = /^([0-9a-z]{1,7})\.(\d+)\.(.+)$/.exec(code) ?? [];
	try { return seed && parseInt(seed, 36) < 2 ** 32 && SPARES.includes(+spare) ? { seed: parseInt(seed, 36), spare: +spare, start: decodeURIComponent(start) } : null; } catch { return null; }
}
export const freshMeet = (start: string, spare: number): string => `${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}.${spare}.${encodeURIComponent(start)}`;
/** The draw for two once the second person has said where they start and how long they have. The minute is the second person's, since that is when it can first be dealt. */
export const answered = (asked: NonNullable<ReturnType<typeof readMeet>>, start: string, spare: number, size: number, now = Date.now()): Draw => ({ seed: asked.seed, minute: Math.floor(now / 60_000), start: asked.start, spare: asked.spare, both: { start, spare }, size });
/** How many places fit two people as things stand at the draw's minute, which is 0 when none does. With none, `more` is the least time on the second person's side that finds one, when more time there would. The first person's minutes are theirs to change, so they are left as they are. */
export function fitting(places: Iterable<Place>, draw: Draw): { reach: number; more?: number } {
	const list = [...places], reach = (d: Draw) => { chain = undefined; const found = redeal(list, { ...d, rolls: 0 }); chain = undefined; return found?.reach ?? 0; }, n = reach(draw);
	return { reach: n, more: n || !draw.both ? undefined : SPARES.find((m) => m > draw.both!.spare && reach({ ...draw, both: { ...draw.both!, spare: m } })) };
}
/** A new roll from a start, for a link to send. The seed is made here and nowhere else. */
export const freshRoll = (start: string, now = Date.now()): string => writeRoll({ seed: crypto.getRandomValues(new Uint32Array(1))[0], minute: Math.floor(now / 60_000), start });
/** Whether a roll is too old to deal from, or has been rolled as far as it goes. A clock may be a few minutes off, so a link from a little ahead is fine. */
export const over = ({ minute, rolls = 0 }: Draw, now: number): boolean => { const age = now / 60_000 - minute; return age > FRESH || age < -10 || rolls >= MOST; };
/** The card of a roll link, the same on every phone, or the one `more` rolls after it: its address, what it says of itself and how it was picked. The deal goes by the minute in the link and not by this phone's clock, so pressing a few minutes apart changes nothing. Null when the link is not whole, is over, or finds nothing open. */
export function rolled(places: Iterable<Place>, code: string, more = 0, now = Date.now()) {
	const list = [...places], was = readRoll(code), draw = was && { ...was, rolls: was.rolls + more };
	// The fortieth roll is still a card. Only the one after it is over.
	if (!draw || over({ ...draw, rolls: draw.rolls - 1 }, now) || (draw.start && !hood(list, draw.start).length) || (draw.size !== undefined && draw.size !== list.length)) return null;
	const found = redeal(list, draw);
	if (!found) return null;
	const roll = writeRoll(draw), place = found.place.id, areas = hood(list, draw.start), [other] = draw.both ? hood(list, draw.both.start) : [], want = { areas, both: other && { name: other[0], at: [other[1], other[2]] as [number, number], spare: draw.both!.spare } };
	const at = clock(cityTime(new Date(draw.minute * 60_000)).minute);
	return {
		href: `${ROOT}?go=${place}&try=${found.name}#roll=${roll}`,
		because: { place, says: found.time && found.their && draw.both ? `Rolled for two at ${at}. ${leg(draw.start, found.time)} ${leg(draw.both.start, found.their)}` : `Rolled together at ${at}. Everybody with the link gets this card.`, roll },
		trace: trace(found, CITY.name, want),
		count: { place, says: how(found, CITY.name, want), guess: false, again: `Anybody with the link gets the same place and the same counts.\n${proof(list, draw)}`, draw: { ...draw, gave: mark(found) } }
	};
}
