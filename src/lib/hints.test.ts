import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worrying } from './hints.ts';
import { person } from './person.ts';

test('names and close descriptions are pointed out', () => {
	for (const s of ['Then Rosa made room for me.', 'A man called Desmond taught me.', 'My friend Ana came too.', 'The one with the tattoos works at the bank.', 'A 70 year old who lives above the shop.'])
		assert.ok(person(s), s);
	for (const s of ['I came in alone. They made room and taught me the rules.', 'On Friday I went to Hex, in Brooklyn, and I’m glad.', 'We talked about Queens in the seventies until closing.'])
		assert.equal(person(s, 'Hex & Company'), null, s);
});
test('danger and self-harm are noticed, and everyday words are not', () => {
	for (const s of ['I wanted to die that week.', 'I was thinking about killing myself', 'He hits me at home', 'i dont want to live', 'My ex keeps following me', 'I was afraid to go home.', 'Self-harm had been bad'])
		assert.equal(worrying(s), true, s);
	for (const s of ['I was dying to go back.', 'He beat me at chess and we laughed.', 'I could kill for that cake.', 'The deadline was killing me.', 'Everyone was dead quiet.'])
		assert.equal(worrying(s), false, s);
});
