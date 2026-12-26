/** What scripts/sprites.ts draws and Art.svelte shows. */
/** Pixels in one frame of a drawing, and in one side of a small symbol. They are shown larger on purpose. */
export const SIZE = [140, 84] as const, MARK = 36;
/** Frames in a drawing's loop, and in a small symbol's. */
export const FRAMES = 24, TURNS = 16;
export const MARKS = ['cafe', 'book', 'library', 'game', 'bar', 'museum', 'gallery', 'music', 'chess', 'die'] as const;
