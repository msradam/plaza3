import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import raw from './words.json' with { type: 'json' };
import near from './neighbors.json' with { type: 'json' };
import { CALM, settle, type Words } from './mood.ts';
import { lean } from './read.ts';
import { SHOW } from './show.ts';
import { parts, why } from './why.ts';

const words = { ...(raw as unknown as Words), near: near.near };
/** A list of two moods with round numbers, as mood.test.ts has it. The words in it say nothing about the real one. */
const toy: Words = { keys: ['equalizer', 'playful_mood'], spread: [0.1, 0.2], words: { quiet: [10, 0], room: [0, 30], 'quiet room': [6, 4], loud: [-10, 5], dull: [0, 0] }, near: { hushed: 'quiet', gone: 'absent' } };
/** The two wishes the empty box types, and wishes that mood.test.ts and tests/words.spec.ts already read. Nobody wrote one for this file. */
const WISHES = [...SHOW.map(([wish]) => wish), 'quiet corner to read alone', 'no talking, just a calm place to think', 'laugh with friends', 'board games and laughing', 'board games and laughing, cards, jokes and a loud happy crowd', 'lonely', 'quiet bookstore, no live music', 'zebra quiet corner to read alone'];
/** What the page shows once somebody stops typing in a fresh box. */
const shown = (text: string, list: Words) => { const now = lean(text, list); return settle(settle(CALM, now), now).mood; };

