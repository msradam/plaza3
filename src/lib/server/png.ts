import { crc32, deflateSync } from 'node:zlib';

function part(name: string, data: Uint8Array): Buffer {
	const body = Buffer.concat([Buffer.from(name), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4);
	size.writeUInt32BE(data.length);
	sum.writeUInt32BE(crc32(body));
	return Buffer.concat([size, body, sum]);
}
/** A PNG file from rows that each start with a zero. `type` is 2 for red, green and blue, or 3 for a palette, whose parts go in `more`. */
export function png(w: number, h: number, type: 2 | 3, rows: Uint8Array, more: [name: string, data: Uint8Array][] = [], level = 9): Buffer {
	const head = Buffer.alloc(13);
	head.writeUInt32BE(w, 0);
	head.writeUInt32BE(h, 4);
	head.set([8, type, 0, 0, 0], 8);
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), ...more.map(([name, data]) => part(name, data)), part('IDAT', deflateSync(rows, { level })), part('IEND', Buffer.alloc(0))]);
}
/** The parts of a PNG file by name. Enough for the drawings that scripts/sprites.ts makes, which have one of each. */
export function parts(file: Buffer): Record<string, Buffer> {
	const found: Record<string, Buffer> = {};
	for (let at = 8; at < file.length; ) { const size = file.readUInt32BE(at); found[file.toString('latin1', at + 4, at + 8)] = file.subarray(at + 8, at + 8 + size); at += size + 12; }
	return found;
}
