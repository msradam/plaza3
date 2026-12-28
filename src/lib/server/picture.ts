import { inflateSync } from 'node:zlib';
import type { Place } from '../data.ts';
import { SIZE as FRAME } from '../sprites.ts';
import { about, look } from '../ui.ts';
import letters from './letters.json' with { type: 'json' };
import { parts, png } from './png.ts';

/** The picture a shared link shows, drawn here from the same drawings, paints and letters as the card. */
export const WIDE = 1200, TALL = 630;
type Letter = [wide: number, left: number, top: number, w: number, h: number, at: number];
type Size = 76 | 56 | 40 | 28;
type Color = readonly [number, number, number];
const INK: Color = [28, 20, 48], WHITE: Color = [255, 255, 255];
const SIZES = letters.sizes as unknown as Record<Size, Record<string, Letter>>, shades = inflateSync(Buffer.from(letters.ink, 'base64'));
const art = import.meta.glob(['../../../static/art/*.png', '!**/mark-*.png'], { query: '?inline', import: 'default', eager: true }) as Record<string, string>;

const known = (c: string) => c in SIZES[76];
/** The words in letters we have: without a mark when that is all we lack, and without what is written in another script. */
export const written = (text: string): string => [...text.normalize('NFC').replace(/[\u2013\u2014]/g, '-')].map((c) => (known(c) ? c : [...c.normalize('NFD')].filter(known).join(''))).join('').replace(/\s+/g, ' ').trim();
const spacing = (size: Size) => (size === 28 ? 0 : -0.03 * size);
const wide = (text: string, size: Size) => [...text].reduce((sum, c) => sum + SIZES[size][c][0] + spacing(size), 0);
/** The words in as few lines as fit, and those about as long as each other. What does not fit in `most` lines is cut. */
export function lines(text: string, size: Size, room: number, most = 9): string[] {
	const fill = (room: number) => text.split(' ').reduce<string[]>((all, word) => {
		const longer = `${all.at(-1) ?? ''} ${word}`.trim();
		return all.length && wide(longer, size) <= room ? [...all.slice(0, -1), longer] : [...all, word];
	}, []);
	let best = fill(room);
	for (let less = room - 20; less > room / 3; less -= 20) { const next = fill(less); if (next.length > best.length || next.some((l) => wide(l, size) > less)) break; best = next; }
	return best.slice(0, most).map((line, i) => clip(line, size, room, i === most - 1 && best.length > most));
}
function clip(line: string, size: Size, room: number, more: boolean): string {
	if (!more && wide(line, size) <= room) return line;
	while (wide(`${line}…`, size) > room) line = line.slice(0, -1);
	return `${line.replace(/[\s,]+$/, '')}…`;
}

/** The first frame of a drawing, with its colors. */
function drawn(name: string): { rows: Buffer; colors: Buffer; clear: Buffer } {
	const file = parts(Buffer.from(art[`../../../static/art/${name.replaceAll(' ', '-')}.png`].split(',')[1], 'base64'));
	return { rows: inflateSync(file.IDAT), colors: file.PLTE, clear: file.tRNS };
}

/** `text` is what to try there. Without it the picture is about the place. `town` ends its address. */
export function picture(place: Place, town: string, text: string | null, seed: string): Buffer {
	const { paint, drawing } = look(place.kind, seed), ground: Color = [1, 3, 5].map((i) => parseInt(paint.slice(i, i + 2), 16)) as unknown as Color;
	const rows = Buffer.alloc((WIDE * 3 + 1) * TALL);
	const dot = (x: number, y: number, [r, g, b]: Color, much = 1) => {
		if (x < 0 || y < 0 || x >= WIDE || y >= TALL || !much) return;
		const at = y * (WIDE * 3 + 1) + 1 + x * 3;
		rows[at] += (r - rows[at]) * much; rows[at + 1] += (g - rows[at + 1]) * much; rows[at + 2] += (b - rows[at + 2]) * much;
	};
	const write = (words: string, size: Size, x: number, base: number) => {
		for (const c of words) {
			const [step, left, top, w, h, at] = SIZES[size][c];
			for (let i = 0; i < w * h; i++) dot(Math.round(x) + left + (i % w), base + top + Math.floor(i / w), INK, shades[at + i] / 255);
			x += step + spacing(size);
		}
		return x;
	};
	for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) dot(x, y, ground);

	const { rows: from, colors, clear } = drawn(drawing), [w, h] = FRAME, by = 4;
	for (let y = 0; y < h * by; y++) for (let x = 0; x < w * by; x++) {
		const c = from[Math.floor(y / by) * (w + 1) + 1 + Math.floor(x / by)];
		dot(WIDE - w * by - 24 + x, TALL - h * by - 12 + y, [colors[c * 3], colors[c * 3 + 1], colors[c * 3 + 2]], (clear[c] ?? 255) / 255);
	}

	write('3', 28, write('plaza', 40, 64, 92) + 2, 76);
	const name = written(place.name), kind = written(about(place)), title = written(text ?? '') || name || kind, room = WIDE - 128;
	const size: Size = lines(title, 76, room).length <= 2 ? 76 : 56;
	const drawnTitle = lines(title, size, room, 3);
	drawnTitle.forEach((line, i) => write(line, size, 64, 116 + size + Math.round(i * size * 1.02)));

	const inside = 460, where = lines(title === kind ? town : `${kind}, ${town}`, 28, inside, 2), what = title === name || !name ? [] : lines(name, 40, inside, 2);
	const pw = Math.ceil(Math.max(...what.map((l) => wide(l, 40)), ...where.map((l) => wide(l, 28)))) + 60, ph = what.length * 42 + where.length * 34 + 48, px = 64, py = TALL - 56 - ph, round = 28;
	for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
		const dx = Math.max(round - x - 0.5, x + 0.5 - (pw - round), 0), dy = Math.max(round - y - 0.5, y + 0.5 - (ph - round), 0);
		dot(px + x, py + y, WHITE, Math.min(1, Math.max(0, round + 0.5 - Math.hypot(dx, dy))));
	}
	what.forEach((line, i) => write(line, 40, px + 30, py + 58 + i * 42));
	where.forEach((line, i) => write(line, 28, px + 30, py + what.length * 42 + 50 + i * 34));
	// What the picture says goes into the file too, as text.
	return png(WIDE, TALL, 2, rows, [['iTXt', Buffer.from(`Description\0\0\0\0\0${drawnTitle.join(' ')}`)]], 6);
}
