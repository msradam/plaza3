import assert from 'node:assert/strict';
import test from 'node:test';
import { CITIES, visit } from './city.ts';
import type { Place } from './data.ts';
import { calendar, named, times } from './when.ts';

const place = { id: 'n1', name: 'Books; and, more', kind: 'book', street: '1 Main St', at: [0, 0], hours: 'Mo-Su 10:00-20:00' } as unknown as Place;
test('the calendar file has the right time in every city, in winter and in summer', () => {
	for (const { slug, zone } of CITIES) {
		visit(slug);
		for (const at of [Date.UTC(2027, 0, 12, 23), Date.UTC(2027, 6, 12, 22), Date.UTC(2027, 2, 14, 22), Date.UTC(2027, 10, 7, 22)]) {
			const file = calendar({ place, text: 'Read a page — é ³'.repeat(9), link: 'https://example.com/?go=n1', at, now: 0 }), lines = file.replace(/\r\n /g, '').split('\r\n');
			assert.ok(file.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && file.endsWith('\r\n') && !/[^\r]\n/.test(file));
			const [, tz, y, mo, d, h, mi] = lines.find((l) => l.startsWith('DTSTART;'))!.match(/^DTSTART;TZID=(.+):(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)00$/)!;
			assert.equal(tz, zone);
			assert.ok(lines.includes(`TZID:${zone}`));
			// Read back by the machine's own knowledge of that zone.
			assert.equal(new Date(at).toLocaleString('sv-SE', { timeZone: zone }), `${y}-${mo}-${d} ${h}:${mi}:00`);
			// And by the rules in the file, with nothing else known.
			const off = (kind: string) => Number(lines[lines.indexOf(`BEGIN:${kind}`) + 3].match(/^TZOFFSETTO:-(\d\d)00$/)![1]), summer = at >= Date.UTC(2027, 2, 14, 10) && at < Date.UTC(2027, 10, 7, 6);
			assert.equal(Date.UTC(+y, +mo - 1, +d, +h, +mi) + off(summer ? 'DAYLIGHT' : 'STANDARD') * 3_600_000, at);
			assert.ok(lines.includes('SUMMARY:Books\\; and\\, more') && lines.includes('TRIGGER:-PT30M') && lines.some((l) => l.includes('Hours may change')));
		}
	}
	visit('nyc');
});
test('times are on the hour, in the city, and only when the hours can be read', () => {
	visit('nyc');
	const monday = new Date('2027-01-11T14:20:00-05:00'), { today, later } = times(place, monday);
	assert.deepEqual(today.map((t) => t.says), ['4 pm', '5 pm', '7 pm']);
	assert.deepEqual(later.map((t) => t.says), ['Tomorrow, 6 pm', 'Saturday, 2 pm', 'Sunday, 2 pm']);
	assert.equal(named(later[0].at, monday), 'Tomorrow, 6 pm');
	assert.deepEqual(times({ ...place, hours: undefined }, monday), { today: [], later: [], closed: [] });
	assert.deepEqual(times({ ...place, hours: 'by appointment' }, monday), { today: [], later: [], closed: [] });
	// January 18 is a holiday, and the hours say nothing about it.
	assert.ok(times(place, new Date('2027-01-17T12:00:00-05:00')).later.every((t) => !t.says.startsWith('Tomorrow')));
	assert.deepEqual(times(place, new Date('2027-01-17T12:00:00-05:00')).closed, ['Monday']);
	assert.deepEqual(times(place, new Date('2026-12-28T12:00:00-05:00')).closed, ['Thursday', 'Friday']);
	assert.deepEqual(times(place, monday).closed, []);
	// A bar is only offered after 5 pm, and then the line about its patio does not suit. The bar still does.
	assert.equal(times({ ...place, kind: 'bar', hours: 'Mo-Su 12:00-23:00' }, monday, 'thing-yard').today.length, 3);
	// Nobody sits outside on a March evening. In January the line suits no hour at all, and the place still does.
	const march = new Date('2027-03-08T14:20:00-05:00');
	assert.ok(times(place, march, 'thing-yard').later.length > 0 && times(place, march, 'thing-yard').later.every((t) => !/[5-9] pm/.test(t.says)));
	assert.deepEqual(times(place, monday, 'thing-yard'), times(place, monday));
	assert.deepEqual(times({ ...place, kind: 'bar', hours: 'Mo-Su 12:00-23:00' }, monday).today.map((t) => t.says), ['5 pm', '7 pm', '10 pm']);
});
