/** Builds the little low-poly things and draws them, frame by frame, into static/art/*.png. Usage: node scripts/sprites.ts [NAME ...]
 * Every sheet is one column of frames, and its first frame is the thing at rest. No library, so the same shapes always give the same pictures. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { png as pack } from '../src/lib/server/png.ts';
import { FRAMES, MARK, MARKS, SIZE, TURNS } from '../src/lib/sprites.ts';

type V = [number, number, number];
type Tri = { p: [V, V, V]; c: string; ghost?: boolean };
type Mesh = Tri[];
const INK = '#1c1430', WHITE = '#ffffff', BLUE = '#2b45d8', ORANGE = '#ff6a45', YELLOW = '#ffcf45', GREEN = '#0f7a55', GLOW = 'glow';
const { sin, cos, PI, max, min, floor, ceil, hypot } = Math, TAU = PI * 2;

// Shapes. One unit is one unit of the 400 by 240 picture, and the ground is y = 0.
const each = (m: Mesh, f: (v: V) => V): Mesh => m.map((t) => ({ ...t, p: t.p.map(f) as Tri['p'] }));
const move = (m: Mesh, x: number, y = 0, z = 0) => each(m, (v) => [v[0] + x, v[1] + y, v[2] + z]);
const grow = (m: Mesh, s: number) => each(m, (v) => [v[0] * s, v[1] * s, v[2] * s]);
const spin = (a: number, i: number, j: number) => (m: Mesh) => each(m, (v) => { const o: V = [...v]; o[i] = v[i] * cos(a) - v[j] * sin(a); o[j] = v[i] * sin(a) + v[j] * cos(a); return o; });
const yaw = (m: Mesh, deg: number) => spin((deg * PI) / 180, 2, 0)(m), roll = (m: Mesh, deg: number) => spin((deg * PI) / 180, 0, 1)(m), pitch = (m: Mesh, deg: number) => spin((deg * PI) / 180, 1, 2)(m);
const quad = (a: V, b: V, c: V, d: V, color: string): Mesh => [{ p: [a, b, c], c: color }, { p: [a, c, d], c: color }];
/** A box with cut corners, centered on x and z and standing on y = 0. */
function box(w: number, h: number, d: number, c: string, cut = 0): Mesh {
	const out: Mesh = [], half = [w / 2, h / 2, d / 2];
	const at = (s: number[], flat: number): V => half.map((n, i) => s[i] * (i === flat ? n : n - cut)) as V;
	for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
		const [j, k] = [(i + 1) % 3, (i + 2) % 3], corner = (a: number, b: number) => { const q = [0, 0, 0]; q[i] = s; q[j] = a; q[k] = b; return at(q, i); };
		out.push(...quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), c));
		if (cut) for (const t of [-1, 1]) { const e = (u: number, flat: number) => { const q = [0, 0, 0]; q[i] = s; q[j] = t; q[k] = u; return at(q, flat); }; out.push(...quad(e(-1, i), e(1, i), e(1, j), e(-1, j), c)); }
	}
	if (cut) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push({ p: [at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2)], c });
	return move(out, 0, h / 2);
}
/** A shape turned on a wheel from [radius, height] points. Each stretch can have a color of its own. */
function turned(line: [number, number, string?][], c: string, sides = 12): Mesh {
	const out: Mesh = [], at = (r: number, y: number, i: number): V => [r * cos((i / sides) * TAU), y, r * sin((i / sides) * TAU)];
	for (let n = 1; n < line.length; n++) for (let i = 0; i < sides; i++) out.push(...quad(at(line[n - 1][0], line[n - 1][1], i), at(line[n - 1][0], line[n - 1][1], i + 1), at(line[n][0], line[n][1], i + 1), at(line[n][0], line[n][1], i), line[n][2] ?? c));
	return out;
}
/** A pipe through points. */
function pipe(points: V[], r: number, c: string, sides = 6): Mesh {
	const rings = points.map((p, n) => {
		const a = points[max(0, n - 1)], b = points[min(points.length - 1, n + 1)], d = b.map((x, i) => x - a[i]) as V, l = hypot(...d), t = d.map((x) => x / l) as V;
		const u = unit(cross(t, Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])), w = cross(t, u);
		return Array.from({ length: sides }, (_, i) => p.map((x, k) => x + r * (cos((i / sides) * TAU) * u[k] + sin((i / sides) * TAU) * w[k])) as V);
	});
	const out: Mesh = [];
	for (let n = 1; n < rings.length; n++) for (let i = 0; i < sides; i++) out.push(...quad(rings[n - 1][i], rings[n - 1][(i + 1) % sides], rings[n][(i + 1) % sides], rings[n][i], c));
	for (const ring of [rings[0], rings.at(-1)!]) for (let i = 2; i < sides; i++) out.push({ p: [ring[0], ring[i - 1], ring[i]], c });
	return out;
}
const ball = (r: number, c: string, sides = 8) => turned(Array.from({ length: 6 }, (_, i) => [r * sin((i / 5) * PI), r - r * cos((i / 5) * PI)] as [number, number]), c, sides);
function cross(a: V, b: V): V { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function unit(a: V): V { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

// Things.
const wave = (t: number, by = 0) => sin((t + by) * TAU), hop = (t: number, from: number, to: number) => (t > from && t < to ? sin(((t - from) / (to - from)) * PI) : 0);
const cup = (band = ORANGE): Mesh => [
	...turned([[0, 0], [30, 0], [44, 12], [50, 34], [52, 48, band], [54, 70, band], [55, 96], [47, 96], [46, 82], [0, 82, '#6b3a22']], WHITE),
	...pipe([[50, 78, 0], [74, 80, 0], [86, 62, 0], [80, 38, 0], [46, 26, 0]], 7.5, WHITE)
];
const steam = (t: number): Mesh => [0, 1, 2].flatMap((i) => { const at = (t + i / 3) % 1; return move(ball(13 * sin(at * PI) + 0.1, WHITE, 6).map((x) => ({ ...x, ghost: true })), 14 * wave(at, i / 3), 96 + 72 * at); });
const hot = (t: number, band?: string) => [...cup(band), ...steam(t)];
/** Facing right. */
const chair = (c: string): Mesh => [
	...[[-34, -32], [-34, 32], [36, -32], [36, 32]].flatMap(([x, z]) => pipe([[x * 1.12, 0, z * 1.1], [x, 74, z]], 5.5, INK)),
	...move(box(88, 15, 82, c, 4), 0, 72), ...[-28, 28].flatMap((z) => pipe([[-36, 80, z], [-46, 140, z]], 5.5, INK)), ...move(roll(box(15, 54, 84, c, 5), 9), -45, 112)
];
const table = (): Mesh => [...turned([[0, 0], [38, 0], [38, 8], [8, 12], [7, 98], [0, 98]], INK, 10), ...turned([[0, 98], [70, 98], [74, 104], [70, 111], [0, 111]], WHITE, 14)];
const PIPS: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/** Centered on nothing: it turns about its middle. `front` faces us. */
function die(front: 3 | 5, c = WHITE, pip = 11.5): Mesh {
	const out = move(box(100, 100, 100, c, 9), 0, -50), dot = (n: number) => PIPS[n].flatMap(([a, b]) => pitch(turned([[0, 0], [n === 1 ? pip + 2.5 : pip, 0]], INK, 8), 90).map((t) => ({ ...t, p: t.p.map((v) => [v[0] + a * 26, v[1] + b * 26, 50.6]) as Tri['p'] })));
	return [...out, ...dot(front), ...yaw(dot(1), 90), ...yaw(dot(6), -90), ...yaw(dot(4), 180), ...pitch(dot(2), -90), ...pitch(dot(front === 3 ? 5 : 3), 90)];
}
const thrown = (t: number, front: 3 | 5, s: number, deg: number, from: number, c?: string) => { const g = min(1, max(0, (t - from) / 0.55)), e = g * g * (3 - 2 * g); return move(yaw(roll(grow(die(front, c), s), -360 * e), deg), 0, 50 * s + 78 * hop(t, from, from + 0.55) + 10 * hop(t, from + 0.55, from + 0.72)); };
/** Lying flat with its back to us. */
const book = (w: number, h: number, d: number, c: string): Mesh => [...box(w, 4, d, c), ...move(box(w, 4, d, c), 0, h - 4), ...move(box(w, h, 5, c), 0, 0, d / 2 - 2), ...move(box(w - 10, h - 8, d - 10, WHITE), 0, 4), ...[-1, 1].flatMap((s) => move(box(7, h + 0.8, 5.6, c === WHITE ? INK : WHITE), s * w * 0.36, -0.4, d / 2 - 2))];
function open(t: number, c: string): Mesh {
	const out: Mesh = [], lift = (x: number) => 14 * sin(min(1, Math.abs(x) / 92) * PI * 0.8) + 4, bend = (x: number) => { const i = floor(x / 23), g = x / 23 - i; return lift(i * 23) * (1 - g) + lift((i + 1) * 23) * g; }, lines = (s: number) => [-42, -20, 2, 24].flatMap((z, n) => [[12, 23], [23, 46], [46, n === 3 ? 46 : 69], [69, n === 3 ? 69 : 80]].flatMap(([a, b]) => (a === b ? [] : quad([s * a, bend(a) + 1.5, z], [s * b, bend(b) + 1.5, z], [s * b, bend(b) + 1.5, z + 8], [s * a, bend(a) + 1.5, z + 8], '#b9add0'))));
	for (const s of [-1, 1]) {
		out.push(...move(box(98, 5, 136, c), s * 49, -5), ...lines(s));
		for (let i = 0; i < 4; i++) { const [a, b] = [i * 23, (i + 1) * 23]; out.push(...quad([s * a, lift(a), -62], [s * b, lift(b), -62], [s * b, lift(b), 62], [s * a, lift(a), 62], WHITE), ...quad([s * a, 0, 62], [s * b, 0, 62], [s * b, lift(b), 62], [s * a, lift(a), 62], '#ded4ee')); }
	}
	for (const [from, to] of [[0.12, 0.5], [0.42, 0.8]]) if (t > from && t < to) { const g = (t - from) / (to - from), a = PI * g, curl = 0.5 * sin(a); let x = 0, y = 6; for (let i = 0; i < 3; i++) { const q = a + curl * (1 - i) * (g < 0.5 ? 1 : -1), nx = x + 30 * cos(q), ny = y + 30 * sin(q); out.push(...quad([x, y, -61], [nx, ny, -61], [nx, ny, 61], [x, y, 61], '#f3edfb')); x = nx; y = ny; } }
	return move(pitch(out, 34), 0, 46);
}
const pawn = (c: string): Mesh => [...turned([[0, 0], [20, 0], [20, 7], [8, 16], [7, 34], [12, 37], [0, 38]], c, 8), ...move(ball(13, c), 0, 34)];
const cookie = (): Mesh => [...turned([[0, 0], [44, 0], [49, 7], [44, 15], [0, 17]], '#d99a55', 11), ...[[-20, -14], [14, -24], [22, 10], [-8, 20], [-30, 10], [2, -2]].flatMap(([x, z]) => move(box(12, 5, 12, '#5a2f1a'), x, 14, z))];
const pencil = (): Mesh => [...turned([[0, 0, INK], [2.4, 5, INK], [7.5, 20, '#f3d3a2'], [7.5, 104, YELLOW], [7.5, 112, '#ded4ee'], [7.5, 124, ORANGE], [0, 124, ORANGE]], YELLOW, 6)];
/** Something cold, with foam on it. */
const mug = (c = YELLOW): Mesh => [...turned([[0, 0], [40, 0], [42, 8], [42, 78], [0, 78]], c, 10), ...turned([[0, 74], [46, 74], [49, 84], [44, 96], [26, 102], [0, 104]], WHITE, 10), ...pipe([[38, 66, 0], [66, 64, 0], [70, 38, 0], [62, 18, 0], [38, 18, 0]], 7, WHITE)];
const glass = (): Mesh => [...turned([[0, 0], [28, 0], [31, 6], [35, 58, ORANGE], [38, 104, YELLOW], [40, 116], [34, 116], [33, 106], [0, 106, YELLOW]], WHITE, 12), ...pipe([[4, 80, 0], [-22, 156, 0], [-44, 164, 0]], 4.5, BLUE), ...move(roll(pitch(turned([[0, -3], [22, -3], [22, 3], [0, 3]], ORANGE, 12), 90), 0), 36, 118)];
const vase = (): Mesh => turned([[0, 0], [20, 0], [22, 6], [44, 34, ORANGE], [50, 52], [44, 70, YELLOW], [20, 92], [16, 104], [26, 114], [18, 114], [10, 104], [0, 104, INK]], BLUE, 12);
/** A picture in a frame, standing up and facing us: a sun over two hills. */
function picture(w: number, h: number, frame: string, sky: string, hill: string): Mesh {
	const x = w / 2 - 12, flat = (points: [number, number][], z: number, c: string): Mesh => points.slice(2).map((q, i) => ({ p: [points[0], points[i + 1], q].map(([a, b]) => [a, b, z]) as Tri['p'], c }));
	return [...box(w, h, 10, frame, 2), ...flat([[-x, 12], [x, 12], [x, h - 12], [-x, h - 12]], 5.6, sky), ...flat(Array.from({ length: 10 }, (_, i) => [x * 0.35 + h * 0.13 * cos((i / 10) * TAU), h * 0.66 + h * 0.13 * sin((i / 10) * TAU)]), 6.2, sky === YELLOW ? ORANGE : YELLOW),
		...flat([[-x, 12], [x * 0.5, 12], [-x * 0.3, h * 0.56], [-x, h * 0.4]], 6.4, hill), ...flat([[-x * 0.3, 12], [x, 12], [x, h * 0.42]], 6.8, hill === GREEN ? BLUE : GREEN)];
}
/** Lying flat. The two pale stripes show that it turns. */
const record = (c: string, turn: number): Mesh => yaw([...turned([[0, 0], [78, 0], [78, 5], [30, 5.4], [30, 6, c], [5, 6.2, c], [5, 6.2, WHITE], [0, 6.2, WHITE]], INK, 20), ...[0, 180].flatMap((a) => yaw(quad([0, 6, 34], [12, 6, 33], [24, 6, 70], [0, 6, 74], '#6a5a9a'), a))], turn);

/** Every drawing, at a moment between 0 and 1 of its loop. */
const SCENES: Record<string, (t: number) => Mesh> = {
	seats: (t) => move(grow(yaw([...table(), ...move(grow(hot(t, BLUE), 0.5), 0, 111), ...move(roll(chair(BLUE), 7 * hop(t, 0.1, 0.4)), -116), ...move(yaw(roll(chair(YELLOW), 7 * hop(t, 0.5, 0.8)), 180), 116)], -24 + 9 * wave(t)), 0.88), -10),
	'two seats': (t) => yaw([...move(yaw(move(chair(ORANGE), 0, 22 * hop(t, 0.05, 0.3)), 12), -74), ...move(yaw(move(chair(BLUE), 0, 22 * hop(t, 0.35, 0.6)), 168), 74)], -20 + 8 * wave(t)),
	'many seats': (t) => yaw([[YELLOW, -132, 30], [GREEN, 0, -14], [ORANGE, 132, 150]].flatMap(([c, x, turn], i) => move(yaw(chair(c as string), turn as number), x as number, 26 * hop(t, 0.08 + i * 0.18, 0.34 + i * 0.18), i === 1 ? -40 : 0)), -12 + 7 * wave(t)).map((x) => grow([x], 0.88)[0]),
	'cup and dice': (t) => [...move(yaw(grow(hot(t, BLUE), 1.05), -28 + 8 * wave(t)), 70, 0, -20), ...move(thrown(t, 5, 0.62, -28, 0.08), -76, 0, 34), ...move(thrown(t, 3, 0.48, 24, 0.25, YELLOW), -128, 0, -46)],
	board: (t) => grow(move(yaw([...box(212, 14, 212, INK, 3), ...Array.from({ length: 36 }, (_, i) => [i % 6, floor(i / 6)]).flatMap(([x, z]) => move(quad([-16, 0, -16], [16, 0, -16], [16, 0, 16], [-16, 0, 16], (x + z) % 2 ? BLUE : WHITE), x * 32 - 80, 14.6, z * 32 - 80)),
		...move(pawn(YELLOW), -48 + 32 * ease(t, 0.1, 0.3) - 32 * ease(t, 0.62, 0.82), 15 + 34 * (hop(t, 0.1, 0.3) + hop(t, 0.62, 0.82)), 48), ...move(pawn(ORANGE), 48, 15 + 34 * (hop(t, 0.36, 0.56) + hop(t, 0.8, 0.98)), -16 + 32 * ease(t, 0.36, 0.56) - 32 * ease(t, 0.8, 0.98)), ...move(pawn(YELLOW), 16, 15, -80), ...move(pawn(ORANGE), -80, 15, -48)], 32 + 7 * wave(t)), 0, 0, -36), 0.9),
	dice: (t) => [...move(thrown(t, 5, 1.12, -26, 0.06), 70), ...move(thrown(t, 3, 0.86, 28, 0.2, ORANGE), -72, 0, 30)],
	'open book': (t) => yaw(grow(open(t, GREEN), 1.25), -10 + 5 * wave(t)),
	stack: (t) => yaw([[196, 34, 132, BLUE, 4, 0], [166, 32, 116, ORANGE, -12, 34], [178, 28, 122, GREEN, 9, 66], [134, 30, 100, WHITE, -20, 94]].flatMap(([w, h, d, c, turn, y], i) => move(yaw(book(w as number, h as number, d as number, c as string), (turn as number) + 10 * hop(t, 0.1 + i * 0.12, 0.5 + i * 0.12)), 0, (y as number) + i * 11 * hop(t, 0.1, 0.62))), -22 + 7 * wave(t)),
	'book and cup': (t) => [...move(yaw(grow(open(t, BLUE), 0.98), 14), -78, 0, 10), ...move(yaw(grow(hot(t), 0.86), -30 + 8 * wave(t)), 100, 0, 0)],
	'cup and cookie': (t) => [...move(yaw(grow(hot(t, GREEN), 1.1), -30 + 8 * wave(t)), 62, 0, -10), ...move(yaw(roll(pitch(cookie(), 74), 26 * wave(t)), 18), -92 - 22 * wave(t), 48, 24)],
	'two cups': (t) => { const lean = 13 * (hop(t, 0.12, 0.42) + hop(t, 0.42, 0.62)); return [...move(roll(yaw(grow(hot(t, BLUE), 0.92), 205), -lean), -84 + lean, lean), ...move(roll(yaw(grow(hot((t + 0.5) % 1), 1.04), -25), lean), 74 - lean, lean)]; },
	'cup and notebook': (t) => [...move(yaw(book(132, 22, 172, BLUE), 62), -76, 0, 6), ...move(roll(pitch(pencil(), -18), -24), -88 + 26 * sin(t * TAU * 2), 23 + 3 * Math.abs(wave(t * 3)), 26 + 12 * wave(t)), ...move(yaw(grow(hot(t), 0.84), -28 + 8 * wave(t)), 104, 0, -10)],
	lamp: (t) => { const nod = 8 * wave(t), off = t > 0.3 && t < 0.38 || t > 0.44 && t < 0.48; const head: Mesh = [...turned([[12, 62], [22, 56], [54, 0], [48, 0], [18, 50]], ORANGE, 12), ...move(ball(20, off ? '#ded4ee' : YELLOW), 0, 0)];
		return yaw([...turned([[0, 0], [52, 0], [50, 10], [12, 20], [0, 20]], INK), ...pipe([[0, 14, 0], [26, 92, 0], [-52, 168, 0]], 6, INK), ...move(ball(11, WHITE), 26, 81), ...move(roll(move(head, 0, -44), -22 + nod), -62, 168), ...move(book(104, 20, 78, BLUE), -124, 0, 18), ...(off ? [] : move(roll(move(turned([[46, 0, GLOW], [104, -128, GLOW]], GLOW, 16), 0, -44), -22 + nod), -62, 168).map((x) => ({ ...x, ghost: true })))], -14).map((x) => each([x], (v) => [v[0] + 66, v[1], v[2]])[0]); },
	mugs: (t) => { const lean = 13 * (hop(t, 0.12, 0.42) + hop(t, 0.42, 0.62)); return [...move(roll(yaw(mug(), 205), -lean), -78 + lean, lean), ...move(roll(yaw(grow(mug(ORANGE), 1.08), -25), lean), 72 - lean, lean)]; },
	'tall drink': (t) => [...move(turned([[0, 0], [50, 0], [50, 5], [0, 5]], BLUE, 12), 34), ...move(yaw(grow(glass(), 1.12), 16 * wave(t)), 34, 5), ...move(yaw(roll(chair(YELLOW), 6 * hop(t, 0.3, 0.7)), 14), -96, 0, -16)],
	vase: (t) => [...box(112, 38, 96, WHITE, 5), ...move(roll(yaw(grow(vase(), 1.1), 360 * t), 7 * wave(t * 2)), 0, 38)],
	picture: (t) => yaw([...[-1, 1].flatMap((s) => pipe([[s * 62, 0, 12], [s * 14, 176, -8]], 5, INK)), ...pipe([[0, 0, -66], [0, 170, -10]], 5, INK), ...move(box(150, 8, 20, INK), 0, 38, 14), ...move(roll(pitch(picture(150, 112, WHITE, ORANGE, BLUE), -7), 5 * wave(t)), 0, 46, 14)], -14 + 9 * wave(t, 0.2)),
	pictures: (t) => [[104, 132, YELLOW, BLUE, GREEN, -112, 0, 22], [124, 96, WHITE, YELLOW, BLUE, 8, 26, -2], [84, 112, ORANGE, WHITE, GREEN, 120, 0, -22]].flatMap(([w, h, f, sky, hill, x, z, turn], i) => move(yaw(roll(pitch(picture(w as number, h as number, f as string, sky as string, hill as string), -8), 6 * hop(t, 0.1 + i * 0.2, 0.5 + i * 0.2)), turn as number), x as number, 20 * hop(t, 0.1 + i * 0.2, 0.5 + i * 0.2), z as number)),
	globe: (t) => yaw([...turned([[0, 0], [46, 0], [46, 10], [10, 18], [8, 34], [0, 34]], INK, 12), ...pipe(Array.from({ length: 9 }, (_, i) => { const a = -PI / 2 - 0.4 + (i / 8) * PI; return [74 * cos(a), 104 + 74 * sin(a), 0] as V; }), 5, INK),
		...move(roll(yaw(move(turned(Array.from({ length: 9 }, (_, i) => [62 * sin((i / 8) * PI) + 0.01, -62 * cos((i / 8) * PI)] as [number, number]), BLUE, 14).map((x, i) => { const ring = floor(i / 28), n = floor((i % 28) / 2); return { ...x, c: ring === 0 || ring === 7 ? WHITE : [[], [3, 4], [2, 3, 4, 9], [2, 3, 8, 9, 10], [1, 2, 3, 8, 9, 10], [0, 1, 2, 3, 9, 11], [1, 2, 8, 9, 10]][ring]?.includes(n) ? '#2fae74' : BLUE }; }), 0), 360 * t), -23), 0, 104)], -20),
	'record player': (t) => yaw([...box(210, 40, 176, BLUE, 5), ...move(turned([[0, 0], [82, 0], [82, 4], [0, 4]], WHITE, 20), -18, 40), ...move(record(YELLOW, -360 * t), -18, 44), ...move(turned([[0, 0], [13, 0], [13, 16], [0, 16]], WHITE, 8), 84, 40, -62), ...pipe([[84, 58, -62], [82, 60, 14], [34, 54, 34]], 4.5, WHITE), ...move(turned([[0, 0], [9, 0], [9, 7], [0, 7]], YELLOW, 8), 84, 40, 62)], -20 + 4 * wave(t)).map((x) => move(grow([x], 0.92), 0, 26)[0]),
	record: (t) => move(yaw([...move(pitch(grow(record(ORANGE, -360 * t), 0.98), 90), 26 + 34 * (0.5 + 0.5 * wave(t)), 80, -4), ...move(picture(160, 160, BLUE, YELLOW, GREEN), -44, 0, 4)], -14), 0),
	crate: (t) => yaw([...[-1, 1].flatMap((s) => [0, 34].flatMap((y) => move(box(196, 28, 8, '#d99a55', 2), 0, y, s * 62))), ...[-1, 1].flatMap((s) => [0, 34].flatMap((y) => move(box(8, 28, 124, '#d99a55', 2), s * 96, y))), ...move(box(188, 6, 120, INK), 0, 0),
		...[BLUE, YELLOW, ORANGE, WHITE, GREEN, YELLOW, BLUE].flatMap((c, i) => move(pitch(box(150, 118, 8, c, 1), -10 + 12 * hop(t, 0.06 + i * 0.1, 0.34 + i * 0.1)), 0, 6 + 34 * hop(t, 0.06 + i * 0.1, 0.34 + i * 0.1), -48 + i * 15))], -24)
};
/** A closed book standing on its foot, as it does on a shelf. */
const spine = (w: number, h: number, c: string): Mesh => [...box(w, h, 76, c, 2), ...move(box(w - 10, 6, 68, WHITE), 0, h - 3), ...move(box(w - 4, 10, 1, WHITE), 0, h * 0.62, 38)];
function ease(t: number, a: number, b: number) { const g = min(1, max(0, (t - a) / (b - a))); return g * g * (3 - 2 * g); }
/** The small symbols on the map and in lists, and the die that is thrown when a card is dealt. It is still by the end of its throw. */
const SYMBOLS: Record<(typeof MARKS)[number], (t: number) => Mesh> = {
	cafe: (t) => move(yaw(move(grow(cup(), 1.12), -8), -28 + 40 * wave(t)), 0, 14 * hop(t, 0, 0.4)),
	book: (t) => yaw(grow(open(t, BLUE), 0.82), -14 + 10 * wave(t)),
	// Four books on end, spines to the front, the last one leaning: narrow, of different heights, each with its white pages showing on top and a band across its spine. Three wide blocks read as shopping bags.
	library: (t) => yaw([...move(spine(30, 126, BLUE), -57), ...move(spine(24, 98, YELLOW), -28), ...move(spine(30, 114, GREEN), 1), ...move(roll(spine(26, 108, ORANGE), 15 - 15 * hop(t, 0.1, 0.9)), 44 - 5 * hop(t, 0.1, 0.9), 3)], -20 + 18 * wave(t)),
	game: (t) => move(grow(pawn(WHITE), 2.1), 0, 26 * (hop(t, 0, 0.45) + 0.5 * hop(t, 0.5, 0.85))),
	bar: (t) => move(yaw(roll(move(grow(mug(), 1.14), -10), 12 * wave(t)), -24), 0, 12 * hop(t, 0, 0.4)),
	museum: (t) => yaw([...box(150, 12, 84, WHITE), ...[-54, -18, 18, 54].flatMap((x, i) => move(turned([[0, 0], [11, 0], [11, 58 + 8 * hop(t, i * 0.12, 0.4 + i * 0.12)], [0, 58]], i % 2 ? WHITE : '#ded4ee', 8), x, 12, 22)), ...move(box(120, 58, 30, BLUE), 0, 12, -14), ...move(box(150, 12, 84, WHITE), 0, 70 + 6 * hop(t, 0.1, 0.8)),
		...move([-42, 42].flatMap((z): Mesh => [{ p: [[-78, 0, z], [78, 0, z], [0, 42, z]], c: ORANGE }]).concat(quad([-78, 0, -42], [0, 42, -42], [0, 42, 42], [-78, 0, 42], YELLOW), quad([78, 0, -42], [0, 42, -42], [0, 42, 42], [78, 0, 42], YELLOW)), 0, 82 + 6 * hop(t, 0.1, 0.8))], -20 + 14 * wave(t)),
	gallery: (t) => yaw(roll(picture(140, 118, YELLOW, WHITE, BLUE), 7 * wave(t)), -16 + 16 * wave(t, 0.25)),
	music: (t) => move(yaw(pitch(record(ORANGE, -360 * t), 70), -14), 0, 66),
	chess: (t) => yaw([...box(140, 14, 140, INK), ...Array.from({ length: 9 }, (_, i) => [i % 3, floor(i / 3)]).flatMap(([x, z]) => move(quad([-21, 0, -21], [21, 0, -21], [21, 0, 21], [-21, 0, 21], (x + z) % 2 ? GREEN : WHITE), x * 42 - 42, 14.6, z * 42 - 42)), ...move(grow(pawn(ORANGE), 1.9), 0, 15 + 24 * hop(t, 0, 0.5))], 30 + 12 * wave(t)),
	die: (t) => { const g = 1 - (1 - t) ** 2; return move(yaw(roll(pitch(die(3, WHITE, 14).map((x) => (x.c !== WHITE ? x : { ...x, c: x.p.every((v) => v[0] > 40) ? BLUE : x.p.every((v) => v[1] > 40) ? YELLOW : WHITE })), 360 * g), 360 * g), -20 * g), 0, 56); }
};

// Drawing. The light comes from the upper left, in front, and falls in steps instead of fading.
const LIGHT = unit([-0.56, 1.5, 0.66]), TILT = (27 * PI) / 180, UP: V = [0, cos(TILT), -sin(TILT)], BACK: V = [0, sin(TILT), cos(TILT)];
const rgb = (c: string): V => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as V, mix = (a: V, b: V, n: number) => a.map((x, i) => Math.round(x + (b[i] - x) * n)) as V;
const NIGHT = rgb('#4a2a8a'), SUN = rgb('#fff6cf');
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ACROSS = unit(cross(LIGHT, [0, 0, 1])), ALONG = cross(LIGHT, ACROSS);
type Shade = { a: V; e: V; f: V; box: [number, number, number, number] };
function blocked(at: V, tris: Shade[]) {
	const i = dot(at, ACROSS), j = dot(at, ALONG);
	for (const { a, e, f, box } of tris) {
		if (i < box[0] || i > box[1] || j < box[2] || j > box[3]) continue;
		const h = cross(LIGHT, f), d = dot(e, h); if (Math.abs(d) < 1e-9) continue;
		const s: V = [at[0] - a[0], at[1] - a[1], at[2] - a[2]], u = dot(s, h) / d; if (u < 0 || u > 1) continue;
		const q = cross(s, e), v = dot(LIGHT, q) / d; if (v < 0 || u + v > 1) continue;
		if (dot(f, q) / d > 1.5) return true;
	}
	return false;
}
/** One frame, as [red, green, blue, alpha] for each pixel. `scale` is pixels for each unit, and (`cx`, `cy`) is where the middle of the ground goes. */
function draw(mesh: Mesh, w: number, h: number, scale: number, cx: number, cy: number, ink = false): number[][] {
	const near = new Float64Array(w * h).fill(-1e9), glow = new Float64Array(w * h).fill(-1e9), hit: (Tri & { at: V; n: V } | null)[] = Array(w * h).fill(null);
	const solid = mesh.filter((t) => !t.ghost).map(({ p: [a, b, c] }) => { const s = [a, b, c].map((v) => dot(v, ACROSS)), r = [a, b, c].map((v) => dot(v, ALONG)); return { a, e: b.map((x, i) => x - a[i]) as V, f: c.map((x, i) => x - a[i]) as V, box: [min(...s), max(...s), min(...r), max(...r)] as Shade['box'] }; });
	for (const t of mesh) {
		const s = t.p.map((v) => [cx + v[0] * scale, cy - dot(v, UP) * scale, dot(v, BACK)]), [a, b, c] = s, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
		if (Math.abs(area) < 1e-9) continue;
		let n = unit(cross(t.p[1].map((x, i) => x - t.p[0][i]) as V, t.p[2].map((x, i) => x - t.p[0][i]) as V)); if (dot(n, BACK) < 0) n = n.map((x) => -x) as V;
		for (let y = max(0, floor(min(a[1], b[1], c[1]))); y <= min(h - 1, ceil(max(a[1], b[1], c[1]))); y++) for (let x = max(0, floor(min(a[0], b[0], c[0]))); x <= min(w - 1, ceil(max(a[0], b[0], c[0]))); x++) {
			const [px, py] = [x + 0.5, y + 0.5], u = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area, v = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
			if (u < 0 || v < 0 || u + v > 1) continue;
			const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), i = y * w + x;
			if (t.c === GLOW) glow[i] = max(glow[i], z);
			else if (z > near[i]) { near[i] = z; hit[i] = { ...t, n, at: t.p[0].map((k, j) => k + u * (t.p[1][j] - k) + v * (t.p[2][j] - k)) as V }; }
		}
	}
	const out = hit.map((o, i) => {
		let px: number[];
		if (!o) {
			// Where this pixel meets the ground: only a shadow shows there, so the paint behind comes through.
			const y = floor(i / w) + 0.5, ground: V = [((i % w) + 0.5 - cx) / scale, 0, (y - cy) / scale / sin(TILT)];
			px = !ink && blocked(ground, solid) ? [...NIGHT.map((x) => x >> 1), 92] : [0, 0, 0, 0];
			if (glow[i] > -1e9 && !px[3]) px = [255, 246, 207, 120];
		} else {
			const lit = dot(o.n, LIGHT), base = rgb(o.c), dark = lit < 0.12 || (!o.ghost && blocked(o.at.map((x, k) => x + o.n[k] * 0.4) as V, solid));
			px = [...(dark ? mix(base, NIGHT, o.c === INK ? 0.12 : 0.42) : lit < 0.36 ? mix(base, NIGHT, 0.2) : lit > 0.9 ? mix(base, SUN, o.c === INK ? 0.12 : 0.28) : base), 255];
			if (glow[i] > near[i]) px = [...mix(px.slice(0, 3) as V, SUN, 0.4), 255];
		}
		return px;
	});
	// The small symbols have a dark edge, so white ones still show on pale paint.
	return ink ? out.map((p, i) => (!p[3] && [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w].some((k) => out[k]?.[3] === 255) ? [...rgb(INK), 255] : p)) : out;
}
function png(pixels: number[][], w: number): Buffer {
	const h = pixels.length / w, colors = new Map<string, number>(), raw = Buffer.alloc((w + 1) * h);
	pixels.forEach((p, i) => { const k = p.join(); if (!colors.has(k)) colors.set(k, colors.size); raw[floor(i / w) * (w + 1) + (i % w) + 1] = colors.get(k)!; });
	if (colors.size > 256) throw new Error(`${colors.size} colors`);
	const all = [...colors.keys()].map((k) => k.split(',').map(Number));
	return pack(w, h, 3, raw, [['PLTE', Buffer.from(all.flatMap((c) => c.slice(0, 3)))], ['tRNS', Buffer.from(all.map((c) => c[3]))]]);
}

const OUT = new URL('../static/art/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const save = (name: string, pixels: number[][], w: number) => { const file = png(pixels, w); writeFileSync(new URL(`${name}.png`, OUT), file); console.log(name.padEnd(18), `${(file.length / 1024).toFixed(1)} KB`); };
const [W, H] = SIZE, some = process.argv.slice(2), wanted = (name: string) => !some.length || some.includes(name);
/** All frames of a drawing, a little smaller if it or its shadow would be cut off at an edge in any of them. */
function whole(scene: (t: number) => Mesh): number[][] {
	for (let size = 1; ; size -= 0.03) {
		const frames = Array.from({ length: FRAMES }, (_, f) => draw(scene(f / FRAMES), W, H, (W / 400) * size, W / 2, H * 0.8));
		if (!frames.some((px) => px.some((p, i) => p[3] && (i < W || i >= W * (H - 1) || i % W === 0 || i % W === W - 1)))) return frames.flat();
	}
}
for (const [name, scene] of Object.entries(SCENES)) if (wanted(name)) save(name.replaceAll(' ', '-'), whole(scene), W);
for (const kind of MARKS) if (wanted(kind)) save(`mark-${kind}`, Array.from({ length: TURNS }, (_, f) => draw(SYMBOLS[kind](kind === 'die' ? (f + 1) / TURNS : f / TURNS), MARK, MARK, MARK / 186, MARK / 2, MARK * 0.8, true)).flat(), MARK);
