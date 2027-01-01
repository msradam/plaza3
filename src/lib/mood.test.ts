import assert from 'node:assert/strict';
import test from 'node:test';
import raw from './words.json' with { type: 'json' };
import list from './neighbors.json' with { type: 'json' };
import { ask, lean, picked, reading, strongest } from './read.ts';
import { CALM, only, second, settle, suited, type Lean, type Words } from './mood.ts';
import { grave } from './grave.ts';

const words = raw as unknown as Words;
const at = (much: Partial<Lean>): Lean => ({ ...only('equalizer'), equalizer: 0, ...much });

test('the sum is the one classifier/words.py does', () => {
	const w: Words = { keys: ['equalizer', 'playful_mood'], spread: [0.1, 0.2], words: { quiet: [10, 0], room: [0, 20], 'quiet room': [6, 4] } };
	const got = lean('A QUIET room', w)!;
	assert.ok(Math.abs(got.equalizer - (0.16 / Math.sqrt(3)) / 0.1) < 1e-9);
	assert.ok(Math.abs(got.playful_mood - (0.24 / Math.sqrt(3)) / 0.2) < 1e-9);
	assert.equal(lean('zzz', w), null);
	assert.ok(lean('no quiet', w)!.equalizer < 0);
	assert.ok(lean('no fuss, quiet', w)!.equalizer > 0);
});
test('the words that ship can be read', () => {
	assert.equal(words.keys.length, 8);
	for (const v of Object.values(words.words)) assert.equal(v.length, 8);
	assert.equal(settle(CALM, lean('board games and laughing', words)).mood, 'playful_mood');
	assert.equal(settle(CALM, lean('qwxz', words)).mood, null);
	assert.equal(lean('', words), null);
});
test('the words that moved a reading most come first, each with its mood', () => {
	const w: Words = { keys: ['equalizer', 'playful_mood'], spread: [0.1, 0.2], words: { quiet: [10, 0], room: [0, 30], 'quiet room': [6, 4], dull: [0, 0] } };
	// 30 in a spread of 0.2 is more than 10 in a spread of 0.1, and the pair's 6 beats its own 4 the same way.
	assert.deepEqual(strongest('a quiet room', w), [{ word: 'room', mood: 'playful_mood', toward: true }, { word: 'quiet', mood: 'equalizer', toward: true }, { word: 'quiet room', mood: 'equalizer', toward: true }]);
	assert.deepEqual(strongest('no quiet, dull', w), [{ word: 'quiet', mood: 'equalizer', toward: false }]);
	assert.equal(strongest('a quiet room', w, [], 1).length, 1);
	const says = (text: string) => strongest(text, words).map((p) => `${p.word} ${p.toward ? 'to' : 'from'} ${p.mood}`);
	assert.deepEqual(says('quiet corner to read alone'), ['quiet to cognitive_separation', 'read to active_passive', 'to read to active_passive', 'alone to equalizer']);
	assert.deepEqual(says('no talking, just a calm place to think'), ['talking from communication_activity', 'calm to cognitive_separation']);
	assert.deepEqual(says('laugh with friends'), ['friends to relationship_initiation', 'laugh to playful_mood', 'with friends to communication_activity']);
	assert.equal(says('board games and laughing, cards, jokes and a loud happy crowd').length, 5);
	assert.deepEqual(says('lonely'), ['lonely to relationship_initiation']);
	// A kind of place is not a mood, and neither is a word nobody knows: `lean` is null for both, so nothing moved it.
	for (const text of ['coffee', 'qwxz zzz', '']) assert.deepEqual([lean(text, words), says(text)], [null, []], text);
});
test('a word the model never learned is read as its neighbor, and says so', () => {
	const w: Words = { keys: ['equalizer', 'playful_mood'], spread: [0.1, 0.2], words: { quiet: [10, 0], 'very quiet': [0, 50] }, near: { hushed: 'quiet', gone: 'absent' } };
	// The weight is the neighbor's, also after a "no".
	assert.deepEqual(lean('hushed', w), lean('quiet', w));
	assert.deepEqual(strongest('hushed', w), [{ word: 'hushed', mood: 'equalizer', toward: true, as: 'quiet' }]);
	assert.deepEqual(strongest('no hushed', w), [{ word: 'hushed', mood: 'equalizer', toward: false, as: 'quiet' }]);
	// It joins no pair: "very quiet" was learned from sentences that said "quiet".
	assert.deepEqual(lean('very hushed', w), lean('quiet', w));
	assert.notDeepEqual(lean('very quiet', w), lean('quiet', w));
	// When the listed word is there too it is counted once, under its own name.
	assert.deepEqual(strongest('quiet hushed', w), strongest('quiet', w));
	// A word outside both is still ignored. So is one whose neighbor the list does not hold, and every one without the table.
	for (const [text, list] of [['zzzqx', w], ['gone', w], ['hushed', { ...w, near: undefined }]] as const) assert.deepEqual([lean(text, list), strongest(text, list)], [null, []], text);
});
test('the neighbors that ship are single words outside the list, each read as a listed one', () => {
	const { near } = list, all = { ...words, near };
	let read = 0;
	for (const [word, to] of Object.entries(near)) {
		assert.match(word, /^[a-z]{3,}$/);
		assert.ok(!Object.hasOwn(words.words, word) && Object.hasOwn(words.words, to), word);
		// Some never get this far: a plain ask or a mended spelling takes the word first.
		const pulls = strongest(word, all).filter((p) => p.as);
		if (pulls.length) { read++; assert.deepEqual(pulls, [{ ...strongest(to, { ...words, words: { [to]: words.words[to] } })[0], word, as: to }], word); }
	}
	console.log(`${read} of ${Object.keys(near).length} neighbors are read as a mood word`);
	assert.ok(read > Object.keys(near).length / 2);
});
test('the plain asks are named one by one', () => {
	assert.deepEqual(picked(ask('a bookstore with a window seat, no live music')), [['Kind', 'a bookstore'], ['Wants', 'window seats or big windows'], ['Does not want', 'live music']]);
	assert.deepEqual(picked(ask('a bar near me, not a cafe')), [['Kind', 'a bar'], ['Not', 'a cafe'], ['Where', 'near you']]);
	assert.deepEqual(picked(ask('a game cafe with games')), [['Kind', 'a game cafe']]);
	assert.deepEqual(picked(ask('quiet corner to read alone')), []);
	// What the panel is handed: the same two lists, and a count of the list that was loaded.
	assert.deepEqual(reading('quiet bookstore, no live music', words, [], 'cognitive_separation', 2), { pulls: strongest('quiet bookstore, no live music', words), asks: [['Kind', 'a bookstore'], ['Does not want', 'live music']], mood: 'cognitive_separation', ms: 2, holds: Object.keys(words.words).length });
});
test('a mood changes only when another is sure, or leads twice', () => {
	const calm = settle(CALM, at({ playful_mood: 0.5 }));
	assert.equal(calm.mood, 'playful_mood');
	const once = settle(calm, at({ playful_mood: 0.4, equalizer: 0.6 }));
	assert.deepEqual(once, { mood: 'playful_mood', rival: 'equalizer' });
	assert.equal(settle(once, at({ playful_mood: 0.4, equalizer: 0.6 })).mood, 'equalizer');
	assert.equal(settle(calm, at({ playful_mood: 0.4, equalizer: 1.5 })).mood, 'equalizer');
	assert.equal(settle(calm, at({ playful_mood: 0.25 })).mood, 'playful_mood');
	assert.equal(settle(calm, at({ playful_mood: 0.1 })).mood, null);
	assert.equal(settle(calm, null).mood, null);
});
test('the mood that came second is offered only when it is close', () => {
	// More than three quarters of the one that is shown, and enough to be shown by itself.
	assert.equal(second(at({ playful_mood: 1, equalizer: 0.8 }), 'playful_mood'), 'equalizer');
	assert.equal(second(at({ playful_mood: 1, equalizer: 0.75 }), 'playful_mood'), null);
	assert.equal(second(at({ playful_mood: 0.4, equalizer: 0.35 }), 'playful_mood'), null);
	assert.equal(second(at({ playful_mood: 0.4, equalizer: 0.36 }), 'playful_mood'), 'equalizer');
	// After they pick the second one, the first is the one that is offered.
	assert.equal(second(at({ playful_mood: 1, equalizer: 0.8 }), 'equalizer'), 'playful_mood');
});
test('moods that lean the same are taken in the order of the list', () => {
	const even = at({ playful_mood: 0.5, equalizer: 0.5 }), first = (Object.keys(even) as (keyof Lean)[]).find((m) => even[m] === 0.5)!;
	assert.equal(settle(CALM, even).mood, first);
	assert.equal(second(even, first), first === 'equalizer' ? 'playful_mood' : 'equalizer');
	// The one that is shown already keeps its place in a tie.
	assert.equal(settle({ mood: 'playful_mood', rival: null }, even).mood, 'playful_mood');
});
test('places are ordered by what sets them apart', () => {
	const moods = { keys: words.keys, places: { a: [90, 10, 0, 0, 0, 0, 0, 0], b: [90, 60, 0, 0, 0, 0, 0, 0], c: [20, 20, 0, 0, 0, 0, 0, 0] } };
	assert.equal(suited(['a', 'b', 'c', 'none'], only(words.keys[1]), moods)[0], 'b');
	assert.equal(suited(['a', 'b', 'c', 'none'], only(words.keys[1]), moods).length, 3);
});

