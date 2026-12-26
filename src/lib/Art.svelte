<script lang="ts">
	import type { Kind } from './data.ts';
	import type { Drawing } from './ui.ts';
	/** What is waiting for you there. With `disc`, a paint, it is the small round marker for one `kind` of place. */
	let { drawing, disc, kind = 'cafe' }: { drawing?: Drawing; disc?: string; kind?: Kind } = $props();

	const DOTS: Record<3 | 5, [number, number][]> = {
		3: [[-13, -13], [0, 0], [13, 13]],
		5: [[-13, -13], [13, -13], [0, 0], [-13, 13], [13, 13]]
	};
	const DARK = Array.from({ length: 64 }, (_, i) => [i % 8, i >> 3]).filter(([x, y]) => (x + y) % 2);
	const PIECES: [number, number, string][] = [[1, 2, '#ffcf45'], [4, 3, '#1c1430'], [5, 5, '#ffcf45'], [2, 6, '#1c1430']];
</script>

{#snippet cup(x: number, y: number, s: number, band = '#ff6a45')}
	<g transform="translate({x} {y}) scale({s})">
		<path d="M54-84h12a27 27 0 0 1 0 54H50" fill="none" stroke="#fff" stroke-width="15" />
		<path d="M-60-106H60V-34A34 34 0 0 1 26 0H-26A34 34 0 0 1-60-34z" fill="#fff" />
		<path d="M-60-72H60v24H-60z" fill={band} />
		<path d="M-20-126c-12-14 12-22 0-38M18-126c-12-14 12-22 0-38" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" />
	</g>
{/snippet}
{#snippet chair(x: number, y: number, s: number, color: string, flip = false)}
	<g transform="translate({x} {y}) scale({flip ? -s : s} {s})">
		<path d="M-40-150-32-70-42 0M30-70 40 0M-37-30H35" fill="none" stroke="#1c1430" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
		<path d="M-42-160-37-112" stroke={color} stroke-width="26" stroke-linecap="round" />
		<rect x="-46" y="-82" width="90" height="20" rx="10" fill={color} />
	</g>
{/snippet}
{#snippet table(x: number, y: number, s: number)}
	<g transform="translate({x} {y}) scale({s})">
		<path d="M0-100V-6M-34 0H34" stroke="#1c1430" stroke-width="12" stroke-linecap="round" />
		<rect x="-76" y="-114" width="152" height="18" rx="9" fill="#fff" />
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
	<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill={disc} />
		<g fill="#fff" stroke="#1c1430" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
			{#if kind === 'cafe'}<path d="M18-8h4a9 9 0 0 1 0 18h-5" fill="none" /><path d="M-26-14H18V12A14 14 0 0 1 4 26H-12A14 14 0 0 1-26 12z" /><path d="M-11-24c-4-5 4-7 0-12M3-24c-4-5 4-7 0-12" fill="none" stroke-width="4" />
			{:else if kind === 'book'}<path d="M0-15C-9-23-22-24-33-20V18C-22 14-9 15 0 23 9 15 22 14 33 18V-20C22-24 9-23 0-15zV22" />
			{:else if kind === 'library'}<path d="M-28-20h13v43h-13zM-15-28H0V23H-15zM-15-16H0" /><path d="M3-16 14-20 27 19 16 23z" /><path d="M-34 24H34" />
			{:else}<path d="M-8-6C-8 8-13 12-18 18V26H18V18C13 12 8 8 8-6z" /><circle cy="-17" r="13" />{/if}
		</g>
	</svg>
{:else}
	<svg viewBox="0 0 400 240" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
		{#if drawing === 'seats'}
			{@render table(222, 226, 1)}{@render cup(218, 112, 0.36, '#2b45d8')}{@render chair(332, 226, 1.04, '#ffcf45', true)}{@render chair(112, 226, 1.04, '#2b45d8')}
		{:else if drawing === 'two seats'}
			{@render chair(326, 226, 1.2, '#2b45d8', true)}{@render chair(190, 226, 1.2, '#ff6a45')}
		{:else if drawing === 'many seats'}
			{@render chair(98, 226, 1, '#ffcf45')}{@render chair(214, 226, 1.12, '#0f7a55')}{@render chair(338, 226, 1, '#ff6a45', true)}
		{:else if drawing === 'cup and dice'}
			{@render cup(286, 208, 1.02, '#2b45d8')}{@render die(136, 176, 1.2, 18, 5)}{@render die(176, 104, 1, -14, 3)}
		{:else if drawing === 'board'}
			<g transform="translate(286 122) rotate(-14) scale(0.95)">
				<rect x="-88" y="-88" width="176" height="176" rx="8" fill="#fff" />
				{#each DARK as [x, y] (`${x} ${y}`)}<rect x={x * 20 - 80} y={y * 20 - 80} width="20" height="20" fill="#2b45d8" />{/each}
				{#each PIECES as [x, y, fill] (`${x} ${y}`)}<circle cx={x * 20 - 70} cy={y * 20 - 70} r="8.5" {fill} />{/each}
			</g>
		{:else if drawing === 'dice'}
			{@render die(290, 106, 2, -16, 5)}{@render die(152, 160, 1.5, 22, 3)}
		{:else if drawing === 'open book'}
			{@render book(256, 122, 1.35, -12, '#0f7a55')}
		{:else if drawing === 'stack'}
			{#each [[146, 184, 216, 42, '#2b45d8'], [170, 144, 178, 40, '#ff6a45'], [154, 110, 192, 34, '#0f7a55'], [190, 72, 140, 38, '#fff']] as [x, y, w, h, fill] (y)}
				<rect {x} {y} width={w} height={h} rx="7" fill={fill as string} /><path d="M{+x + 22} {y}v{h}M{+x + +w - 22} {y}v{h}" stroke="#1c1430" stroke-width="6" stroke-opacity={fill === '#fff' ? 1 : 0.35} />
			{/each}
		{:else if drawing === 'book and cup'}
			{@render book(152, 124, 1.12, -10, '#2b45d8')}{@render cup(318, 196, 0.72, '#ff6a45')}
		{:else if drawing === 'cup and cookie'}
			{@render cup(290, 206, 1.02, '#0f7a55')}
			<g transform="translate(140 160)">
				<circle r="46" fill="#d99a55" /><circle r="46" fill="none" stroke="#1c1430" stroke-opacity=".12" stroke-width="5" />
				{#each [[-18, -14], [12, -22], [20, 10], [-8, 18], [-26, 10], [2, -2]] as [x, y] (`${x} ${y}`)}<circle cx={x} cy={y} r="6" fill="#5a2f1a" />{/each}
			</g>
		{:else if drawing === 'two cups'}
			{@render cup(142, 210, 0.86, '#2b45d8')}{@render cup(298, 210, 1.02)}
		{:else if drawing === 'cup and notebook'}
			{@render closed(140, 126, 1.05, -16, '#2b45d8')}
			<g transform="translate(222 126) rotate(8)"><rect x="-5" y="-70" width="10" height="122" rx="3" fill="#1c1430" /><path d="M-5 52h10l-5 16z" fill="#ffcf45" /></g>
			{@render cup(322, 196, 0.74, '#ff6a45')}
		{:else if drawing === 'lamp'}
			<path d="M176 96 96 226h200z" fill="#fff" fill-opacity=".45" />
			<path d="M322 212V122L226 56" fill="none" stroke="#1c1430" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />
			<circle cx="322" cy="122" r="11" fill="#fff" />
			<path d="M262 222a60 26 0 0 1 120 0z" fill="#1c1430" />
			<g transform="translate(196 66) rotate(-26)"><path d="M-26-34h52l34 62h-120z" fill="#ff6a45" /><path d="M-22 28a22 18 0 0 0 44 0z" fill="#ffcf45" /></g>
		{/if}
	</svg>
{/if}

<style>
	svg { display: block; width: 100%; height: 100%; }
</style>
