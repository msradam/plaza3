<script lang="ts">
	import { MARKS, TURNS } from './sprites.ts';
	/** The plaza³ cube. It is thrown each time it is drawn, and it always lands on three. */
	const sheet = `/art/mark-${'die' satisfies (typeof MARKS)[number]}.png`;
</script>

<div class="die" aria-hidden="true" style:--sheet="url({sheet})" style:--frames={TURNS - 1}></div>

<style>
	.die { --size: 72px; flex: none; width: var(--size); height: var(--size); margin: -8px -4px; background: var(--sheet) 0 100% / 100% auto; image-rendering: pixelated; }
	@media (prefers-reduced-motion: no-preference) {
		.die { animation: thrown 640ms cubic-bezier(0.22, 0.8, 0.3, 1), roll 640ms steps(var(--frames)); }
	}
	/* Thrown in from the left, since the words it sits beside are on its right and the heading is right under it. */
	@keyframes thrown { from { translate: -170px -26px; } 45% { translate: -46px 6px; } 70% { translate: -12px -7px; } }
	@keyframes roll { from { background-position: 0 0; } }
</style>
