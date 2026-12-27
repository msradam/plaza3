import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import raw from './words.json' with { type: 'json' };
import { ask, meant, slip, unknown } from './ask.ts';
import { CITIES } from './city.ts';
import type { Area } from './data.ts';
import { CALM, lean, settle, type Words } from './mood.ts';

const words = raw as unknown as Words;
const areas = Object.fromEntries(CITIES.map((c) => [c.slug, JSON.parse(readFileSync(`static/places/${c.slug}.json`, 'utf8')).areas as Area[]]));
const near = (text: string, city = 'nyc') => ask(text, areas[city]).areas.map((a) => a[0]);
const mood = (text: string, city = 'nyc') => settle(CALM, lean(text, words, areas[city])).mood;

test('kinds of place are named, or refused', () => {
	const kinds = (text: string) => { const { kinds, refused } = ask(text); return [kinds.join(), refused.join()]; };
	for (const [text, yes, no] of [
		['board games and laughing', 'game', ''], ['coffee near a bookshop', 'book,cafe', ''], ['un café', 'cafe', ''], ['steak', '', ''], ['a corner for my book', '', ''],
		['not a cafe', '', 'cafe'], ['Not a café, a library', 'library', 'cafe'], ['I don’t want to go to a cafe', '', 'cafe'], ["dont want coffee", '', 'cafe'], ['nothing with games', '', 'game'],
		['no games but a library', 'library', 'game'], ['anywhere but a cafe', '', 'cafe'], ['books instead of coffee', 'book', 'cafe'], ['coffee, not at a cafe', '', 'cafe'],
		['not sure, maybe a library', 'library', ''], ['cant find a good library', 'library', ''], ['I don’t mind a cafe', 'cafe', ''], ['a libary with cofee', 'library,cafe', ''],
		['no cafes, bars or museums', '', 'cafe,bar,museum'], ['not a cafe, bar or library', '', 'library,cafe,bar'], ['I don’t want a museum, gallery or library', '', 'library,museum,gallery'], ['not a cafe, a bar, or a library', '', 'library,cafe,bar'], ['not a cafe, or a bar', '', 'cafe,bar'],
		['not a cafe, a library or a bookstore', 'library,book', 'cafe'], ['not a cafe, or maybe a library', 'library', 'cafe'], ['no coffee, somewhere with books or records', 'book,music', 'cafe'], ['no bars, but a cafe or a library', 'library,cafe', 'bar'],
		['a game cafe', 'game', ''], ['a board game cafe', 'game', ''], ['not a game cafe', '', 'game'], ['games and a cafe', 'game,cafe', ''], ['an art gallery', 'gallery', ''], ['an art museum', 'museum', ''], ['a coffeeshop', 'cafe', '']
	]) assert.deepEqual(kinds(text), [yes, no].map((k) => k), text);
});
test('neighborhoods are found inside ordinary sentences', () => {
	for (const [text, name] of [['Coffee in Harlem', 'Harlem'], ['somewhere quiet in east harlem please', 'East Harlem'], ['soho', 'SoHo'], ['union square, for a laugh', 'Union Square'], ['Midtown books', 'Midtown'], ['near the East Village.', 'East Village'], ['a cafe in Willaimsburg', 'Williamsburg']])
		assert.deepEqual(near(text), [name], text);
	assert.deepEqual(near('Astoria or Harlem'), ['Astoria', 'Harlem']);
	const no = ask('anywhere but midtown', areas.nyc);
	assert.deepEqual([no.areas, no.avoid], [[], ['Midtown']]);
	for (const text of ['not in Harlem', 'I don’t want to go to Harlem']) assert.deepEqual([near(text), ask(text, areas.nyc).avoid], [[], ['Harlem']], text);
	for (const text of ['not a cafe in Harlem', 'nothing loud in Harlem']) assert.deepEqual(near(text), ['Harlem'], text);
	assert.deepEqual(near('coffee in Harlem', 'la'), [], 'only this city’s');
});
test('of two neighborhoods with one name, the busier one is meant', () => {
	const [chelsea] = ask('Chelsea', areas.nyc).areas;
	assert.equal(chelsea[3], 'Manhattan');
	assert.ok(Math.abs(chelsea[1] + 74) < 0.02);
});
test('bars, museums, galleries and record stores', () => {
	const got = (text: string) => { const { kinds, refused } = ask(text, areas.nyc); return `${kinds} / ${refused}`; };
	for (const [text, want] of [['a pub', 'bar / '], ['grab a drink', 'bar / '], ['somewhere to drink tea', 'cafe / '], ['no bars', ' / bar'], ['I dont drink', ' / bar'], ['sober fun', ' / bar'], ['somewhere without alcohol', ' / bar'],
		['a musuem', 'museum / '], ['art', 'museum,gallery / '], ['old vinyl', 'music / '], ['a record store', 'music / '], ['set a record', ' / '], ['anything but a gallery', ' / gallery']]) assert.equal(got(text), want, text);
	assert.ok(ask('sober fun', areas.nyc).rest.some((r) => r.word === 'fun' && !r.no));
});
test('a borough is all of its neighborhoods', () => {
	const got = (text: string) => ask(text, areas.nyc).borough;
	assert.equal(got('coffee in Brooklyn')!.name, 'Brooklyn');
	assert.ok(got('coffee in Brooklyn')!.areas.includes('Park Slope') && !got('coffee in Brooklyn')!.areas.includes('Harlem'));
	assert.deepEqual(['the bronx', 'bronx books', 'staten island, quiet'].map((t) => got(t)?.name), ['The Bronx', 'The Bronx', 'Staten Island']);
	assert.deepEqual([got('Harlem, Manhattan'), near('Harlem, Manhattan')], [null, ['Harlem']]);
	assert.deepEqual(near('Brooklyn Heights'), ['Brooklyn Heights']);
	assert.ok(ask('not in Queens', areas.nyc).avoid.includes('Astoria') && !got('not in Queens'));
	assert.equal(ask('quiet in Staten Island', areas.nyc).rest.map((r) => r.word).join(' ').trim(), 'quiet in');
});
test('names that are ordinary words need to be used as places', () => {
	for (const [city, text, name] of [['sf', 'on a mission to read', ''], ['sf', 'coffee in the Mission', 'Mission'], ['sf', 'Mission', 'Mission'], ['sf', 'a cafe with an ocean view', ''], ['chicago', 'lake view and a book', ''], ['chicago', 'books in Lake View', 'Lake View'], ['chicago', 'keep me in the loop', 'The Loop'], ['nyc', 'digital nomad table', ''], ['nyc', 'tea near nomad', 'NoMad'], ['la', 'my palms are sweating', '']])
		assert.deepEqual(near(text, city), name ? [name] : [], text);
	for (const c of CITIES) for (const a of areas[c.slug]) assert.deepEqual(near(`coffee in ${a[0]}`, c.slug), [a[0]], `${c.slug}: ${a[0]}`);
});
test('a neighborhood is not a mood', () => {
	for (const name of ['Harlem', 'Midtown', 'SoHo', 'Union Square']) {
		assert.equal(mood(name), null, name);
		assert.equal(mood(`laughing in ${name}`), mood('laughing'), name);
	}
});
test('near me is heard, unless it is refused', () => {
	for (const text of ['coffee near me', 'something nearby', 'a book, close by', 'walking distance']) assert.ok(ask(text).near, text);
	for (const text of ['near the park', 'not near me', '']) assert.ok(!ask(text).near, text);
});
test('the mood holds still when a sentence is only put differently', () => {
	for (const text of ['laughing with friends', 'a quiet corner to read', 'board games and laughing', 'talk over coffee', 'work on my laptop for hours'])
		for (const more of ['I am looking for ', 'can you find me ', 'maybe somewhere good for ']) assert.equal(mood(more + text), mood(text), more + text);
	assert.equal(mood('laguhing with freinds'), mood('laughing with friends'));
	assert.equal(mood('qwxz constructor toString'), null);
	for (const text of ['I am looking for something', 'a library', 'coffee', 'a cafe in Harlem']) assert.equal(mood(text), null, text);
	assert.ok(lean('I dont want to go anywhere quiet', words)!.cognitive_separation < 0);
	assert.ok(lean('nothing loud but quiet', words)!.cognitive_separation > 0);
});
test('a slip of the finger is forgiven, another word is not', () => {
	for (const [a, b] of [['libary', 'library'], ['freinds', 'friends'], ['cofffee', 'coffee']]) assert.ok(slip(a, b), a);
	for (const [a, b] of [['lonely', 'lovely'], ['cat', 'act'], ['quiet', 'quiet'], ['blushing', 'flushing']]) assert.ok(!slip(a, b), a);
	assert.equal(meant('abcdef', ['abcde', 'abcdeef', 'abcdeg']), 'abcdeef');
});
test('neighborhoods go by the names people use', () => {
	for (const [city, text, name] of [['sf', 'a cafe in the Castro', 'Castro District'], ['sf', 'soma', 'South of Market'], ['sf', 'coffee in the Marina', 'Marina District'], ['sf', 'a marina with boats', ''], ['sf', 'books in the haight', 'Haight-Ashbury'], ['nyc', 'a bar in the LES', 'Lower East Side'], ['nyc', 'bed-stuy coffee', 'Bedford-Stuyvesant'], ['philly', 'a cafe near Rittenhouse', 'Rittenhouse Square'], ['boston', 'southie', 'South Boston'], ['seattle', 'capitol hill', 'Capitol Hill']])
		assert.deepEqual(near(text, city), name ? [name] : [], text);
	assert.deepEqual(ask('not in Harlem, SoHo or Chelsea', areas.nyc).avoid, ['Harlem', 'SoHo', 'Chelsea']);
});
test('a place we do not know is named, and nothing else is', () => {
	const lost = (text: string, city = 'New York', slug = 'nyc') => unknown(text, ask(text, areas[slug]), city);
	for (const [text, name] of [['cafe in Boston', 'Boston'], ['coffee near the Golden Gate', 'Golden Gate'], ['a cafe in New York', ''], ['bar by Washington Square Park', 'Washington Square Park'], ['a book by Toni Morrison', ''], ['tea at Central Park', 'Central Park'], ['coffee in Harlem', ''], ['coffee in peace', ''], ['books in Brooklyn', ''], ['COFFEE IN PEACE', ''], ['somewhere open in January', ''], ['', '']]) assert.equal(lost(text), name, text);
});
test('a "not" that refuses nothing, or only some of a kind, takes no kind away', () => {
	for (const [text, kinds] of [['Aren’t there any museums open in Brooklyn?', 'museum'], ['I haven’t been to a museum in years, take me to one', 'museum'], ['bar with food and a patio, not a sports bar', 'bar'], ['museums but not art museums', 'museum'], ['nothing fancy just a museum', 'museum'], ['I wouldn’t mind a beer', 'bar'], ['don’t you have any bookstores?', 'book'], ['a cafe, not a loud bar', 'cafe'], ['a bookshop with a cafe inside', 'book']]) {
		const got = ask(text);
		assert.deepEqual([got.kinds.join(), got.refused.join()], [kinds, ''], text);
	}
	for (const [text, refused] of [['not a bar', 'bar'], ['I don’t want to go to a museum', 'museum'], ['not in the mood for a bar', 'bar'], ['no wine bars', 'bar'], ['no crowds or bars', 'bar'], ['I don’t drink coffee', 'cafe']]) assert.equal(ask(text).refused.join(), refused, text);
});
test('jazz is not "near me", and an animal somebody avoids or lost is not a wish', () => {
	assert.ok(!ask('jazz tonight').near && ask('jazz tonight').things.includes('live'));
	for (const text of ['a cafe but I’m afraid of dogs', 'allergic to cats, need a cafe']) assert.deepEqual([ask(text).things.length, ask(text).without.length], [0, 1], text);
	assert.deepEqual(ask('my dog died today').things, []);
	assert.deepEqual([ask('free museum').things, ask('I am free tonight').things, ask('gluten free cafe').things], [['free'], [], []]);
	assert.equal(ask('a bookshop in Cambridge', areas.boston).borough?.name, 'Cambridge');
});
