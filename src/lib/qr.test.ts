import assert from 'node:assert/strict';
import test from 'node:test';
import { unqr } from '../../tests/unqr.ts';
import { qr } from './qr.ts';

/** Codes as the package uqr 0.1.3 draws them at level M, with the mask named here: the text, the size, the mask, and each row of squares as one number in base 36. They were made once, outside this repository, and uqr is not needed to run this. */
const KNOWN: [text: string, size: number, mask: number, rows: string][] = [
	['plaza3', 1, 2, '18n0f mts1 wsil wtp9 wt3x mxxd 18prz 64g xfng 7uax mzrq pgl8 tz0w 3xj 18lta n00t wrvu wsnk wrds mw3w 18qsi'],
	['https://plaza3.example.org/?go=n3785231766&try=book-3', 4, 2, '3x72hdr 20bgg1t 2vnlzdp 2vr9465 2vkw4f1 20ow3ep 3xbl6yn ft1j4 2xl1z7g rb6nan 2r02yvo 1ly5hun 1w7jq54 23xl7n3 2dxznbu kv9zhg nuv1rt 3vz660f 2n4jnas 2b1629p ehav4r 2x7wee9 2doz7li 2sr7axy 2r4ypkq dg8ph 3x59z6e 20gucke 2vk3gfv 2vly2e7 2vlj6uk 20dwk2c 3xbhf1m'],
	['https://plaza3.example.org/la?story=00000000-0000-4000-8000-000000000001&do=1#plan=htg4s-abcdefghijklmnopqrstuvwxyz0123456789-abcdefghijklmnopqrstuvwxyz0123456789-abcdefghijklmnopqrstuvwxyz0123456789-', 10, 3, '137kwvapedtr k4sqltaynnl soz3gbcqusd srtdisz5vml so9f8x8dopp k0qc6x8rx35 137mi6kld9bz 2sqmb6w7wg s7ff9zwez4b 71xi51fw80v big54p1zk11 dovxtvsz6te 108baax12h6w l21if5fffu0 91ibgadeva4 p9f7twjq2os ktjm3f65gng xjk4h3es0pj culk0i897fy etk9yhuzvjl zfl86mdbyd3 rduwvoggp41 v78zbflpb4b b7yjthhhu2z 92oj6xjo094 exl5tieqfuw 4w4w5e88kj4 12ac5hchqcyc 12m969mkjyvz sf5rb4mt3ix vz4kx9b8c1g g8sdezhaqep 11b264jz2xfy ci9impp4qa4 bdpgvkm3tm l67mmr78oai bhwjxlfijg0 f1qky93vjfw jmk8lt0wdo4 4m6wqvkzom7 13g5g2txhdr g3rb5hti2fv wyoga1qlycm piyx9s15fr7 f3oz4ufnpv2 phcv3kxd34b pu5i1u3e8g3 12fcptalpvci gglrq7vsop 49xvlsuot6 138v8ller04e k48gtrgw7pw so7d99i4mpp srtwj1cvde2 sqo8t44upcc k1w55gs4p9t 1383dg08ca10']
];
const rows = (m: boolean[][]) => m.map((row) => BigInt(`0b${row.map(Number).join('')}`).toString(36)).join(' ');

test('a code has the same squares as another encoder draws, in a small, a middling and the largest size', () => {
	for (const [text, size, , known] of KNOWN) {
		const m = qr(text)!;
		assert.equal(m.length, size * 4 + 17);
		assert.equal(rows(m), known, text);
	}
});
test('every length up to the longest reads back as it was written, and a longer one draws nothing', () => {
	const sizes = new Set<number>();
	for (let n = 1; n <= 213; n++) {
		const text = 'https://plaza3.example.org/?go=n1&try=cafe-3#roll=1x9k2f3.htg4s.0.Hell\'s%20Kitchen'.repeat(3).slice(0, n), m = qr(text)!;
		assert.ok(m.every((row) => row.length === m.length));
		assert.equal(unqr(m), text);
		sizes.add(m.length);
	}
	// Sizes 1 to 10, each four squares wider than the last.
	assert.deepEqual([...sizes], Array.from({ length: 10 }, (_, i) => 21 + i * 4));
	assert.equal(qr('x'.repeat(214)), null);
	// Letters that take more than one byte are counted in bytes.
	assert.equal(unqr(qr('plaza³ é 你好')!), 'plaza³ é 你好');
	assert.equal(qr('³'.repeat(107)), null);
});
test('the reader is not fooled: one square changed in the words changes what is read, or stops it', () => {
	const text = 'https://plaza3.example.org/?go=n3785231766&try=book-3', m = qr(text)!;
	m[m.length - 1][m.length - 9] = !m[m.length - 1][m.length - 9];
	assert.notEqual((() => { try { return unqr(m); } catch { return ''; } })(), text);
});
