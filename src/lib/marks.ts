import type { Kind } from './data.ts';
import { MARK } from './sprites.ts';

/** The name of the sign a place wears on the tilted map: its kind on its paint, or the quiet one when it is closed. */
export const markOf = (kind: Kind, paint: string | null) => `mark-${kind}-${paint ?? 'shut'}`;
/** How far round a turn has come, from 0 to 1, when `t` of its time has passed. It sets off slowly and arrives slowly. */
export const swing = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;

/** Drawn at twice the size it is shown at, so the pixels of the mark are not stretched. */
const W = 56, H = 78, R = 25;
/** One kind's mark on a round sign with a foot: a cup small enough for thousands. With no paint it is the sign of a closed place. */
export function sign(sheet: CanvasImageSource, paint: string | null): ImageData {
	const c = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d')!;
	const line = paint ? '#1c1430' : '#a99fc0';
	c.fillStyle = line;
	c.fillRect(W / 2 - 2, R, 4, H - R - 5);
	c.beginPath();
	c.arc(W / 2, H - 5, 5, 0, 7);
	c.fill();
	c.beginPath();
	c.arc(W / 2, W / 2, R, 0, 7);
	c.fillStyle = paint ?? '#f0ecf6';
	c.fill();
	c.lineWidth = 4;
	c.strokeStyle = line;
	c.stroke();
	c.imageSmoothingEnabled = false;
	c.globalAlpha = paint ? 1 : 0.5;
	c.drawImage(sheet, 0, 0, MARK, MARK, (W - MARK) / 2, (W - MARK) / 2, MARK, MARK);
	return c.getImageData(0, 0, W, H);
}
