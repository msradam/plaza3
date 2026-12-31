import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import raw from './words.json' with { type: 'json' };
import { ask, meant, slip, unknown, cannot, elsewhere, lacks } from './ask.ts';
import { CITIES } from './city.ts';
import type { Area } from './data.ts';
import { CALM, settle, type Words } from './mood.ts';
import { heard, lean, plainly, says } from './read.ts';

const words = raw as unknown as Words;
const areas = Object.fromEntries(CITIES.map((c) => [c.slug, JSON.parse(readFileSync(`static/places/${c.slug}.json`, 'utf8')).areas as Area[]]));
const marks = Object.fromEntries(CITIES.map((c) => [c.slug, JSON.parse(readFileSync(`static/places/${c.slug}.json`, 'utf8')).marks as Area[]]));
const near = (text: string, city = 'nyc') => ask(text, areas[city]).areas.map((a) => a[0]);
const mood = (text: string, city = 'nyc') => settle(CALM, lean(text, words, areas[city])).mood;

test('having no money asks for free entry, except where something is for sale', () => {
	for (const text of ['I have no money', 'im broke', 'broke today', 'no money, somewhere quiet', 'something free to do', 'free stuff', 'dont want to spend money', 'I can’t afford anything', 'a library, I am so broke', 'free', 'free somewhere quiet', 'broke and bored', 'without paying', 'no money but a museum please', 'low on cash', 'somewhere free of charge']) assert.deepEqual(ask(text).things, ['free'], text);
	for (const text of ['a bar, i have no money', 'my heart broke', 'we broke up', 'gluten free stuff', 'something free of noise', 'I feel free', 'I am free tonight', 'money is no problem', 'no cash just card', 'a smoke free place', 'free, after 5', 'my laptop fell and broke, need a quiet place', 'free, until 5', 'not paying attention']) assert.ok(!ask(text).things.includes('free'), text);
});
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
test('a refusal ends where people end it, with or without a comma', () => {
	/** Kinds asked for, kinds refused, things asked for, things refused, neighborhoods, neighborhoods refused. */
	const all = (text: string, city = 'nyc') => { const a = ask(text, areas[city]); return [a.kinds, a.refused, a.things, a.without, a.areas.map((x) => x[0]), a.avoid].map((x) => x.join()).join('|'); };
	for (const [text, want, city] of [
		['im not a big bar person', '|bar||||', 'philly'], ['im not a huge coffee person', '|cafe||||'], ['I don’t want a restaurant cafe or bar', '|cafe,bar||||'],
		['haven’t had good luck with bars lately', '|bar||||'], ['havent gone to bars since i quit drinking', '|bar||||'], ['I dont you know like bars', '|bar||||'], ['dont you dare give me a bar', '|bar||||'],
		['not too crowded cafe', 'cafe|||||'], ['no crowds a quiet bar', 'bar|||||'], ['I dont want a bar I want a cafe', 'cafe|bar||||'], ['I’m not looking for a bar just a cafe', 'cafe|bar||||'],
		['not a museum just coffee', 'cafe|museum||||'], ['instead of a cafe a bookstore', 'book|cafe||||'], ['sick of coffee bookstore pls', 'book|cafe||||'], ['no kids pls 🙏 a cafe with a patio', 'cafe||yard|||'],
		['im allergic to cats need a cafe', 'cafe|||cat||'], ['I am not from here where is museum in chelsea', 'museum||||Chelsea|'], ['I do not speak good English want coffee', 'cafe|||||'], ['dont want a cafe wanna see art', 'museum,gallery|cafe||||'],
		['bar in the castro not too loud with a pool table', 'bar||pool||Castro District|', 'sf'], ['cafe not too busy with a fireplace', 'cafe||fire|||'], ['cafe no dogs patio pls', 'cafe||yard|dogs||'], ['a bookstore not in harlem in chelsea', 'book||||Chelsea|Harlem'],
		['um a bar no wait a bookstore', 'book|||||'], ['a library no sorry I mean a museum', 'museum|||||'], ['a museum actually no a bookstore', 'book|||||'], ['a bar never mind a cafe', 'cafe|||||'], ['bar no actually not a bar a cafe', 'cafe|bar||||'], ['book store in ballard no wait fremont', 'book||||Fremont|', 'seattle'],
		['a cafe in harlem no wait a bookstore', 'book||||Harlem|'], ['cafe w/o dogs', 'cafe|||dogs||'], ['coffee w/ patio pls no bars', 'cafe|bar|yard|||'], ['no dogs, cafe or library', 'library,cafe|||dogs||'], ['no bar, want museum or library', 'library,museum|bar||||'],
		['I quit drinking somewhere to hang out', '|bar||||'], ['dnt want a bar tonight', '|bar||||'], ['a bar not the mission', 'bar|||||Mission', 'sf'], ['anything but the mission', '|||||Mission', 'sf'], ['bar with pool tables', 'bar||pool|||'], ['play a game of pool', '||pool|||'], ['outside seating', '||yard|||'],
		['fenway', '||||Fenway-Kenmore|', 'boston'], ['lakeview', '||||Lake View|', 'chicago'],
		// These worked before and still should.
		['no cafes bars or museums', '|cafe,bar,museum||||'], ['no bars or cafes', '|cafe,bar||||'], ['no bars and cafes', '|cafe,bar||||'], ['no wine bars or pubs', '|bar||||'], ['I don’t want to sit in a bar', '|bar||||'], ['don’t give me a bar', '|bar||||'], ['I dont think I want a bar', '|bar||||'], ['no interest in a bar', '|bar||||'], ['never been a fan of bars', '|bar||||'], ['i have nowhere to go, a cafe', 'cafe|||||'], ['I don’t do well with crowds, a library', 'library|||||'],
		['not a cafe with dogs', '|cafe||dogs||'], ['nowhere with dogs', '|||dogs||'], ['no bars pls im sober', '|bar||||'], ['i no want bar, i want museum', 'museum|bar||||'], ['not in harlem or chelsea', '|||||Harlem,Chelsea'], ['no bars i mean it', '|bar||||'], ['a cafe, never mind the noise', 'cafe|||||'], ['a cafe actually no bars', 'cafe|bar||||'], ['no wait times, a museum', 'museum|||||'], ['cant stand bars', '|bar||||'], ['no coffee shops', '|cafe||||'], ['not a wine bar', '|bar||||'], ['not really a bar person', '|bar||||'], ['cafe please not the one with dogs', 'cafe|||dogs||'], ['no bar / cafe', '|cafe,bar||||'], ['never too late for a bar', 'bar|||||'], ['no worries a cafe is fine', 'cafe|||||']
	]) assert.equal(all(text, city), want, text);
});
test('neighborhoods are read the way people name them, and what was refused stays refused', () => {
	const all = (text: string, city = 'nyc') => { const a = ask(text, areas[city]); return [a.kinds, a.refused, a.things, a.without, a.areas.map((x) => x[0]), a.avoid].map((x) => x.join()).join('|'); };
	for (const [text, want, city] of [
		// Names that are ordinary words.
		['mission coffee', 'cafe||||Mission|', 'sf'], ['loop coffee', 'cafe||||The Loop|', 'chicago'], ['old city bar', 'bar||||Old City|', 'philly'], ['an old town bar', 'bar|||||', 'chicago'], ['the Mission tonight', '||||Mission|', 'sf'], ['Old City or Fishtown', '||||Old City,Fishtown|', 'philly'],
		['a bar, no Mission', 'bar|||||Mission', 'sf'], ['avoid the Loop', '|||||The Loop', 'chicago'], ['skip the Marina', '|||||Marina District', 'sf'], ['drinks at sunset', 'bar|||||', 'sf'], ['sunset drinks', 'bar|||||', 'sf'], ['coffee in the sunset', 'cafe||||Sunset District|', 'sf'],
		['a cozy old place', '|||||'], ['jamaican food', '|||||'], ['I want to sing a ballad', '|||||', 'seattle'], ['meeting my friend chelsea', '|||||'],
		// Out of somewhere, and names inside of longer ones.
		['far from Midtown', '|||||Midtown'], ['not far from Midtown', '||||Midtown|'], ['get me out of Midtown', '|||||Midtown'], ['don’t send me to harlem', '|||||Harlem'], ['coffee in West Hollywood', 'cafe|||||', 'la'], ['Spanish Harlem', '||||East Harlem|'], ['Downtown Brooklyn', '||||Downtown Brooklyn|'], ['lower queen anne', '||||Uptown|', 'seattle'],
		// Refusals without a "not", and none where nobody made one.
		['bored of bars', '|bar||||'], ['too many bars lately', '|bar||||'], ['done with museums', '|museum||||'], ['done with work coffee please', 'cafe|||||'], ['I’d rather a bar than a cafe', 'bar|cafe||||'], ['I’d rather read than drink', '|bar||||'], ['dog free cafe', 'cafe|||dogs||'], ['alcohol-free please', '|bar||||'],
		['doesn’t have to be a bar', '|||||'], ['not opposed to a bar', 'bar|||||'], ['I have no one to drink with', '|||||'], ['a cafe where nobody minds if I sit by the window', 'cafe||window|||'], ['no one will mind, no window seats', '|||window||'], ['I don’t hate museums', 'museum|||||'], ['I don’t drink coffee, tea please', 'cafe|||||'], ['I don’t care for bars', '|bar||||'], ['I do not have the energy for a bar', '|bar||||'],
		['I don’t particularly want a bar', '|bar||||'], ['I do not at all want a bar', '|bar||||'], ['no thanks to bars', '|bar||||'], ['no bars museums galleries', '|bar,museum,gallery||||'], ['no dogs cats', '|||cat,dogs||'], ['no coffee bookstore pls', 'book|cafe||||'],
		// A change of mind takes back only what it names.
		['no bars, wait no museums either', '|bar,museum||||'], ['no bars or wait no cafes', '|cafe,bar||||'], ['no bars, i mean no cafes either', '|bar,cafe||||'], ['no dogs, make it a cafe with wifi', 'cafe||wifi|dogs||'], ['not in Harlem, I mean not in SoHo', '|||||Harlem,SoHo'], ['a bar wait no a cafe', 'cafe|||||'],
		// What a second look at these rules found.
		['a cafe near Harlem but not in Harlem', 'cafe||||Harlem|Harlem'], ['it doesn’t have to be a museum or a bar', '|||||'], ['doesn’t have to be a cafe or bar', '|||||'], ['a cafe, I don’t want to leave Harlem', 'cafe||||Harlem|'], ['without leaving Harlem', '||||Harlem|'], ['can’t leave Midtown', '||||Midtown|'], ['not very far from Midtown', '||||Midtown|'],
		['I don’t have much time need a coffee', 'cafe|||||'], ['no energy need coffee', 'cafe|||||'], ['not feeling lonely want a bar', 'bar|||||'], ['not a family place want a bar', 'bar|||||'], ['I want a Corona', '|||||'], ['watch the Sunset', '|||||', 'sf'], ['on a Mission for coffee', 'cafe|||||', 'sf'],
		['coffee not far from the loop', 'cafe||||The Loop|', 'chicago'], ['coffee not far from the mission', 'cafe||||Mission|', 'sf'], ['near the mission cafe', 'cafe||||Mission|', 'sf'], ['coffee with a friend soho', 'cafe||||SoHo|'], ['a big game cafe', 'game|||||'],
		['somewhere not crowded away from Midtown', '|||||Midtown'], ['no crowds far from midtown', '|||||Midtown'], ['I don’t feel great get me out of midtown', '|||||Midtown'], ['I don’t want to go away from Midtown', '||||Midtown|'],
		['I have no patience with bars', '|bar||||'], ['I don’t have the energy to find a bar', '|bar||||'], ['I don’t truly want a museum', '|museum||||'], ['I don’t have the time to find a museum', '|museum||||'],
		['it doesn’t have to be a museum, coffee is fine too', 'cafe|||||'], ['it doesn’t have to be a bar, a cafe is fine', 'cafe|||||'], ['coffee near the main library', 'cafe|||||'], ['a bar near the whitney museum', 'bar|||||'], ['a bar near the harlem library', 'bar||||Harlem|'], ['a bar for the big game', 'bar|||||'], ['a bar showing the big game', 'bar|||||'],
		['Ich möchte Leute treffen, aber keine Bar', '|bar||||'], ['kein Café', '|cafe||||'], ['Ich will nicht in eine Bar', '|bar||||'], ['pas de bar', '|bar||||'], ['ningún bar', '|bar||||'], ['nada de bar', '|bar||||'],
		['I don’t need much I want a bar', 'bar|||||'],
		['a Mission cafe', 'cafe||||Mission|', 'sf'], ['a Loop coffee shop', 'cafe||||The Loop|', 'chicago'],
		// Words that only look like a kind or a thing.
		['a bar to watch the game', 'bar|||||'], ['hot dog', '|||||'], ['sushi bar', '|||||'], ['a bar near the library', 'bar|||||'], ['lunch before the museum', '|||||'], ['cafe with board games', 'game,cafe||games|||'], ['board games and beer', 'game,bar||games|||'], ['a bar with music', 'bar||live|||'], ['a cafe, no coffee snobs', 'cafe|||||'], ['a comic shop near me', 'book||comics|||'], ['a brewery', 'bar||brew|||'], ['a museum, no modern art', 'museum|||||'], ['a bar, no beer snobs', 'bar|||||']
	]) assert.equal(all(text, city), want, text);
	assert.ok(ask('not far from me').near);
	const but = ask('a bar in williamsburg not brooklyn', areas.nyc);
	assert.deepEqual([but.areas[0][0], but.avoid.includes('Williamsburg'), but.avoid.includes('Bushwick')], ['Williamsburg', false, true]);
	assert.equal(unknown('coffee in west hollywood', ask('coffee in west hollywood', areas.la), 'Los Angeles'), 'West Hollywood');
});
test('landmarks are places to look around, and never get in the way of a neighborhood', () => {
	const all = (text: string, city = 'nyc') => { const a = ask(text, [...areas[city], ...marks[city]]); return [a.kinds, a.refused, a.areas.map((x) => x[0]), a.avoid].map((x) => x.join()).join('|'); };
	for (const [text, want] of [
		['coffee near Times Square', 'cafe||Times Square|'], ['coffee near times sq', 'cafe||Times Square|'], ['a bar by the Brooklyn Museum', 'bar||The Brooklyn Museum|'],
		['a bar near the High Line', 'bar||The High Line|'], ['tea near the Met', 'cafe||The Met|'], ['a bookshop near Grand Central', 'book||Grand Central|'],
		['somewhere quiet near Washington Square Park', '||Washington Square Park|'], ['I met a friend', '|||'], ['a museum in Brooklyn', null]
	] as const) want === null ? assert.ok(all(text).startsWith('museum|')) : assert.equal(all(text), want, text);
	for (const c of CITIES) {
		const every = [...areas[c.slug], ...marks[c.slug]];
		for (const a of areas[c.slug]) assert.deepEqual(ask(`coffee in ${a[0]}`, every).areas.map((x) => x[0]), [a[0]], `${c.slug}: ${a[0]}`);
		for (const m of marks[c.slug]) for (const name of [m[0], ...(m[4] ?? [])]) {
			assert.deepEqual(ask(`coffee near ${name}`, every).areas.map((x) => x[0]), [m[0]], `${c.slug}: ${name}`);
			assert.ok(areas[c.slug].some((a) => a[0] === m[5]), `${m[0]} is in ${m[5]}`);
		}
	}
	const by = (name: string) => marks.nyc.find((m) => m[0] === name)![5];
	for (const [text, want] of [
		// Saying no to a sight, or comparing with it, is not asking for it.
		['coffee, not on Wall Street', `cafe|||${by('Wall Street')}`], ['coffee not on the High Line', `cafe|||${by('The High Line')}`], ['not as crowded as Times Square', `|||${by('Times Square')}`],
		['somewhere less touristy than Times Square', `|||${by('Times Square')}`], ['away from the crowds of Times Square', `|||${by('Times Square')}`], ['get me out of Times Square', `|||${by('Times Square')}`],
		// Where somebody is coming from is where they are.
		['just leaving the Met, need coffee', 'cafe||The Met|'], ['coming out of Penn Station, want a coffee', 'cafe||Penn Station|'],
		// Any such museum, that museum, and near it.
		['a natural history museum', 'museum|||'], ['the natural history museum', 'museum||The Natural History Museum|'], ['near the natural history museum', '||The Natural History Museum|'],
		['my friend Whitney wants coffee', 'cafe|||'], ['drinks with Whitney', 'bar|||'], ['a bar near the Whitney', 'bar||The Whitney|']
	]) assert.equal(all(text).replace(/,[^|]*$/, ''), want, text);
	// The next street over is no answer either, and a letter dropped from coffee is still coffee.
	const shun = ask('not near Times Square', [...areas.nyc, ...marks.nyc]).avoid;
	assert.ok(shun.length > 1 && shun.length < 8, shun.join());
	assert.deepEqual([all('coffe near times square'), all('a cafe near the New York Public Library')], ['cafe||Times Square|', 'cafe|||']);
	// Not one they hate, have left or are standing in, and a list or a likeness is still a wish.
	for (const [text, want] of [
		['not the Brooklyn Museum', '|||Prospect Heights'], ['we are at the Brooklyn Museum and hungry', '||The Brooklyn Museum|'], ['take me to the Brooklyn Museum', 'museum||The Brooklyn Museum|'],
		['coffee somewhere cute such as Park Slope', 'cafe||Park Slope|'], ['I want somewhere as lively as SoHo', '||SoHo|'], ['quieter than Midtown', '|||Midtown'], ['nothing on in Harlem', '||Harlem|'], ['a bar with Chelsea views', 'bar||Chelsea|'],
		['coffee? nah, a bar', 'bar|||'], ['a bar if theres no cafe open', 'cafe,bar|||'], ['SoHo is too crowded, coffee', 'cafe|||SoHo'], ['my office in SoHo is too loud, coffee', 'cafe||SoHo|'], ['the cafe in SoHo is too crowded, a library', 'library,cafe|||SoHo'],
		['how about the Brooklyn Museum', 'museum||The Brooklyn Museum|'], ['spend an hour in the Brooklyn Museum', 'museum||The Brooklyn Museum|'], ['no bars as loud as Midtown', '|bar||Midtown'],
		['nothing loud, or if not, a cafe', 'cafe|||'], ['no stairs or bars', '|bar||'], ['no stairs, bars or museums', '|bar,museum||'], ['no stairs, a bar', 'bar|||'], ['drinks before the knicks game', 'bar|||']
	]) assert.equal(all(text), want, text);
	const things = (text: string) => { const a = ask(text, areas.nyc); return `${a.things.join()}|${a.without.join()}`; };
	// A refusal that runs on never takes the way in from somebody in a wheelchair.
	for (const text of ['my friend cant walk far and uses a wheelchair', 'nowhere without wheelchair access', 'no steps please, a bar', 'my dad cant use steps', 'my mom uses a walker', 'bad knees, a museum', 'too many stairs for me', 'a step free gallery', 'my friend is in a chair']) assert.equal(things(text), 'chair|', text);
	assert.equal(things('my dad uses a wheelchair, a cafe. nah, a bar with a patio'), 'chair,yard|');
	for (const text of ['a free science museum', 'museum, no entry fee', 'museums in brooklyn that are free', 'museum but not one you have to pay for']) assert.equal(things(text), 'free|', text);
	for (const text of ['a museum, I am free until 5', 'a museum, it doesnt have to be free', 'my friend is free, a museum', 'no wheelchair needed, a cafe', 'sit in a chair with coffee', 'my heart is broken', 'I have a free Saturday, a museum', 'a free museum? nah, a bar', 'a museum, I dont want to pay attention to the time', 'we are free tonight, a museum', 'I have a free afternoon, a museum']) assert.equal(things(text), '|', text);
	assert.deepEqual([ask('coffee in brookyln', areas.nyc).borough?.name, ask('bar in manhatten', areas.nyc).borough?.name, unknown('a bar on Bedford Avenue', ask('a bar on Bedford Avenue', areas.nyc), 'New York'), unknown('coffee near the L train', ask('coffee near the L train', areas.nyc), 'New York')], ['Brooklyn', 'Manhattan', 'Bedford Avenue', '']);
	assert.equal(all('study in the common area of a library', 'boston'), 'library|||');
	assert.equal(all('coffee by the common', 'boston'), 'cafe||Boston Common|');
	assert.equal(all('in the broad sense, something fun', 'la'), '|||');
	assert.equal(all('not near Times Square').split('|')[3].split(',')[0], marks.nyc.find((m) => m[0] === 'Times Square')![5]);
});

