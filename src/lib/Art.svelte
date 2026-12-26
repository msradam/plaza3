<script lang="ts">
	import type { Drawing } from './ui.ts';
	/** What is on the table, seen from above. A `disc` is the small round marker used on the map. */
	let { drawing, disc }: { drawing?: Drawing; disc?: string } = $props();

	const DOTS: Record<3 | 5, [number, number][]> = {
		3: [[-13, -13], [0, 0], [13, 13]],
		5: [[-13, -13], [13, -13], [0, 0], [-13, 13], [13, 13]]
	};
	const DARK = Array.from({ length: 64 }, (_, i) => [i % 8, i >> 3]).filter(([x, y]) => (x + y) % 2);
	const PIECES: [number, number, string][] = [[1, 2, '#ffcf45'], [4, 3, '#1c1430'], [5, 5, '#ffcf45'], [2, 6, '#1c1430']];
</script>

{#snippet cup(x: number, y: number, r: number, drink = '#6b3a22', turn = 30)}
	<g transform="translate({x} {y}) rotate({turn}) scale({r / 100})">
		<circle r="155" fill="#fff" />
		<circle r="155" fill="none" stroke="#1c1430" stroke-opacity=".08" stroke-width="16" />
		<rect x="80" y="-20" width="62" height="40" rx="20" fill="#e6dff0" />
		<circle r="100" fill="#f3eef9" />
		<circle r="82" fill={drink} />
		<path d="M-40-35a55 55 0 0 1 60-12" stroke="#fff" stroke-opacity=".55" stroke-width="10" fill="none" stroke-linecap="round" />
	</g>
{/snippet}
{#snippet book(x: number, y: number, s: number, turn: number, color: string)}
	<g transform="translate({x} {y}) rotate({turn}) scale({s})">
		<rect x="-84" y="-62" width="168" height="124" rx="6" fill={color} />
		<path d="M-76-54H-2V54H-76zM2-54H76V54H2z" fill="#fff" />
		{#each [-34, -18, -2, 14, 30] as v (v)}<path d="M-64 {v}h50M14 {v}h{v === 30 ? 28 : 50}" stroke="#cfc7de" stroke-width="5" />{/each}
	</g>
{/snippet}
{#snippet closed(x: number, y: number, s: number, turn: number, color: string)}
	<g transform="translate({x} {y}) rotate({turn}) scale({s})">
		<rect x="-56" y="-72" width="116" height="148" rx="6" fill="#fff" />
		<rect x="-60" y="-76" width="116" height="148" rx="6" fill={color} />
		<rect x="-60" y="-76" width="14" height="148" rx="6" fill="#1c1430" fill-opacity=".18" />
		<rect x="-28" y="-48" width="62" height="34" rx="4" fill="#fff" />
	</g>
{/snippet}
{#snippet die(x: number, y: number, s: number, turn: number, n: 3 | 5)}
	<g transform="translate({x} {y}) rotate({turn}) scale({s})">
		<rect x="-26" y="-26" width="52" height="52" rx="11" fill="#fff" />
		{#each DOTS[n] as [a, b] (`${a} ${b}`)}<circle cx={a} cy={b} r="5" fill="#1c1430" />{/each}
	</g>
{/snippet}

{#if disc}
	<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill={disc} />{@render cup(0, 0, 22)}</svg>
{:else}
	<svg viewBox="0 0 400 240" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
		{#if drawing === 'cup and dice'}
			{@render cup(284, 126, 59)}{@render die(136, 164, 1.2, 18, 5)}{@render die(170, 86, 1, -14, 3)}
		{:else if drawing === 'board'}
			<g transform="translate(282 150) rotate(-14) scale(1.12)">
				<rect x="-88" y="-88" width="176" height="176" rx="8" fill="#fff" />
				{#each DARK as [x, y] (`${x} ${y}`)}<rect x={x * 20 - 80} y={y * 20 - 80} width="20" height="20" fill="#2b45d8" />{/each}
				{#each PIECES as [x, y, fill] (`${x} ${y}`)}<circle cx={x * 20 - 70} cy={y * 20 - 70} r="8.5" {fill} />{/each}
			</g>
		{:else if drawing === 'dice'}
			{@render die(290, 106, 2, -16, 5)}{@render die(152, 160, 1.5, 22, 3)}
		{:else if drawing === 'open book'}
			{@render book(256, 122, 1.35, -12, '#0f7a55')}
		{:else if drawing === 'stack'}
			{@render closed(248, 126, 1.15, 84, '#2b45d8')}{@render closed(262, 118, 1.02, 66, '#ff6a45')}{@render closed(254, 118, 0.84, 100, '#0f7a55')}
		{:else if drawing === 'book and cup'}
			{@render book(152, 124, 1.12, -10, '#2b45d8')}{@render cup(318, 134, 42)}
		{:else if drawing === 'cup and cookie'}
			{@render cup(290, 124, 58)}
			<g transform="translate(140 160)">
				<circle r="46" fill="#d99a55" /><circle r="46" fill="none" stroke="#1c1430" stroke-opacity=".12" stroke-width="5" />
				{#each [[-18, -14], [12, -22], [20, 10], [-8, 18], [-26, 10], [2, -2]] as [x, y] (`${x} ${y}`)}<circle cx={x} cy={y} r="6" fill="#5a2f1a" />{/each}
			</g>
		{:else if drawing === 'two cups'}
			{@render cup(122, 134, 50, '#c98b4e', 210)}{@render cup(298, 118, 56)}
		{:else if drawing === 'cup and notebook'}
			{@render closed(140, 126, 1.05, -16, '#2b45d8')}
			<g transform="translate(222 126) rotate(8)"><rect x="-5" y="-70" width="10" height="122" rx="3" fill="#1c1430" /><path d="M-5 52h10l-5 16z" fill="#fff" /></g>
			{@render cup(316, 128, 44, '#c98b4e')}
		{:else if drawing === 'lamp'}
			<path d="M176 96 96 226h200z" fill="#fff" fill-opacity=".45" />
			<path d="M322 222V122L226 56" fill="none" stroke="#1c1430" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />
			<circle cx="322" cy="122" r="11" fill="#fff" />
			<path d="M262 222a60 26 0 0 1 120 0z" fill="#1c1430" />
			<g transform="translate(196 66) rotate(-26)"><path d="M-26-34h52l34 62h-120z" fill="#ff6a45" /><path d="M-22 28a22 18 0 0 0 44 0z" fill="#ffcf45" /></g>
		{/if}
	</svg>
{/if}

<style>
	svg { display: block; width: 100%; height: 100%; }
</style>
