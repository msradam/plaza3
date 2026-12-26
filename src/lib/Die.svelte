<script lang="ts">
	/** The plaza³ cube. It is thrown each time it is drawn, and it always lands on three. */
	const FACES: [string, string, number[]][] = [
		['', '#fff', [0, 4, 8]], ['rotateY(180deg)', '#fff', [0, 2, 6, 8]], ['rotateY(90deg)', '#2b45d8', [4]],
		['rotateY(-90deg)', '#a9c8ff', [0, 2, 3, 5, 6, 8]], ['rotateX(90deg)', '#ded4ee', [0, 8]], ['rotateX(-90deg)', '#fff', [0, 2, 4, 6, 8]]
	];
</script>

<div class="die" aria-hidden="true">
	<div class="cube">
		{#each FACES as [turn, paint, pips] (turn)}
			<i style:background={paint} style:transform="{turn} translateZ(var(--half))">{#each pips as p (p)}<b style:grid-area="{Math.floor(p / 3) + 1} / {(p % 3) + 1}"></b>{/each}</i>
		{/each}
	</div>
</div>

<style>
	.die { --size: 46px; --half: calc(var(--size) / 2); width: var(--size); height: var(--size); margin: 6px 8px; perspective: 420px; }
	.cube { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; transform: rotateZ(-8deg) rotateX(-24deg) rotateY(-28deg); }
	i { position: absolute; inset: 0; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); place-items: center; padding: 14%; border-radius: 16%; }
	b { width: 74%; aspect-ratio: 1; border-radius: 50%; background: var(--ink); }
	@media (prefers-reduced-motion: no-preference) {
		.die { animation: thrown 640ms cubic-bezier(0.22, 0.8, 0.3, 1); }
		.cube { animation: roll 640ms cubic-bezier(0.22, 0.8, 0.3, 1); }
	}
	@keyframes thrown { from { translate: 230px -30px; } 45% { translate: 60px 26px; } 70% { translate: 14px -9px; } }
	@keyframes roll { from { transform: rotateZ(50deg) rotateX(-384deg) rotateY(-388deg); } }
</style>
