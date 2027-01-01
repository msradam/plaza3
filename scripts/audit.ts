// Measures the places files and the little things to try, and prints the tables that docs/data-audit.md quotes:
//   node scripts/audit.ts
// It goes by the files in static/places and by the app's own code, and changes nothing. Every draw has a fixed seed, so two runs print the same.
import { readFileSync } from 'node:fs';
import { CITIES, visit } from '../src/lib/city.ts';
import type { Kind, Place, Sight } from '../src/lib/data.ts';
import { MOMENT_KEYS, type Eight } from '../src/lib/moments.ts';
import { NOTHING, only, suited, type Moods } from '../src/lib/mood.ts';
import { cityTime, dated, doors, openFor, openLikely, parseWeek } from '../src/lib/opening.ts';
import { doable, THINGS } from '../src/lib/things.ts';
import { TRIES, trying } from '../src/lib/tries.ts';
import { deal, KINDS, LEFT, miles, seeded, way } from '../src/lib/ui.ts';

/** The total the README states. */
const STATED = 7784;
const KIND = ['cafe', 'bar', 'library', 'book', 'gallery', 'museum', 'music', 'game', 'chess'] as Kind[];
const DAY = 1440;
const read = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../static/places/${f}.json`, import.meta.url), 'utf8'));
const all = CITIES.map((city) => ({ city, ...read<{ areas: [string, ...unknown[]][]; places: Place[] }>(city.slug), sights: read<Sight[]>(`${city.slug}-near`), moods: read<Moods>(`${city.slug}-moods`) }));
const every = all.flatMap(({ city, places }) => places.map((p) => ({ p, slug: city.slug })));

const num = (n: number) => n.toLocaleString('en-US');
const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : 'none');
const cell = (x: string | number) => (typeof x === 'number' ? num(x) : x.replaceAll('|', '/'));
const head = (s: string) => console.log(`\n## ${s}\n`);
function table(top: string[], rows: (string | number)[][]) {
	console.log(`| ${top.join(' | ')} |\n|${top.map(() => ' --- ').join('|')}|`);
	for (const r of rows) console.log(`| ${r.map(cell).join(' | ')} |`);
	console.log('');
}
const count = <T,>(some: T[], key: (x: T) => string | undefined): Map<string, number> => { const m = new Map<string, number>(); for (const x of some) { const k = key(x); if (k !== undefined) m.set(k, (m.get(k) ?? 0) + 1); } return new Map([...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))); };
const at = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
/** A minute of the clock in the city being visited, on a day written "2027-01-12". */
const local = (day: string, minute: number): Date => { const want = Date.parse(`${day}T00:00:00Z`) + minute * 60_000, t = cityTime(new Date(want)); return new Date(2 * want - t.date - t.minute * 60_000); };
const meters = (a: [number, number], b: [number, number]) => miles(a, b) * 1609.34;
/** The day the ages of hours are counted from. */
const NOW = new Date('2027-01-12T17:00:00Z');

console.log(`Audit of static/places and the things to try. Device time zone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`);

head('1. Places by city and kind');
table(['City', 'In file', 'cities.json', 'Same', ...KIND.map((k) => KINDS[k])], [
	...all.map(({ city, places }) => [city.name, places.length, city.places, places.length === city.places ? 'yes' : 'NO', ...KIND.map((k) => places.filter((p) => p.kind === k).length)]),
	['All seven', every.length, CITIES.reduce((s, c) => s + c.places, 0), '', ...KIND.map((k) => every.filter((x) => x.p.kind === k).length)]
]);
console.log(`Total in the files: ${num(every.length)}. Stated: ${num(STATED)}. ${every.length === STATED ? 'They match.' : 'THEY DIFFER.'}`);
const strange = every.filter((x) => !KIND.includes(x.p.kind));
console.log(`Places with a kind outside the nine: ${strange.length}.`);

head('2. Ids');
const ids = count(every, (x) => x.p.id), twice = [...ids].filter(([, n]) => n > 1);
console.log(`Distinct ids: ${num(ids.size)} of ${num(every.length)}. Ids used more than once: ${twice.length}${twice.length ? ` (${twice.map(([id]) => id).join(', ')})` : ''}.`);
const odd = every.filter((x) => !/^[nwr][1-9]\d*$/.test(x.p.id));
console.log(`Ids that are not n, w or r and a number: ${odd.length}${odd.length ? ` (${odd.slice(0, 10).map((x) => x.p.id).join(', ')})` : ''}.`);
table(['Starts with', 'Means on the map', 'Places'], [...count(every, (x) => x.p.id[0])].map(([k, n]) => [k, { n: 'a point', w: 'an outline', r: 'a group of outlines' }[k] ?? 'unknown', n]));

head('3. Likely duplicate venues: the same name within 60 meters');
console.log('Names are compared without case, accents, punctuation or a leading "the". Chess tables are left out, since most share one name.\n');
const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, '').replace(/^the /, '').replace(/\s+/g, ' ').trim();
const pairs: (string | number)[][] = [];
for (const { city, places } of all) {
	const named = new Map<string, Place[]>();
	for (const p of places) if (bare(p.name ?? '')) named.set(bare(p.name), [...(named.get(bare(p.name)) ?? []), p]);
	for (const some of named.values()) for (const [i, a] of some.entries()) for (const b of some.slice(i + 1)) if (meters(a.at, b.at) <= 60 && a.kind !== 'chess') pairs.push([city.name, a.name, a.kind === b.kind ? a.kind : `${a.kind} and ${b.kind}`, `${a.id}, ${b.id}`, Math.round(meters(a.at, b.at)), a.hours === b.hours ? (a.hours ? 'same' : 'neither has any') : 'differ']);
}
console.log(`Pairs found: ${pairs.length}.\n`);
if (pairs.length) table(['City', 'Name', 'Kind', 'Ids', 'Meters apart', 'Hours'], pairs);
const wider: (string | number)[][] = [];
for (const { city, places } of all) for (const [i, a] of places.entries()) for (const b of places.slice(i + 1)) if (bare(a.name) === bare(b.name) && a.kind !== 'chess' && meters(a.at, b.at) <= 150) wider.push([city.name, a.name, a.kind === b.kind ? a.kind : `${a.kind} and ${b.kind}`, `${a.id}, ${b.id}`, Math.round(meters(a.at, b.at)), [a.street ?? 'no street', b.street ?? 'no street'].join(' / ')]);
console.log(`The same name within 150 meters, chess tables left out: ${wider.length}.\n`);
if (wider.length) table(['City', 'Name', 'Kind', 'Ids', 'Meters apart', 'Streets'], wider);

