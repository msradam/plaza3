import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('every file that the README points to is there', () => {
	const readme = readFileSync('README.md', 'utf8'), table = readme.slice(readme.indexOf('## What to look at'), readme.indexOf('## What it does'));
	assert.equal(table.split('\n').filter((l) => l.startsWith('|')).length, 2 + 7);
	const named = [...table.matchAll(/(?<![\w/(%])(?:src|tests|migrations|classifier|static|docs)\/[\w./[\]=+-]+\.\w+/g)].map((m) => m[0]), linked = [...readme.matchAll(/(?:\]\(|src=")(?!http)([^)"#]+)/g)].map((m) => decodeURIComponent(m[1]));
	assert.ok(named.length >= 9 && linked.includes('docs/amplify-skill.md'));
	for (const f of [...named, ...linked]) assert.ok(existsSync(f), f);
});

test('the evidence folder names no account, resource or address', () => {
	for (const name of readdirSync('docs/evidence')) {
		const said = readFileSync(`docs/evidence/${name}`, 'utf8');
		assert.doesNotMatch(said, /arn:|(?<!\d)\d{12}(?!\d)|[\w.+-]+@[\w-]+\.\w/, name);
	}
});

test('the README counts the loosened rules as the evidence does', () => {
	const made = /^generated\s+(\d+)/m.exec(readFileSync('docs/evidence/loosened.txt', 'utf8'))![1];
	assert.match(readFileSync('README.md', 'utf8'), new RegExp(`\\(${made} ways\\)`));
});