test('stairs refuse only what is listed with them, and a stroller somebody does not want is no need', () => {
	const read = (text: string) => { const a = ask(text); return [a.kinds.join(), a.refused.join(), a.things.join()].join('|'); };
	for (const [text, is] of [['no steps, coffee or tea', 'cafe||chair'], ['can’t leave the stroller outside', '|bar|chair'], ['a cafe that doesn’t mind a stroller', 'cafe||chair'], ['a cafe, no stroller', 'cafe||'], ['a cafe with no kids or stroller', 'cafe||'], ['a cafe, didn’t bring the stroller', 'cafe||'], ['a cafe, not without a stroller', 'cafe||chair'], ['a cafe, most places don’t let me bring a stroller inside', 'cafe||chair'], ['I can’t bring a pushchair inside most cafes', 'cafe||chair'], ['never without a stroller inside', '|bar|chair'], ['can’t bring the stroller through narrow doors', '|bar|chair'], ['a bar with no cover or two drink minimum', 'bar||'], ['a bar with no cover or two-drink minimum', 'bar||'], ['I can’t bring the stroller up stairs', '|bar|chair'], ['a cafe, no kids or stroller inside', 'cafe||'], ['I don’t hate elevators, need one', '||chair'], ['no cover or wine bars', '|bar|'], ['no cover or bookstores', '|book|'], ['no cover or a museum', 'museum||'], ['bad knees and coffee', 'cafe||chair'], ['no stairs, bars or museums', '|bar,museum|chair'], ['a cafe without strollers', 'cafe||'], ['no cover bar tonight', 'bar||'], ['no cover or bars', '|bar|'], ['no cover or a museum', 'museum||'], ['no cover or drink minimum, live music', '||live'], ['a cafe without a stroller in sight', 'cafe||'], ['I hate elevators', '||'], ['a museum, no cash but I have a card', 'museum||'], ['no cash', '||free'], ['a chill free place', '||free'], ['avoid places without elevators', '||chair'], ['crutches, a museum', 'museum||chair']]) assert.equal(read(text), is, text);
});
test('what cannot be looked for is said, and nothing else is', () => {
	for (const text of ['lunch under $10', 'a cheap bar', 'cheapest coffee']) assert.equal(cannot(text), 'We do not know prices.');
	for (const text of ['cafe tomorrow morning', 'a bar open late', 'a cafe open until midnight', 'museum on Sunday', 'bookstore at 3pm']) assert.match(cannot(text), /^This goes by what is open now\. Change “Going” to pick a later time\.$/);
	// With a later time chosen already, that would not be true, and typed words still set no time.
	assert.equal(cannot('cafe tomorrow morning', true), '');
	assert.equal(cannot('a cheap bar open late', true), 'We do not know prices.');
	for (const text of ['somewhere quiet', 'a bar at the High Line', 'open to anything', 'a sunny cafe tonight', 'ice cream sundae']) assert.equal(cannot(text), '');
});
test('another of our cities is known by name, and this one and its streets are left alone', () => {
	const other = (text: string, here = 'nyc') => elsewhere(text, ask(text), here)?.slug;
	assert.deepEqual(['cafe in Philadelphia', 'museum in Boston', 'bookstore in chicago', 'a bar in LA', 'cafe near SF', 'a cafe in Cambridge'].map((t) => other(t)), ['philly', 'boston', 'chicago', 'la', 'sf', 'boston']);
	for (const t of ['a cafe in New York', 'near Boston Road', 'Chicago pizza', 'a cafe']) assert.equal(other(t), undefined, t);
	assert.equal(other('cafe in New York City', 'la'), 'nyc');
});

