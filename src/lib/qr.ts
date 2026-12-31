// A QR code for a short text such as a link, drawn here so that no other code is fetched for it. It writes bytes, with the second of the four levels of error correction (M), in sizes 1 to 10, which hold up to 213 bytes.

/** Error correction words in each block, and how many blocks, for sizes 1 to 10 at level M. From the standard's table. */
const CHECKS = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
/** The eight patterns that may be laid over the data, so that it has no large patches of one color. */
const MASKS: ((x: number, y: number) => boolean)[] = [
	(x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
	(x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];

/** Multiplies two bytes the way the error correction counts. */
function times(a: number, b: number): number {
	let z = 0;
	for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; }
	return z;
}
/** The error correction words for one block: what is left when the block is divided by a fixed polynomial with `n` roots. */
function checks(block: number[], n: number): number[] {
	const by = Array<number>(n).fill(0), left = Array<number>(n).fill(0);
	by[n - 1] = 1;
	for (let i = 0, root = 1; i < n; i++, root = times(root, 2)) for (let j = 0; j < n; j++) by[j] = times(by[j], root) ^ (by[j + 1] ?? 0);
	for (const word of block) { const f = word ^ left.shift()!; left.push(0); by.forEach((b, i) => { left[i] ^= times(b, f); }); }
	return left;
}
/** How badly a pattern reads, by the standard's four rules: long runs, blocks of one color, shapes like the corner marks, and too much of one color. */
function penalty(m: boolean[][]): number {
	const n = m.length, lines = [...m, ...m.map((_, x) => m.map((row) => row[x]))].map((line) => line.map(Number).join(''));
	let p = 0, dark = 0;
	for (const line of lines) {
		for (const run of line.match(/0{5,}|1{5,}/g) ?? []) p += run.length - 2;
		for (let i = 0; i + 11 <= n; i++) if (['10111010000', '00001011101'].includes(line.slice(i, i + 11))) p += 40;
		dark += line.split('1').length - 1;
	}
	for (let y = 1; y < n; y++) for (let x = 1; x < n; x++) if (m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3;
	// Every square was counted twice, once in its row and once in its column.
	return p + Math.floor(Math.abs(dark * 10 - n * n * 10) / (n * n)) * 10;
}

/** The squares of a QR code that reads as `text`, a row at a time, true for dark. Null when the text is too long for the largest size drawn here. */
export function qr(text: string): boolean[][] | null {
	const bytes = new TextEncoder().encode(text);
	let v = 0, total = 0, room = 0;
	do {
		if (++v > 10) return null;
		// The squares left for words once the fixed marks have theirs, by the standard's sum.
		const marks = v > 1 ? Math.floor(v / 7) + 2 : 0;
		total = ((16 * v + 128) * v + 64 - (v > 1 ? (25 * marks - 10) * marks - 55 : 0) - (v > 6 ? 36 : 0)) >> 3;
		room = total - CHECKS[v - 1] * BLOCKS[v - 1];
	} while (12 + (v > 9 ? 8 : 0) + bytes.length * 8 > room * 8);

	// "These are bytes", how many, the bytes, a stop, and filler up to the room there is.
	const bits: number[] = [], put = (value: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
	put(4, 4); put(bytes.length, v > 9 ? 16 : 8);
	for (const b of bytes) put(b, 8);
	put(0, Math.min(4, room * 8 - bits.length)); put(0, -bits.length & 7);
	for (let fill = 0xec; bits.length < room * 8; fill ^= 0xfd) put(fill, 8);
	const words = Array.from({ length: room }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b));
	// The words go into blocks, the later ones a word longer, each with its own error correction. Then they are dealt out a word from each block in turn.
	const n = BLOCKS[v - 1], extra = CHECKS[v - 1], short = Math.floor(total / n) - extra, blocks: number[][] = [];
	for (let i = 0, k = 0; i < n; i++) blocks.push(words.slice(k, (k += short + (i < n - (total % n) ? 0 : 1))));
	const ends = blocks.map((b) => checks(b, extra)), all: number[] = [];
	for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) all.push(b[i]);
	for (let i = 0; i < extra; i++) for (const e of ends) all.push(e[i]);

	const size = v * 4 + 17, m = Array.from({ length: size }, () => Array<boolean>(size).fill(false)), fixed = m.map((row) => [...row]);
	/** A square that is not data. One past the edge is nowhere. */
	const set = (x: number, y: number, dark: boolean) => { if (m[y]?.[x] !== undefined) { m[y][x] = dark; fixed[y][x] = true; } };
	const square = (x: number, y: number, r: number, dark: (far: number) => boolean) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) set(x + dx, y + dy, dark(Math.max(Math.abs(dx), Math.abs(dy)))); };
	// The dotted lines, the three corner marks with their white edge, and the small marks that keep a large code straight.
	for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
	for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, (far) => far !== 2 && far !== 4);
	const count = v > 1 ? Math.floor(v / 7) + 2 : 0, step = Math.ceil((v * 4 + 4) / (count * 2 - 2)) * 2, at = Array.from({ length: count }, (_, i) => (i ? size - 7 - (count - 1 - i) * step : 6));
	for (const x of at) for (const y of at) if (!((x === 6 && y === 6) || (x === 6 && y === size - 7) || (x === size - 7 && y === 6))) square(x, y, 2, (far) => far !== 1);
	/** Says twice which mask is on and how much error correction there is, with checks of its own. */
	const format = (mask: number) => {
		let rest = mask;
		for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
		const f = ((mask << 10) | rest) ^ 0x5412, bit = (i: number) => ((f >>> i) & 1) === 1;
		for (let i = 0; i < 6; i++) set(8, i, bit(i));
		set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
		for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
		for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
		for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
		set(8, size - 8, true);
	};
	format(0);
	// From size 7 on a code says its size twice as well.
	if (v > 6) {
		let rest = v;
		for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
		for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3), dark = ((((v << 12) | rest) >>> i) & 1) === 1; set(a, b, dark); set(b, a, dark); }
	}
	// The words snake up and down in columns two wide from the bottom right, around everything fixed.
	let i = 0;
	for (let right = size - 1; right > 0; right -= 2) {
		if (right === 6) right = 5;
		for (let go = 0; go < size; go++) for (let j = 0; j < 2; j++) {
			const x = right - j, y = (right + 1) & 2 ? go : size - 1 - go;
			if (!fixed[y][x] && i < all.length * 8) { m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
		}
	}
	// Each mask is tried, and the one that reads best stays.
	const lay = (k: number) => { m.forEach((row, y) => row.forEach((_, x) => { if (!fixed[y][x] && MASKS[k](x, y)) row[x] = !row[x]; })); format(k); };
	let best = 0, least = Infinity;
	for (let k = 0; k < 8; k++) { lay(k); const p = penalty(m); if (p < least) [least, best] = [p, k]; lay(k); }
	lay(best);
	return m;
}