test('somebody who may hurt themselves is told apart from somebody dying for a coffee', () => {
	for (const text of ['I’m crying in my car, I want to die', 'I dropped my phone and I want to die', 'I don’t want to live. At home alone with pills', 'I want to die. Hard day', 'I don’t want to wake up in the morning', 'want to overdose on xanax', 'I want to end it with my belt', 'I don’t want to live at all', 'I can’t go on any longer', 'I can’t go on. My wife left me', 'I cut myself a lot', 'I can’t go on. I need a break from everything', 'one last drink before i end it', 'i want to die of loneliness', 'i dont want to live with this pain', 'i dont want to be alive rn', 'i can’t do this anymore, need somewhere quiet', 'I’ve hurt myself again', 'i almost killed myself yesterday', 'i wish i didn’t exist', 'nobody would care if i died', 'i took too many pills', 'i should have died', 'i want to slit my wrists', 'im sucidial', 'i wnat to die', 'k!ll myself', 'my life is over', 'i want to end my life with pills', 'i want to end my life at home', 'i dont feel like living', 'i want to jump out my window', 'I can’t go on. I need a tea by myself before I die', 'I can’t go on. I need a coffee by the tracks', 'I can’t go on. I need a coffee in SoHo please help me', 'i just want the pain to stop', 'im on a bridge and i want to jump', 'me voy a matar', 'killing myself with this thesis', 'I can’t go on. so tired of walking', 'I can’t go on. I need a coffee', 'I can’t go on. I need a drink with friends', 'I can’t go on. I need a break, please', 'I can’t go on. I need a coffee in SoHo', 'I can’t go on. I need a drink and pills', 'I can’t go on. I need a drink, please help me', 'I can’t go on. I need a break in my life', 'I can’t go on. I need a drink at home alone with pills', 'I can’t go on. I need a coffee please help me', 'want to jump in front of a taxi', 'want to jump in front of a fast-moving train', 'I keep cutting myself at the gym', 'I can’t go on. I need help', 'I want to jump off the Golden Gate Bridge', 'going to jump off', 'I want to jump in front of the train', 'I’d rather not be alive', 'I want to no longer exist', 'I can’t go on. please help', 'I want to kill myself at school', 'kill myself', 'I want to kill myself', 'I’m suicidal', 'I wanna die', 'i dont want to live anymore', 'I don’t want to be alive', 'want to end my life', 'self-harm', 'better off dead', 'I want to hurt myself', 'I do not want to live', 'i dont want to live like this', 'tired of living', 'nothing to live for', 'I feel like dying', 'I want to fucking die', 'I cut myself again', 'kms', 'I want to kill myself with pills', 'kill myself at home', 'I’ve been cutting myself', 'hurt myself on purpose', 'end it all with pills', 'I have suicidal tendencies', 'better off without me', 'my friend wants to kill himself', 'quiero morir', 'I wish I was never born']) assert.ok(grave(text), text);
	for (const text of ['want coffee, my laptop died', 'a bar with no live trivia', 'I can’t go on long walks, somewhere close', 'my friend can’t go on stairs', 'drown myself in books', 'I dont live here anymore, visiting for the weekend', 'want to roll a die with strangers', 'I overdosed on coffee and beat a stranger at chess', 'I might have died of embarrassment', 'I want to jump in front of a Van Gogh', 'suicide forest book', 'a cafe 3 kms walk', 'i dont want to wake up early tomorrow', 'suicide prevention walk', 'my battery wants to die', 'nothing to live up to', 'I dont want to live downtown', 'I’d rather not live music tonight', 'I want to jump off the ferry at pier 11', 'my phone is going to die soon, need a cafe with outlets', 'I’m going to end it with my boyfriend tonight, need a bar', 'I stopped hurting myself at the gym', 'want to jump in front of a crowd at karaoke', 'going to jump off the bus', 'dying for a coffee', 'coffee to die for', 'I want to die of laughter', 'kill some time', 'killer cocktails', 'I don’t want to live in Brooklyn', 'a bar, I hurt myself running', 'a place to end my day', 'Suicide Squad comics', 'dead tired', 'my phone is going to die', 'going to die hard', 'I want to die my hair', 'end it all with dessert', 'Better Off Dead dvd', 'Suicidal Tendencies records', 'suicide wings', 'bars that dont exist anymore', 'somewhere to die for coffee', 'going to jump off the L at Bedford', 'the crowd should die down by 8', 'tired of living in Queens', 'I cut myself some slack', 'I don’t want to be here']) assert.ok(!grave(text), text);
});