test('the two words the owner gave a meaning have it, and only when they are meant', () => {
	for (const text of ['lonely', 'I feel lonely', 'lonely tonight', 'I’m so lonely']) assert.equal(mood(text), 'relationship_initiation', text);
	for (const text of ['Somewhere quiet, but not lonely', 'not lonely', 'lovely']) assert.notEqual(mood(text), 'relationship_initiation', text);
	for (const text of ['bored', 'I am bored', 'so bored tonight']) assert.ok(mood(text) === null && plainly(ask(text)), text);
	assert.ok(!plainly(ask('asdfgh')));
});
test('a kind of place that we do not have is said plainly, and is not read as a mood', () => {
	for (const [text, says] of [['park', 'parks'], ['tacos', 'restaurants'], ['a restaurant', 'restaurants'], ['movie theater', 'movie theaters'], ['go to the movies', 'movie theaters'], ['tacos in Harlem', 'restaurants'], ['a gym', 'gyms']]) {
		assert.equal(lacks(ask(text, areas.nyc)), `We have no ${says}.`, text);
		assert.equal(mood(text), null, text);
	}
	for (const text of ['a cafe near the park', 'near a park', 'after the movies', 'not a restaurant', 'no parks', 'pizza and beer', 'Park Slope', 'near Central Park', 'a park bench', 'quiet']) assert.equal(lacks(ask(text, [...areas.nyc, ...marks.nyc])), '', text);
});
test('what is not a mood is said back', () => {
	for (const [text, says] of [['coffee in Harlem', 'A cafe near Harlem'], ['bookstore', 'A bookstore'], ['not a bar', 'Not a bar'], ['a museum in Brooklyn', 'A museum in Brooklyn'], ['somewhere near me', 'Somewhere near you'], ['a cafe with a fireplace', 'A cafe with a fireplace'], ['tacos in Harlem', 'Somewhere near Harlem'], ['I want to laugh', ''], ['', '']])
		assert.equal(heard(ask(text, areas.nyc)), says, text);
});

