<script lang="ts">
	import type { Kind } from './data.ts';
	import type { Drawing } from './ui.ts';
	import { FRAMES, TURNS } from './sprites.ts';
	/** What is waiting for you there, as a little model from scripts/sprites.ts. With `disc`, a paint, it is the small round marker for one `kind` of place. */
	let { drawing, disc, kind = 'cafe' }: { drawing?: Drawing; disc?: string; kind?: Kind } = $props();

	/** Safari puts a stretched blue sign where a picture did not come. */
	const seen = (e: Event) => { (e.currentTarget as SVGElement).style.visibility = e.type === 'error' ? 'hidden' : ''; };
	/** Moves for a few seconds when it appears, then rests until somebody points at it. A marker only moves when pointed at. */
	const moves = (tall: number, frames: number, ms: number, first: number) => (sheet: SVGImageElement) => {
		let now: Animation | undefined;
		const play = (iterations: number) => {
			if (now?.playState === 'running' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
			now = sheet.animate({ transform: ['translateY(0)', `translateY(${-tall * frames}px)`] }, { duration: ms, easing: `steps(${frames})`, iterations });
		};
		const host = sheet.closest('a, .art') ?? sheet, again = () => play(1);
		if (first) play(first);
		host.addEventListener('pointerenter', again);
		host.addEventListener('focusin', again);
		return () => { now?.cancel(); host.removeEventListener('pointerenter', again); host.removeEventListener('focusin', again); };
	};
</script>

{#if disc}
	<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill={disc} />
		<svg x="-36" y="-36" width="72" height="72"><image href="/art/mark-{kind}.png" width="72" height={72 * TURNS} preserveAspectRatio="none" onerror={seen} onload={seen} {@attach moves(72, TURNS, 1000, 0)} /></svg>
	</svg>
{:else if drawing}
	<svg viewBox="0 0 400 240" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
		<svg width="400" height="240"><image href="/art/{drawing.replaceAll(' ', '-')}.png" width="400" height={240 * FRAMES} preserveAspectRatio="none" onerror={seen} onload={seen} {@attach moves(240, FRAMES, 2400, 2)} /></svg>
	</svg>
{/if}

<style>
	svg { display: block; width: 100%; height: 100%; }
	/* The frames above and below stay out of sight. */
	svg svg { overflow: hidden; width: auto; height: auto; }
	image { image-rendering: pixelated; }
</style>
