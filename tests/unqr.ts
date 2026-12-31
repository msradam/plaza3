// Reads a QR code back from its squares, for tests. It shares nothing with src/lib/qr.ts, which draws them: it finds the mask in the code itself, lifts it, collects the words in the order the standard lays them, and takes the bytes out. It trusts that no square is damaged, so it reads no error correction.

/** How many blocks the words are in, for sizes 1 to 10 at level M, and how many of the words in each are error correction. */
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], CHECKS = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const MASKS: ((x: number, y: number) => number)[] = [(x, y) => (x + y) % 2, (_, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

export function unqr(m: boolean[][]): string {
	const size = m.length, v = (size - 17) / 4, last = size - 7;
	if (!Number.isInteger(v) || v < 1 || v > 10 || m.some((row) => row.length !== size)) throw new Error(`not a code of size 1 to 10: ${size} squares wide`);
	// The fifteen squares beside the top left corner say the level and the mask, under a fixed pattern of their own.
	const spots = [...Array.from({ length: 6 }, (_, i) => [8, i]), [8, 7], [8, 8], [7, 8], ...Array.from({ length: 6 }, (_, i) => [5 - i, 8])];
	const format = spots.reduce((f, [x, y], i) => f | (Number(m[y][x]) << i), 0) ^ 0x5412, mask = MASKS[(format >> 10) & 7];
	if (format >> 13 !== 0) throw new Error('not level M');
	// Small marks stand where two of these cross, apart from the three corners.
	const marks = v === 1 ? [] : v < 7 ? [6, last] : [6, (6 + last) / 2, last];
	const fixed = (x: number, y: number) => x === 6 || y === 6 || (x < 9 && y < 9) || (x < 9 && y > size - 9) || (x > size - 9 && y < 9) || (v > 6 && ((x < 6 && y > size - 12) || (x > size - 12 && y < 6)))
		|| marks.some((a) => marks.some((b) => Math.abs(x - a) < 3 && Math.abs(y - b) < 3 && !(a === 6 && b === 6) && !(a === 6 && b === last) && !(a === last && b === 6)));
	const bits: number[] = [];
	for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
		if (right === 6) right--;
		for (let i = 0; i < size; i++) for (const x of [right, right - 1]) { const y = up ? size - 1 - i : i; if (!fixed(x, y)) bits.push(Number(m[y][x]) ^ Number(mask(x, y) === 0)); }
	}
	const words = Array.from({ length: bits.length >> 3 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
	// A word from each block in turn. The last blocks are a word longer, and that word comes after all the others.
	const n = BLOCKS[v - 1], room = words.length - n * CHECKS[v - 1], short = Math.floor(room / n), long = room % n;
	const blocks = Array.from({ length: n }, (_, b) => [...Array.from({ length: short }, (_, i) => words[i * n + b]), ...(b < n - long ? [] : [words[short * n + b - (n - long)]])]);
	const data = blocks.flat().map((w) => w.toString(2).padStart(8, '0')).join(''), wide = v > 9 ? 16 : 8;
	if (data.slice(0, 4) !== '0100') throw new Error('not bytes');
	const count = parseInt(data.slice(4, 4 + wide), 2);
	return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from({ length: count }, (_, i) => parseInt(data.slice(4 + wide + i * 8, 12 + wide + i * 8), 2)));
}