test('a mood with a kind that has none is said before the button is pressed', () => {
	const said = (text: string, felt = true) => says(text, ask(text, areas.nyc), felt);
	assert.equal(said('a quiet bar'), 'A bar. We cannot tell which bars suit a mood, so any open one may come up.');
	assert.equal(said('a quiet bar in Harlem'), 'A bar near Harlem. We cannot tell which bars suit a mood, so any open one may come up.');
	assert.equal(said('a bar', false), 'A bar');
	assert.equal(said('a quiet cafe'), 'A cafe');
	assert.equal(said('a quiet cafe or a bar'), 'A cafe or a bar');
});

test('somebody bringing a child is dealt no bar, unless they name a kind of place', () => {
	const got = (text: string) => ask(text, areas.nyc).refused.join();
	for (const text of ['somewhere to take my 8 year old daughter', 'family afternoon with the kids', 'with my toddler', 'out with the baby', 'something for my twelve year old', 'kid friendly please', 'me and my 3yo', 'somewhere I can bring the stroller in']) assert.equal(got(text), 'bar', text);
	for (const text of ['no kids', 'kid free afternoon', 'a night off from the kids', 'the kids are at school', 'we got a sitter for the kids', 'like a kid again', 'my 30 year old son', 'once the kids are asleep', 'a quiet corner']) assert.equal(got(text), '', text);
	const asked = ask('a bar where I can bring my kids', areas.nyc);
	assert.deepEqual([asked.kinds, asked.refused, asked.young], [['bar'], [], undefined]);
	assert.equal(ask('with my toddler', areas.nyc).young, true);
	assert.equal(got('a cafe that doesn’t mind a stroller'), '');
});