head('4. Names');
const nameless = every.filter((x) => !x.p.name?.trim());
console.log(`Places with no name or an empty one: ${nameless.length}${nameless.length ? ` (${nameless.slice(0, 20).map((x) => `${x.p.id} ${x.p.kind}`).join(', ')})` : ''}.`);
const street = /^\d+[a-z]?\s+(?:[nsew]\.?\s+)?[\w’' ]*\b(?:st|street|ave|avenue|rd|road|blvd|boulevard|broadway|place|pl|way|drive|dr|lane|ln)\b\.?$/i;
const addressed = every.filter((x) => street.test(x.p.name ?? '') || /^\d+$/.test(x.p.name ?? ''));
console.log(`Names that read as a street address or a bare number: ${addressed.length}.\n`);
if (addressed.length) table(['City', 'Name', 'Kind', 'Id', 'Street on file'], addressed.map((x) => [x.slug, x.p.name, x.p.kind, x.p.id, x.p.street ?? '']));
const generic = every.filter((x) => x.p.kind !== 'chess' && /^(?:the )?(?:cafe|coffee|coffee shop|bar|pub|library|museum|gallery|bookstore|books)$/i.test(x.p.name ?? ''));
console.log(`Names that are only the word for the kind, such as "Cafe": ${generic.length}${generic.length ? ` (${generic.map((x) => `${x.p.name} ${x.p.id} in ${x.slug}`).join(', ')})` : ''}.\n`);
const names = count(every.filter((x) => x.p.kind !== 'chess'), (x) => x.p.name), chess = count(every.filter((x) => x.p.kind === 'chess'), (x) => x.p.name);
table(['Name, chess tables left out', 'Places', 'Cities'], [...names].slice(0, 15).map(([name, n]) => [name, n, new Set(every.filter((x) => x.p.name === name).map((x) => x.slug)).size]));
const chains = [...names].filter(([, n]) => n >= 5);
console.log(`Names on 5 or more places: ${chains.length}, covering ${num(chains.reduce((s, [, n]) => s + n, 0))} places (${pct(chains.reduce((s, [, n]) => s + n, 0), every.length)} of all).`);
console.log(`The most common names of chess tables: ${[...chess].slice(0, 3).map(([name, n]) => `${name} (${n})`).join(', ')}.`);

head('5. Where they are');
const outside = all.flatMap(({ city, places }) => places.filter(({ at: [x, y] }) => { const [[a, b], [c, d]] = city.frame; return !(x >= a && x <= c && y >= b && y <= d); }).map((p) => ({ p, city })));
const beyond = outside.filter(({ p: { at: [x, y] }, city: { frame: [[a, b], [c, d]] } }) => !(x > a - 0.2 && x < c + 0.2 && y > b - 0.2 && y < d + 0.2));
console.log(`Coordinates outside the city's frame: ${outside.length} (${pct(outside.length, every.length)}). scripts/places.py draws the frame to leave out the farthest 1% on each of its four sides, so some are expected. Outside the frame by more than 0.2 degrees, the room that \`cityAt\` allows: ${beyond.length}.\n`);
table(['City', 'Places', 'Outside the frame', 'Share', 'Farthest outside, in miles', 'Which'], all.map(({ city, places }) => {
	const out = outside.filter((x) => x.city === city).map(({ p }) => { const [[a, b], [c, d]] = city.frame; return { p, far: miles(p.at, [Math.min(Math.max(p.at[0], a), c), Math.min(Math.max(p.at[1], b), d)]) }; }).sort((x, y) => y.far - x.far);
	return [city.name, places.length, out.length, pct(out.length, places.length), out[0]?.far.toFixed(1) ?? '', out[0] ? `${out[0].p.name}${out[0].p.area ? `, ${out[0].p.area}` : ''}` : ''];
}));
table(['City', 'Places', 'No neighborhood', 'Share', 'Neighborhood not in the list of areas'], all.map(({ city, places, areas }) => {
	const listed = new Set(areas.map((a) => a[0])), none = places.filter((p) => !p.area).length;
	return [city.name, places.length, none, pct(none, places.length), places.filter((p) => p.area && !listed.has(p.area)).length];
}));
const lost = every.filter((x) => !x.p.area);
console.log(`In all: ${lost.length} places have no neighborhood, ${lost.filter((x) => x.p.kind === 'chess').length} of them chess tables.${lost.length ? ` The others: ${lost.filter((x) => x.p.kind !== 'chess').slice(0, 12).map((x) => `${x.p.name} (${x.slug})`).join(', ')}.` : ''}`);

head('6. Hours: how many have them, how many can be read, and how old they are');
const months = (p: Place) => { const [y, m] = (p.checked ?? p.edited ?? '').split('-').map(Number); return y ? (NOW.getUTCFullYear() - y) * 12 + NOW.getUTCMonth() + 1 - m : NaN; };
const hourRow = (name: string, some: Place[]) => {
	const real = some.filter((p) => p.kind !== 'chess'), timed = real.filter((p) => p.hours), readable = timed.filter((p) => parseWeek(p.hours!));
	return [name, real.length, timed.length, pct(timed.length, real.length), readable.length, pct(readable.length, timed.length), pct(readable.length, real.length), timed.filter((p) => p.checked).length, timed.filter((p) => !p.checked && p.edited).length, timed.filter((p) => !p.checked && !p.edited).length];
};
console.log('Chess tables are left out here, since they have no hours by design.\n');
const hourTop = ['', 'Places', 'With hours', 'Share', 'Readable', 'Of those with hours', 'Of all', 'Hours checked', 'Only edited', 'No date'];
table(['City', ...hourTop.slice(1)], [...all.map(({ city, places }) => hourRow(city.name, places)), hourRow('All seven', every.map((x) => x.p))]);
table(['Kind', ...hourTop.slice(1)], KIND.filter((k) => k !== 'chess').map((k) => hourRow(KINDS[k], every.filter((x) => x.p.kind === k).map((x) => x.p))));
const timed = every.map((x) => x.p).filter((p) => p.kind !== 'chess' && p.hours), years = [...new Set(timed.map((p) => (p.checked ?? p.edited ?? '').slice(0, 4)).filter(Boolean))].sort();
console.log(`Of the ${num(timed.length)} places with hours, by the year in \`checked\`, or in \`edited\` when there is no \`checked\`:\n`);
table(['Year', 'Hours checked that year', 'Map entry last edited that year', 'Both', 'Share of places with hours'], years.map((y) => { const c = timed.filter((p) => p.checked?.startsWith(y)).length, e = timed.filter((p) => !p.checked && p.edited?.startsWith(y)).length; return [y, c, e, c + e, pct(c + e, timed.length)]; }));
const old = timed.filter((p) => dated(p, NOW)), early = timed.filter((p) => Number((p.checked ?? p.edited ?? '9').slice(0, 4)) <= 2023), readableOld = old.filter((p) => parseWeek(p.hours!));
console.log(`From 2023 or earlier: ${num(early.length)} (${pct(early.length, timed.length)} of places with hours).`);
console.log(`Called old by \`dated\` on ${NOW.toISOString().slice(0, 10)}, which is more than 24 months: ${num(old.length)} (${pct(old.length, timed.length)}), ${num(old.filter((p) => p.checked).length)} with a check date and ${num(old.filter((p) => !p.checked).length)} with an edit date only. ${num(readableOld.length)} of them have readable hours, so a card can show them with "Probably open".`);
console.log(`Newest month that \`dated\` calls old on that day: ${timed.filter((p) => dated(p, NOW)).map((p) => p.checked ?? p.edited!).sort().at(-1)}.`);
const ages = timed.map(months).filter((m) => !Number.isNaN(m)).sort((a, b) => a - b);
console.log(`Age in months of the date on file: median ${at(ages, 0.5)}, three quarters are under ${at(ages, 0.75)}, nine in ten under ${at(ages, 0.9)}, oldest ${ages.at(-1)}.`);
table(['City', 'With hours', 'Called old', 'Share', 'From 2023 or earlier'], all.map(({ city, places }) => { const t = places.filter((p) => p.kind !== 'chess' && p.hours), o = t.filter((p) => dated(p, NOW)); return [city.name, t.length, o.length, pct(o.length, t.length), t.filter((p) => Number((p.checked ?? p.edited ?? '9').slice(0, 4)) <= 2023).length]; }));

head('7. Overnight hours, 24/7, holidays, and hours that read oddly');
const weeks = timed.flatMap((p) => { const week = parseWeek(p.hours!); return week ? [{ p, week }] : []; });
const always = weeks.filter(({ week }) => week.every((d) => d.some(([a, b]) => a === 0 && b >= DAY)));
const overnight = weeks.filter(({ week }) => week.some((d) => d.some(([a, b]) => b > DAY && !(a === 0 && b >= DAY)))), split = weeks.filter(({ week }) => week.some((d, i) => d.some(([a, b]) => a === 0 && b <= 300) && week[(i + 6) % 7].some(([, b]) => b === DAY)));
console.log(`Readable hours: ${num(weeks.length)}. Written "24/7": ${timed.filter((p) => p.hours!.trim() === '24/7').length}. Open all day every day by any spelling: ${always.length} (${[...count(always, (x) => KINDS[x.p.kind])].map(([k, n]) => `${k} ${n}`).join(', ')}).`);
console.log(`With a span that runs past midnight: ${num(overnight.length)} (${[...count(overnight, (x) => KINDS[x.p.kind])].map(([k, n]) => `${k} ${n}`).join(', ')}).`);
console.log(`With the end of the night written under the next day, as "00:00-02:00": ${split.length}.`);
const offs = every.map((x) => x.p).filter((p) => p.off !== undefined);
console.log(`Places that say they close on holidays (\`off\`): ${offs.length}, ${offs.filter((p) => p.off === 1).length} for every holiday and ${offs.filter((p) => Array.isArray(p.off)).length} for named days (${[...count(offs.flatMap((p) => (Array.isArray(p.off) ? p.off : [])), (d) => d)].map(([d, n]) => `${d} ${n}`).join(', ')}). By kind: ${[...count(offs, (p) => KINDS[p.kind])].map(([k, n]) => `${k} ${n}`).join(', ')}.\n`);
console.log('What a deal can choose from at 1 pm on three days. "Sure" is hours read for that day and 45 minutes left. "By the usual hours" is what a deal really uses, which on a holiday falls back to an ordinary day for all but libraries and places that say they close.\n');
table(['City', 'Tue Jan 12: sure', 'Tue Jan 12: by the usual hours', 'Fri Jan 1, a holiday: sure', 'Fri Jan 1: by the usual hours', 'Mon Jan 18, a holiday: sure', 'Mon Jan 18: by the usual hours'], all.map(({ city, places }) => {
	visit(city.slug);
	return [city.name, ...['2027-01-12', '2027-01-01', '2027-01-18'].flatMap((day) => { const now = local(day, 13 * 60); return [places.filter((p) => (openFor(p.hours, now) ?? 0) >= LEFT).length, places.filter((p) => (openLikely(p, now) ?? 0) >= LEFT).length]; })];
}));
const total = (week: [number, number][][]) => week.reduce((s, d) => s + d.reduce((t, [a, b]) => t + b - a, 0), 0);
const oddities: [string, (x: (typeof weeks)[number]) => boolean][] = [
	['Open all day every day, and not a bar or cafe', (x) => always.includes(x) && !['bar', 'cafe'].includes(x.p.kind)],
	['Open all day every day, a cafe', (x) => always.includes(x) && x.p.kind === 'cafe'],
	['Under 4 hours a week in all', ({ week }) => total(week) < 240],
	['One span of 18 hours or more that is not a whole day', ({ week }) => week.some((d) => d.some(([a, b]) => b - a >= 18 * 60 && b - a < DAY))],
	['Opens between 1 am and 5 am', ({ week }) => week.some((d) => d.some(([a]) => a >= 60 && a < 300))],
	['Not a bar or cafe, and open past 1 am', (x) => !['bar', 'cafe'].includes(x.p.kind) && !always.includes(x) && x.week.some((d) => d.some(([, b]) => b > DAY + 60))],
	['Two spans on one day that overlap', ({ week }) => week.some((d) => d.some(([a, b], i) => d.some(([c, e], j) => i < j && a < e && c < b)))],
	['A library open on Sunday past 8 pm or any day past 10 pm', (x) => x.p.kind === 'library' && !always.includes(x) && x.week.some((d, i) => d.some(([, b]) => b > (i === 6 ? 20 : 22) * 60))]
];
table(['Readable, but worth a second look', 'Places', 'Examples'], oddities.map(([what, test]) => { const found = weeks.filter(test); return [what, found.length, found.slice(0, 4).map(({ p }) => `${p.name}, ${p.kind}: ${p.hours}`).join(' // ')]; }));
const unread = timed.filter((p) => !parseWeek(p.hours!));
const why = (h: string) => /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(h) ? 'names months or dates' : /\bPH\b|\bSH\b/.test(h) ? 'gives hours for holidays' : /sunrise|sunset|dawn|dusk/i.test(h) ? 'goes by the sun' : /appointment|appt/i.test(h) ? 'by appointment' : /"/.test(h) ? 'has a comment in quotes' : /\d\+/.test(h) ? 'open ended, as "17:00+"' : /\[/.test(h) ? 'names a week of the month' : /\|\|/.test(h) ? 'has a fallback rule' : /\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|am\b|pm\b/i.test(h) ? 'written in words, or with am and pm' : 'another form, or hours that cannot be right';
console.log(`Hours that cannot be read: ${unread.length} of ${num(timed.length)} (${pct(unread.length, timed.length)}). A place with these is treated as having none.\n`);
table(['Why, at a guess', 'Places', 'Example'], [...count(unread, (p) => why(p.hours!))].map(([k, n]) => [k, n, unread.find((p) => why(p.hours!) === k)!.hours!.slice(0, 90)]));

head('8. What else is known about a place, by kind');
const share = (some: Place[], test: (p: Place) => unknown) => `${num(some.filter(test).length)} (${pct(some.filter(test).length, some.length)})`;
table(['Kind', 'Places', 'fee', 'fee yes', 'fee no', 'chair', 'chair yes', 'age', 'wifi', 'out', 'has', 'by', 'site', 'street'], [...KIND, 'all' as const].map((k) => {
	const some = every.map((x) => x.p).filter((p) => k === 'all' || p.kind === k);
	return [k === 'all' ? 'All' : KINDS[k], some.length, share(some, (p) => p.fee), share(some, (p) => p.fee === 'yes'), share(some, (p) => p.fee === 'no'), share(some, (p) => p.chair), share(some, (p) => p.chair === 'yes'), share(some, (p) => p.age), share(some, (p) => p.wifi), share(some, (p) => p.out), share(some, (p) => p.has), share(some, (p) => p.by), share(some, (p) => p.site), share(some, (p) => p.street)];
}));
const things = JSON.parse(readFileSync(new URL('things.json', import.meta.url), 'utf8')) as Record<string, string[]>, known = new Set(every.map((x) => x.p.id));
const differ = every.filter((x) => (x.p.has ?? []).some((k) => !things[x.p.id]?.includes(k)));
console.log(`scripts/things.json lists ${num(Object.keys(things).length)} places. ${Object.keys(things).filter((id) => !known.has(id)).length} of them are in no city file. ${num(every.filter((x) => x.p.has).length)} places have \`has\`, and ${differ.length} have something in it that things.json does not list for them. ${every.filter((x) => things[x.p.id] && !x.p.has).length} places are in things.json and have no \`has\`.`);
const held = count(every.flatMap((x) => (x.p.has ?? []).map((k) => ({ k, p: x.p }))), (x) => x.k);
table(['Thing in `has`', 'Places', 'Can be the thing to try at', 'Its line'], [...held].map(([k, n]) => [k, n, every.filter((x) => doable(x.p).includes(`thing-${k}`)).length, THINGS[k]?.try ?? '(no line)']));

head('9. Places a surprise draw can never pick');
/** A week with no holiday in it, by the half hour, from Monday, January 4, 2027. */
const WEEK = Array.from({ length: 7 * 48 }, (_, i) => new Date(Date.UTC(2027, 0, 4, 12) + i * 1_800_000));
const REASONS = ['An outdoor chess table', 'A corner shop by its name', 'No hours on file', 'Hours that cannot be read', 'Never open for 45 minutes, by its hours', 'A bar with no 45 minutes after 5 pm, so only when a bar is asked for'];
/** The dealer's own answer. The corner shop rule is private to ui.ts, so it is asked with hours that are always open: then only the kind and the name can stop it. */
function never(p: Place): string {
	if (p.kind === 'chess') return REASONS[0];
	if (!deal([{ ...p, hours: '24/7', off: undefined }], WEEK[20], { kinds: ['bar'] })) return REASONS[1];
	if (!p.hours) return REASONS[2];
	if (!parseWeek(p.hours)) return REASONS[3];
	if (!WEEK.some((now) => deal([p], now, { kinds: ['bar'] }))) return REASONS[4];
	if (p.kind === 'bar' && !WEEK.some((now) => deal([p], now))) return REASONS[5];
	return '';
}
const fate = new Map<Place, string>();
for (const { city, places } of all) { visit(city.slug); for (const p of places) fate.set(p, never(p)); }
table(['City', 'Places', ...REASONS, 'Never picked', 'Share', 'Can be picked'], [...all.map(({ city, places }) => ({ name: city.name, places })), { name: 'All seven', places: every.map((x) => x.p) }].map(({ name, places }) => {
	const out = places.filter((p) => fate.get(p));
	return [name, places.length, ...REASONS.map((r) => places.filter((p) => fate.get(p) === r).length), out.length, pct(out.length, places.length), places.length - out.length];
}));
const shops = every.filter((x) => fate.get(x.p) === REASONS[1]);
console.log(`Kept out as corner shops by a word in the name (${shops.length}): ${shops.map((x) => `${x.p.name} (${x.p.kind}, ${x.slug})`).join('; ')}.`);
console.log(`Of those, not a cafe: ${shops.filter((x) => x.p.kind !== 'cafe').map((x) => `${x.p.name}, ${KINDS[x.p.kind].toLowerCase()}`).join('; ') || 'none'}.`);
const shut = every.filter((x) => fate.get(x.p) === REASONS[4] || fate.get(x.p) === REASONS[5]);
if (shut.length) console.log(`\nThe last two columns: ${shut.map((x) => `${x.p.name} (${x.slug}): ${x.p.hours}`).join(' // ')}.`);
const can = every.filter((x) => !fate.get(x.p));
console.log(`\nOf the ${num(can.length)} that can be picked, ${num(can.filter((x) => dated(x.p, NOW)).length)} have hours that \`dated\` calls old (${pct(can.filter((x) => dated(x.p, NOW)).length, can.length)}). A deal for a later time leaves those out.`);
table(['Kind', 'Places', 'Can be picked', 'Share'], KIND.map((k) => { const some = every.filter((x) => x.p.kind === k); return [KINDS[k], some.length, some.filter((x) => !fate.get(x.p)).length, pct(some.filter((x) => !fate.get(x.p)).length, some.length)]; }));

head('10. The sight nearby');
const near = every.filter((x) => x.p.by), feet = near.map((x) => miles(x.p.at, [x.p.by![2], x.p.by![3]]) * 5280).sort((a, b) => a - b);
console.log(`Places with a sight (\`by\`): ${num(near.length)} of ${num(every.length)} (${pct(near.length, every.length)}). Of those a deal can pick: ${num(can.filter((x) => x.p.by).length)} of ${num(can.length)} (${pct(can.filter((x) => x.p.by).length, can.length)}).`);
console.log(`Every one of them gives at least one sentence: ${near.every((x) => trying('near-1', x.p)) ? 'yes' : 'NO'}. With two sentences: ${near.filter((x) => trying('near-2', x.p)).length}.\n`);
table(['Sight', 'Places that have it as `by`', 'Share', 'Sights of this kind in the near files', 'With a name'], [...count(near, (x) => x.p.by![0])].map(([k, n]) => [k, n, pct(n, near.length), all.reduce((s, c) => s + c.sights.filter((t) => t[0] === k).length, 0), all.reduce((s, c) => s + c.sights.filter((t) => t[0] === k && t[1]).length, 0)]));
const kinds = count(all.flatMap((c) => c.sights), (s) => s[0]);
console.log(`The near files hold ${num(all.reduce((s, c) => s + c.sights.length, 0))} sights: ${[...kinds].map(([k, n]) => `${k} ${num(n)}`).join(', ')}.\n`);
table(['City', 'Places', 'With `by`', 'Share', 'Sights in the near file', 'With a name'], all.map(({ city, places, sights }) => [city.name, places.length, places.filter((p) => p.by).length, pct(places.filter((p) => p.by).length, places.length), sights.length, sights.filter((s) => s[1]).length]));
console.log(`Feet from the place to its sight, in a straight line: least ${Math.round(feet[0])}, a quarter under ${Math.round(at(feet, 0.25))}, median ${Math.round(at(feet, 0.5))}, three quarters under ${Math.round(at(feet, 0.75))}, nine in ten under ${Math.round(at(feet, 0.9))}, most ${Math.round(feet.at(-1)!)}.`);
table(['Feet away', 'Places', 'Share'], [[0, 100], [100, 250], [250, 500], [500, 700], [700, 9999]].map(([a, b]) => [b > 9000 ? `${a} or more` : `${a} to ${b}`, feet.filter((f) => f >= a && f < b).length, pct(feet.filter((f) => f >= a && f < b).length, feet.length)]));
console.log(`More than 0.06 miles away, so the sentence is held back from 10 pm to 6 am: ${near.filter((x) => miles(x.p.at, [x.p.by![2], x.p.by![3]]) > 0.06).length}.`);
const shared = count(near, (x) => `${x.slug}: ${x.p.by![0]} “${x.p.by![1]}”`);
console.log(`Distinct sights in use: ${shared.size}. ${[...shared.values()].filter((n) => n >= 5).length} of them are \`by\` for 5 places or more, and those cover ${num([...shared.values()].filter((n) => n >= 5).reduce((s, n) => s + n, 0))} places.`);
/** The template a sight gets goes by what the map calls it. Its name may say it is something else. */
const FAMILY: Record<string, string> = { mosaic: 'mural', bust: 'statue', installation: 'sculpture' }, family = (w: string) => FAMILY[w] ?? w;
const crossed = [...new Map(near.map((x) => [`${x.slug}: ${x.p.by![0]} “${x.p.by![1]}”`, x.p.by!])).entries()].filter(([, [what, name]]) => { const said = /\b(mural|mosaic|statue|bust|sculpture|fountain|clock)s?\b/i.exec(name)?.[1].toLowerCase(); return said && family(said) !== family(what); });
console.log(`Sights whose name says they are one thing while the map calls them another, so they get the other thing's sentence: ${crossed.length}, \`by\` for ${near.filter((x) => crossed.some(([k]) => k === `${x.slug}: ${x.p.by![0]} “${x.p.by![1]}”`)).length} places (${crossed.slice(0, 12).map(([k]) => k).join('; ')}).`);
console.log(`Sights called "Untitled" or with no letters in the name: ${[...shared.keys()].filter((k) => /“(?:untitled\b.*|[^a-z]*)”$/i.test(k)).length}.\n`);
table(['Sight shared by the most places', 'Places'], [...shared].slice(0, 12));

head('11. Time zones');
const instant = new Date('2026-12-21T14:30:00Z');
table(['City', 'Zone', `City clock at ${instant.toISOString()}`, '"Mo-Su 08:00-22:00" is open then'], all.map(({ city }) => { visit(city.slug); const t = cityTime(instant); return [city.name, city.zone, `${String(Math.floor(t.minute / 60)).padStart(2, '0')}:${String(t.minute % 60).padStart(2, '0')}`, String(doors({ kind: 'cafe', hours: 'Mo-Su 08:00-22:00' }, instant).open)]; }));

// The draws. A visit is one person pressing the button ten times at one minute, as the page does it: a new seed for each press, and the places and suggestions already dealt passed along.
const PRESSES = 10, TIMES = [9 * 60, 13 * 60, 18 * 60 + 30, 22 * 60 + 30], HOUR = ['9 am', '1 pm', '6:30 pm', '10:30 pm'], MOODS: (Eight | null)[] = [null, ...MOMENT_KEYS];
type Draw = { slug: string; day: string; minute: number; mood: Eight | null; visit: number; press: number; place: Place; name: string; text: string; suited: boolean; old: boolean };
function draws(days: string[], visits: (mood: Eight | null) => number, seed: number): { found: Draw[]; empty: number; presses: number } {
	const master = seeded(seed), found: Draw[] = [];
	let empty = 0, n = 0, presses = 0;
	for (const { city, places, moods } of all) {
		visit(city.slug);
		const order = new Map(MOMENT_KEYS.map((m) => [m, suited(places.map((p) => p.id), only(m), moods)]));
		for (const day of days) for (const minute of TIMES) for (const mood of MOODS) for (let v = 0; v < visits(mood); v++, n++) {
			const now = local(day, minute), not: string[] = [], tried: string[] = [];
			for (let press = 0; press < PRESSES; press++, presses++) {
				const got = deal(places, now, { ...NOTHING, mood, order: mood ? order.get(mood) : undefined, not, seen: [], tried, random: seeded((master() * 2 ** 32) >>> 0) });
				if (!got) { empty++; continue; }
				found.push({ slug: city.slug, day, minute, mood, visit: n, press, place: got.place, name: got.name, text: trying(got.name, got.place) ?? '(no words)', suited: got.mood, old: !!dated(got.place, now) });
				not.push(got.place.id); tried.push(got.name);
			}
		}
	}
	return { found, empty, presses };
}
const group = (d: Draw) => d.name.split('-')[0] === 'thing' ? 'thing' : d.name.startsWith('near-') ? 'near' : 'kind';
const GROUPS = ['thing', 'near', 'kind'], SAYS: Record<string, string> = { thing: 'Something people mentioned there', near: 'The sight nearby', kind: 'A line for the kind of place' };
/** A sentence about a sight with the name taken out, so that the same template counts as one line. */
const shape = (d: Draw) => (group(d) !== 'near' ? d.text : d.text.replace(`the ${d.place.by![0]} “${d.place.by![1]}”`, 'X').replace(`“${d.place.by![1]}”`, 'X'));
const mix = (name: string | number, some: Draw[]) => [name, some.length, ...GROUPS.map((g) => pct(some.filter((d) => group(d) === g).length, some.length))];
const MIX = ['Cards', ...GROUPS.map((g) => SAYS[g])];
const TALK = ['communication_activity', 'relationship_initiation'];

const WINTER = ['2027-01-12', '2027-01-16'], PLAIN = 40, FELT = 5, { found, empty, presses } = draws(WINTER, (mood) => (mood ? FELT : PLAIN), 20270101);
const plain = found.filter((d) => !d.mood), moody = found.filter((d) => d.mood);
head('12. The draws: what was run');
console.log(`Seed 20270101. Days: Tuesday ${WINTER[0]} and Saturday ${WINTER[1]}, neither a holiday. Times on the city's clock: ${HOUR.join(', ')}. From the whole city with nothing typed, ${PRESSES} presses a visit. With no mood: ${PLAIN} visits for each city, day and time. With each of the eight moods: ${FELT} visits.`);
console.log(`That is ${num(presses)} presses. ${num(found.length)} dealt a card and ${num(empty)} found no place. ${num(plain.length)} cards had no mood and ${num(moody.length)} had one.\n`);
const top10 = (some: Draw[]) => pct([...count(some, (d) => d.place.id).values()].slice(0, 10).reduce((s, n) => s + n, 0), some.length);
table(['City', 'Can be picked', 'No mood: cards', 'Distinct places', 'On the 10 most dealt', 'Say "Probably open"', 'With a mood: cards', 'Distinct places', 'On the 10 most dealt', 'Say "Probably open"'], [...all.map(({ city, places }) => ({ name: city.name, test: (d: Draw) => d.slug === city.slug, pick: places.filter((p) => !fate.get(p)).length })), { name: 'All seven', test: () => true, pick: can.length }].map(({ name, test, pick }) =>
	[name, pick, ...[plain, moody].flatMap((some) => { const mine = some.filter(test); return [mine.length, new Set(mine.map((d) => d.place.id)).size, name === 'All seven' ? '' : top10(mine), pct(mine.filter((d) => d.old).length, mine.length)]; })]));
console.log(`With a mood, the mood had a part in the pick for ${pct(moody.filter((d) => d.suited).length, moody.length)} of cards. Places with mood scores: ${num(all.reduce((s, c) => s + Object.keys(c.moods.places).length, 0))} of ${num(every.length)} (${pct(all.reduce((s, c) => s + Object.keys(c.moods.places).length, 0), every.length)}).\n`);
console.log('The kind of place dealt, with no mood by the time of day, and with a mood:\n');
table(['Kind', 'Share of places that can be picked', 'No mood, all times', ...HOUR, 'With a mood, all times', '"Get talking" and "Meet someone"'], KIND.filter((k) => k !== 'chess').map((k) => [KINDS[k], pct(can.filter((x) => x.p.kind === k).length, can.length), pct(plain.filter((d) => d.place.kind === k).length, plain.length), ...TIMES.map((t) => pct(plain.filter((d) => d.minute === t && d.place.kind === k).length, plain.filter((d) => d.minute === t).length)), pct(moody.filter((d) => d.place.kind === k).length, moody.length), pct(moody.filter((d) => TALK.includes(d.mood!) && d.place.kind === k).length, moody.filter((d) => TALK.includes(d.mood!)).length)]));

head('13. What kind of suggestion comes up');
table(['No mood', ...MIX], [mix('All cards', plain), mix('First card of a visit', plain.filter((d) => d.press === 0)), mix('Cards 2 to 5', plain.filter((d) => d.press > 0 && d.press < 5)), mix('Cards 6 to 10', plain.filter((d) => d.press >= 5)), ...TIMES.map((t, i) => mix(`At ${HOUR[i]}`, plain.filter((d) => d.minute === t)))]);
table(['No mood, by city', ...MIX], all.map(({ city }) => mix(city.name, plain.filter((d) => d.slug === city.slug))));
table(['No mood, by kind of place', ...MIX], KIND.filter((k) => k !== 'chess').map((k) => mix(KINDS[k], plain.filter((d) => d.place.kind === k))));
table(['Mood', ...MIX], [...MOODS.map((m) => mix(m ?? 'none', found.filter((d) => d.mood === m))), mix('Any of the eight', moody)]);
const sightly = plain.filter((d) => d.place.by);
console.log(`With no mood, cards at a place that has a sight: ${num(sightly.length)} (${pct(sightly.length, plain.length)}). The sentence about the sight came up on ${pct(sightly.filter((d) => group(d) === 'near').length, sightly.length)} of those, and on ${pct(sightly.filter((d) => group(d) === 'near' && d.press === 0).length, sightly.filter((d) => d.press === 0).length)} of them when it was the first card.`);
const { found: summer } = draws(['2027-07-13', '2027-07-17'], (mood) => (mood ? 0 : 10), 20270713);
console.log(`\nThe same with no mood in summer, when a patio may be suggested and a fire may not (Tuesday 2027-07-13 and Saturday 2027-07-17, 10 visits each, seed 20270713):\n`);
table(['No mood', ...MIX], [mix('All cards, January', plain), mix('All cards, July', summer), mix('First card, January', plain.filter((d) => d.press === 0)), mix('First card, July', summer.filter((d) => d.press === 0))]);

head('14. The lines a visitor sees most');
function most(some: Draw[], show: number) {
	const lines = count(some, shape), ranked = [...lines];
	let run = 0;
	const cover = ranked.map(([, n]) => (run += n) / some.length), need = (share: number) => cover.findIndex((c) => c >= share) + 1;
	console.log(`${num(some.length)} cards, ${ranked.length} distinct lines, counting a sentence about a sight once for each template. ${need(0.5)} lines make up half of the cards, ${need(0.8)} make up 80% and ${need(0.9)} make up 90%.\n`);
	table(['Rank', 'Line', 'Cards', 'Share', 'Running share'], ranked.slice(0, show).map(([text, n], i) => [i + 1, text, n, pct(n, some.length), `${(cover[i] * 100).toFixed(1)}%`]));
}
console.log('With no mood:\n');
most(plain, 30);
console.log('With "Get talking" or "Meet someone", which only ever give something to say:\n');
most(moody.filter((d) => TALK.includes(d.mood!)), 12);
console.log('With one of the other six moods:\n');
most(moody.filter((d) => !TALK.includes(d.mood!)), 12);
const sights = found.filter((d) => group(d) === 'near');
console.log('Every template about a sight, over all cards:\n');
table(['Template', 'What the map calls the sight', 'Cards', 'Share of cards about a sight', 'Share of no-mood cards'], [...count(sights, shape)].map(([text, n]) => [text, [...new Set(sights.filter((d) => shape(d) === text).map((d) => d.place.by![0]))].join(', '), n, pct(n, sights.length), pct(plain.filter((d) => shape(d) === text).length, plain.length)]));
console.log('Every line written for a kind of place. The share is of the cards dealt at that kind of place:\n');
table(['Name', 'Line', 'Letters', 'No mood: cards', 'Share', 'With a mood: cards', 'Share'], (Object.keys(TRIES) as (keyof typeof TRIES)[]).flatMap((k) => TRIES[k].map((text, i) => [`${k}-${i + 1}`, text, text.length, ...[plain, moody].flatMap((some) => { const n = some.filter((d) => d.name === `${k}-${i + 1}`).length; return [n, k === 'any' ? 'never dealt' : pct(n, some.filter((d) => d.place.kind === k).length)]; })])));
console.log('Every line about something people mentioned. The share is of all cards:\n');
table(['Name', 'Line', 'Letters', 'No mood: cards', 'Share', 'With a mood: cards', 'Share'], Object.entries(THINGS).map(([k, t]) => [`thing-${k}`, t.try ?? '', (t.try ?? '').length, ...[plain, moody].flatMap((some) => { const n = some.filter((d) => d.name === `thing-${k}`).length; return [n, pct(n, some.length)]; })]).sort((a, b) => (b[3] as number) - (a[3] as number)));
const unseen = [...(Object.keys(TRIES) as (keyof typeof TRIES)[]).flatMap((k) => TRIES[k].map((_, i) => `${k}-${i + 1}`)), ...Object.keys(THINGS).map((k) => `thing-${k}`)].filter((name) => !found.some((d) => d.name === name));
console.log(`Authored lines that never came up in ${num(found.length)} cards: ${unseen.length} (${unseen.join(', ')}).`);

head('15. Repeats within three cards in a row');
const visits = new Map<number, Draw[]>();
for (const d of found) visits.set(d.visit, [...(visits.get(d.visit) ?? []), d]);
const windows = [...visits.values()].flatMap((v) => v.slice(2).map((_, i) => v.slice(i, i + 3)));
const twiceIn = (w: Draw[], key: (d: Draw) => string) => new Set(w.map(key)).size < w.length;
const repeats: [string, (w: Draw[]) => boolean][] = [
	['The same place twice', (w) => twiceIn(w, (d) => d.place.id)],
	['The same place name twice, such as two branches', (w) => twiceIn(w, (d) => d.place.name)],
	['The same sentence twice, word for word', (w) => twiceIn(w, (d) => d.text)],
	['The same line twice, counting a sight template as one line', (w) => twiceIn(w, shape)],
	['Two or three sentences about a sight', (w) => w.filter((d) => group(d) === 'near').length > 1],
	['Two or three lines about what people mentioned', (w) => w.filter((d) => group(d) === 'thing').length > 1],
	['Two or three lines that ask or tell somebody something', (w) => w.filter((d) => /^(?:Ask|Tell|Say|Whisper)\b/.test(d.text)).length > 1],
	['All three the same kind of place', (w) => new Set(w.map((d) => d.place.kind)).size === 1]
];
const sets: [string, Draw[][]][] = [['No mood', windows.filter((w) => !w[0].mood)], ['"Get talking" and "Meet someone"', windows.filter((w) => TALK.includes(w[0].mood ?? ''))], ['The other six moods', windows.filter((w) => w[0].mood && !TALK.includes(w[0].mood))]];
console.log(`Windows of three cards in a row inside one visit: ${num(windows.length)}.\n`);
table(['In three cards in a row', ...sets.map(([name, some]) => `${name} (${num(some.length)})`)], repeats.map(([what, test]) => [what, ...sets.map(([, some]) => `${num(some.filter(test).length)} (${pct(some.filter(test).length, some.length)})`)]));
table(['No mood: all three the same kind of place', 'Windows', 'Share', 'Which kinds'], TIMES.map((t, i) => { const some = sets[0][1].filter((w) => w[0].minute === t), same = some.filter(repeats[7][1]); return [`At ${HOUR[i]}`, same.length, pct(same.length, some.length), [...count(same, (w) => KINDS[w[0].place.kind])].map(([k, n]) => `${k} ${n}`).join(', ')]; }));
const whole = (some: Draw[][]) => `${pct(some.filter((v) => twiceIn(v, (d) => d.text)).length, some.length)} of ${num(some.length)} visits show some sentence twice, and the median visit has ${at(some.map((v) => new Set(v.map(shape)).size).sort((a, b) => a - b), 0.5)} distinct lines`;
const full = [...visits.values()].filter((v) => v.length === PRESSES);
console.log(`In a whole visit of ${PRESSES} cards. No mood: ${whole(full.filter((v) => !v[0].mood))}. "Get talking" and "Meet someone": ${whole(full.filter((v) => TALK.includes(v[0].mood ?? '')))}. The other six moods: ${whole(full.filter((v) => v[0].mood && !TALK.includes(v[0].mood)))}.`);
const echo = windows.filter(repeats[2][1]).slice(0, 4).map((w) => w.map((d) => `${d.text} [${d.mood ?? 'no mood'}, ${d.place.kind}]`).join(' / '));
if (echo.length) console.log(`\nExamples of a sentence twice in three:\n${echo.map((e) => `- ${e}`).join('\n')}`);

head('16. Every sentence about a sight for 30 random places');
const dice = seeded(20270101), pool = near.filter((x) => !fate.get(x.p)).sort((a, b) => a.p.id.localeCompare(b.p.id)), thirty: typeof pool = [];
while (thirty.length < 30) thirty.push(...pool.splice(Math.floor(dice() * pool.length), 1));
console.log('Drawn with seed 20270101 from the places that have a sight and can be picked. Each sentence is as the card prints it.\n');
table(['City', 'Place', 'Kind', 'The card adds', 'Sentence', 'Letters'], thirty.flatMap(({ p, slug }) => ['near-1', 'near-2'].flatMap((name) => { const text = trying(name, p); return text ? [[slug, p.name, KINDS[p.kind], way(p)!.says, text, text.length]] : []; })));
const sentences = near.flatMap((x) => ['near-1', 'near-2'].flatMap((name) => trying(name, x.p) ?? [])), lengths = sentences.map((s) => s.length).sort((a, b) => a - b);
console.log(`All places with a sight give ${num(sentences.length)} sentences, ${num(new Set(sentences).size)} of them distinct. Letters: least ${lengths[0]}, median ${at(lengths, 0.5)}, most ${lengths.at(-1)}. At 60 letters or more, which no other line is: ${num(lengths.filter((n) => n > 59).length)} (${pct(lengths.filter((n) => n > 59).length, lengths.length)}). Over 80: ${num(lengths.filter((n) => n > 80).length)}.`);
console.log(`The longest: ${[...new Set(sentences)].sort((a, b) => b.length - a.length)[0]}`);
const authored = [...Object.values(TRIES).flat(), ...Object.values(THINGS).flatMap((t) => t.try ?? [])];
console.log(`Authored lines: ${Object.values(TRIES).flat().length} for kinds of place and ${Object.values(THINGS).filter((t) => t.try).length} for things people mentioned. The longest has ${Math.max(...authored.map((s) => s.length))} letters.`);