test('what each word adds comes to the lean the reader returns', () => {
	for (const [text, list] of [...WISHES.map((w) => [w, words] as const), ['A QUIET room', toy], ['no quiet, room', toy], ['hushed room', toy], ['no loud dull room', toy]] as const) {
		const now = lean(text, list), all = parts(text, list).parts;
		assert.ok(now && all.length, text);
		list.keys.forEach((k, i) => assert.ok(Math.abs(all.reduce((s, p) => s + p.adds[i], 0) - now[k]) < 1e-9, `${text}, ${k}`));
	}
	// By hand: three parts, so each is over the square root of three, in a spread of 0.1 and of 0.2.
	const by = Object.fromEntries(parts('A QUIET room', toy).parts.map((p) => [p.word, p.adds]));
	assert.deepEqual(Object.keys(by), ['quiet', 'quiet room', 'room']);
	assert.ok(Math.abs(by.quiet[0] - 0.1 / Math.sqrt(3) / 0.1) < 1e-12 && Math.abs(by.room[1] - 0.3 / Math.sqrt(3) / 0.2) < 1e-12 && Math.abs(by['quiet room'][1] - 0.04 / Math.sqrt(3) / 0.2) < 1e-12);
});
test('what counted toward the mood is in the order of how much, and five at most', () => {
	for (const text of WISHES) {
		const mood = shown(text, words);
		assert.ok(mood, text);
		const i = words.keys.indexOf(mood), { counted, rows } = why(text, words, [], mood), all = parts(text, words).parts;
		assert.ok(counted.length && counted.length <= 5 && rows.length === counted.length, text);
		assert.ok(counted.every((p, n) => p.adds[i] > 0 && (!n || p.adds[i] <= counted[n - 1].adds[i])), text);
		// Nothing that is left out counted for more than what is named.
		assert.ok(all.filter((p) => !counted.some((c) => c.word === p.word)).every((p) => p.adds[i] <= counted.at(-1)!.adds[i]), text);
		assert.equal(rows[0][1], 'a lot', text);
		assert.ok(rows.every(([, much]) => ['a lot', 'some', 'a little'].includes(much)), text);
	}
	// The words are thirds of the strongest one: 30, 18 and 6 in the same spread.
	const thirds: Words = { keys: ['equalizer'], spread: [0.1], words: { quiet: [30], calm: [18], still: [6], cold: [-9] } };
	assert.deepEqual(why('quiet calm still cold', thirds, [], 'equalizer').rows, [['“quiet”', 'a lot'], ['“calm”', 'some'], ['“still”', 'a little']]);
	// Two that count the same are named in the order of the alphabet.
	assert.deepEqual(why('still calm', { ...thirds, words: { calm: [7], still: [7] } }, [], 'equalizer').rows.map(([w]) => w), ['“calm”', '“still”']);
});
test('a word after a "no" is said to count the other way, and only where it counts toward the mood', () => {
	const { rows, notes } = why('no loud', toy, [], 'equalizer');
	assert.deepEqual(rows, [['no “loud”', 'a lot']]);
	assert.deepEqual(notes, ['A word after a “no” counts the other way.']);
	assert.deepEqual(why('no loud', toy, [], 'playful_mood').rows, []);
	assert.deepEqual(parts('no loud', toy).parts.map((p) => p.no), [true]);
	// What else is refused after the first counts for nothing, and still counts as a part.
	const [loud, room] = parts('no loud room', toy).parts;
	assert.deepEqual([loud.no, room.no, room.adds.map(Math.abs)], [true, false, [0, 0]]);
	assert.ok(Math.abs(loud.adds[0] - 0.1 / Math.sqrt(2) / 0.1) < 1e-12);
});
test('a word read as its neighbor is named with the word it was read as', () => {
	assert.deepEqual(why('hushed', toy, [], 'equalizer'), { ...why('quiet', toy, [], 'equalizer'), counted: [{ word: 'hushed', as: 'quiet', no: false, adds: parts('quiet', toy).parts[0].adds }], rows: [['“hushed”', 'a lot']], notes: ['The word model never learned “hushed”, so it read it as “quiet”.'] });
	// A neighbor whose own word the list does not hold is an unknown word.
	assert.deepEqual(parts('gone quiet', toy).lost, ['gone']);
	// The ones that ship: each says so wherever the reader took it as its neighbor, whatever the mood.
	let read = 0;
	for (const [word, to] of Object.entries(near.near)) {
		const [part] = parts(word, words).parts;
		if (part?.as !== to || part.slip) continue;
		read++;
		assert.deepEqual([part.word, part.adds], [word, parts(to, words).parts[0].adds], word);
		assert.deepEqual(why(word, words, [], words.keys[0]).notes, [`The word model never learned “${word}”, so it read it as “${to}”.`], word);
	}
	assert.ok(read > Object.keys(near.near).length / 2);
});
test('a slip of the keys that was put right is said, and a word in no list is named', () => {
	const slip = why('queit', toy, [], 'equalizer');
	assert.deepEqual([slip.rows, slip.notes], [[['“queit”', 'a lot']], ['“queit” was taken to mean “quiet”.']]);
	assert.deepEqual(parts('queit', toy).parts[0], { word: 'queit', as: 'quiet', slip: true, no: false, adds: parts('quiet', toy).parts[0].adds });
	assert.deepEqual(why('zxqv quiet', toy, [], 'equalizer').notes, ['The word model does not know “zxqv”, so that counted for nothing.']);
	assert.deepEqual(why('zxqv quiet wqzx qqzv vvxq kkzq', toy, [], 'equalizer').notes, ['The word model does not know “zxqv”, “wqzx”, “qqzv” or 2 more of your words, so those counted for nothing.']);
	// Nothing to read, and nothing known: no parts, so `lean` is null and the page shows no mood to ask about.
	for (const [text, lost] of [['', []], ['zxqv', ['zxqv']]] as const) assert.deepEqual([lean(text, words), parts(text, words)], [null, { parts: [], lost }], text);
	// A word from the list is never unknown, and neither is a filler word or a word that is half of a known pair.
	const listed = Object.keys(words.words).find((w) => !w.includes(' '))!;
	assert.deepEqual(parts(`the ${listed}`, words).lost, []);
	assert.deepEqual(parts('quiet room', { ...toy, words: { 'quiet room': [6, 4] } }), { parts: [{ word: 'quiet room', no: false, adds: [0.06 / 0.1, 0.04 / 0.2] }], lost: [] });
	for (const text of WISHES) for (const w of parts(text, words).lost) assert.ok(!Object.hasOwn(words.words, w) && !Object.hasOwn(words.words, near.near[w as keyof typeof near.near] ?? ''), `${text}: ${w}`);
});
test('a mood they picked themselves says so', () => {
	assert.match(why(SHOW[0][0], words, [], SHOW[1][1], true).lead, /^You picked this one yourself\. /);
	assert.equal(why('quiet', toy, [], 'playful_mood', true).lead, 'You picked this one yourself. None of your words lean that way.');
	assert.equal(why('quiet', toy, [], 'equalizer', true).lead, 'You picked this one yourself. These words of yours lean that way too.');
	assert.equal(why('quiet', toy, [], 'equalizer').lead, 'One thing you wrote counted toward it.');
	assert.equal(why('quiet room', toy, [], 'equalizer').lead, 'These words of yours counted toward it, strongest first.');
});
test('the first page does not carry the explanation', () => {
	const eager = /import\s+(?!type\b)[^;]*?from\s+['"][^'"]*\/why\.ts['"]/;
	for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.(?:ts|svelte)$/.test(f))) assert.doesNotMatch(readFileSync(`src/${f}`, 'utf8'), eager, f);
	assert.match(readFileSync('src/lib/Wish.svelte', 'utf8'), /import\('\.\/why\.ts'\)/);
});
