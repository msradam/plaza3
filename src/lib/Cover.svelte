<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Place, Story } from './data.ts';
	import { headline, look, type Mine } from './ui.ts';
	import Art from './Art.svelte';

	/** The words sit in one row and the drawing in the next, so they cannot meet however long the words are. */
	let { place, story, back = false, children }: { place: Pick<Place, 'id' | 'kind' | 'name'>; story?: Pick<Story | Mine, 'id' | 'body' | 'quote' | 'started'>; back?: boolean; children?: Snippet } = $props();
	const { paint, drawing } = $derived(look(place.kind, story?.id ?? place.id));
	const words = $derived(story ? headline(story) : back ? 'Been here? What happened?' : place.name);
	const size = $derived(words.length <= 75 ? 'short' : words.length <= 170 ? 'medium' : 'long');
</script>

<div class="cover" style:background={paint}>
	<div class={['in', size, { back }]}>
		<!-- On its own page a story starts here, so the words are heard before the place. -->
		<p dir="auto" {...back && story ? { tabindex: -1, 'data-focus': '' } : {}}>{words}</p>
		{#if !back && story?.started}<p class="slip" dir="auto"><span class="sr">How it started: </span><span class="paper">{story.started}</span></p>{/if}
		{@render children?.()}
		<div class="art"><Art {drawing} /></div>
	</div>
</div>

<style>
	.cover { display: grid; container-type: inline-size; border-radius: var(--box); overflow: hidden; }
	.in { display: grid; grid-template-rows: auto auto minmax(180px, 1fr); gap: 14px; min-height: 440px; padding: 26px 0 0; }
	p { padding: 0 26px; max-width: 13.5em; font-weight: 750; font-size: 30px; line-height: 1.06; letter-spacing: -0.025em; overflow-wrap: anywhere; text-wrap: balance; }
	.medium p { font-size: 25px; max-width: none; }
	.long p { font-size: 20px; line-height: 1.2; letter-spacing: -0.01em; max-width: none; }
	.art { grid-row: 3; position: relative; min-height: 0; margin-bottom: 8px; }
	/* How it started, on a slip of paper left on the table. */
	.in .slip { place-self: start; margin: 0 22px; padding: 6px 0; max-width: calc(100% - 44px); font-size: 19px; font-weight: 600; line-height: 1.72; letter-spacing: -0.01em; text-wrap: balance; rotate: -1.6deg; }
	/* Each line gets a slip as long as its words. */
	.paper { padding: 6px 12px; border-radius: 3px; background: #fff; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
	.art :global(svg) { position: absolute; inset: 0; }
	.back { padding-top: 84px; }
	@container (min-width: 480px) {
		.short p { font-size: 38px; }
		.medium p { font-size: 29px; }
		.long p { font-size: 22px; }
	}
	@container (min-width: 800px) {
		.in:not(.back) { grid-template: auto 1fr / 1fr 1fr; } .in:not(.back) .art { grid-area: 1 / 2 / 3; }
		.in:not(.back).short p:not(.slip) { font-size: 54px; line-height: 1; }
	}
	@media (max-width: 599px) { .in { min-height: 350px; } .short p { font-size: 32px; } }
	@container (max-width: 239px) {
		.in { grid-template-rows: auto auto minmax(100px, 1fr); min-height: 260px; padding-top: 18px; }
		p, .short p { padding: 0 16px; font-size: 22px; }
		.medium p { font-size: 18px; }
		.long p { font-size: 16px; }
		.in .slip { margin: 0 12px; font-size: 16px; }
	}
</style>
