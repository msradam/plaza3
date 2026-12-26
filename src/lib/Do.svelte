<script lang="ts">
	import { tick } from 'svelte';
	import type { Place, Story } from './data.ts';
	import { opening } from './opening.ts';
	import Art from './Art.svelte';
	import { about, directions, look, when } from './ui.ts';

	type Props = {
		place: Place;
		story: Story;
		now: Date;
		/** Whether the person already plans to go. */
		planned: boolean;
		/** False when this browser cannot remember it past this visit. */
		kept: boolean;
		onplan: (go: boolean) => void;
		onback: (e: MouseEvent) => void;
	};
	let { place, story, now, planned, kept, onplan, onback }: Props = $props();
	const { paint, drawing } = $derived(look(place.kind, story.id));
	let choice = $state<HTMLDivElement>();
	/** The button pressed goes away, so focus moves to the one that replaced it. */
	async function set(go: boolean) {
		onplan(go);
		await tick();
		choice?.querySelector('button')?.focus();
	}
	const status = $derived(opening(place.hours, now));
</script>

<div class="do" style:background={paint}>
	<div class="say">
		<a class="pill white back" href="/?story={story.id}" onclick={onback}>Back</a>
		<h1 tabindex="-1" data-focus>Do what they did</h1>
		<div class="art"><Art {drawing} /></div>
	</div>
	<div class="step">
		<h2>What they did</h2>
		<p class="big" dir="auto">{story.started || story.body}</p>
		{#if story.example}<p class="quiet">Made-up example</p>{/if}
		{#if when(story)}
			<h2>When they went</h2>
			<p class="big" dir="auto">{when(story)}</p>
		{/if}
		<h2>Where</h2>
		<p class="big" dir="auto">{place.name}</p>
		<p class="quiet">{[about(place), place.street].filter(Boolean).join(', ')}</p>
		<p class="quiet">{status ?? 'We do not know if it is open now.'}</p>
		<a class="pill" href={directions(place)} target="_blank" rel="noopener" onclick={() => onplan(true)}>Take me there</a>
		<div role="status">
			{#if planned}<p>{kept ? 'This device will remember, and ask you how it went.' : 'This browser could not remember it for later.'}</p>{/if}
		</div>
		<div bind:this={choice}>
		{#if planned}
			<button class="link" onclick={() => set(false)}>Forget it</button>
		{:else}
			<button class="pill soft" onclick={() => set(true)}>I know the way</button>
			<p class="quiet">Next time you open this site, it asks how it went. Only this device knows.</p>
		{/if}
		</div>
	</div>
</div>

<style>
	.do { display: grid; grid-template-columns: 1.1fr 1fr; gap: 24px; margin: 18px var(--edge) 48px; padding: 24px; border-radius: 34px; }
	h1 { margin: 24px 4px 0; font-size: clamp(45px, 5vw, 72px); line-height: 0.95; letter-spacing: -0.04em; }
	.say { display: grid; grid-template-rows: auto auto minmax(280px, 1fr); justify-items: start; }
	.art { position: relative; width: 100%; }
	.art :global(svg) { position: absolute; inset: 0; }
	.step { padding: 24px; border-radius: 30px; background: #fff; }
	h2 { margin-top: 20px; font-size: 17px; letter-spacing: 0; }
	h2:first-child { margin-top: 0; }
	.big { margin-top: 4px; font-size: 25px; font-weight: 750; line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
	.quiet { color: var(--quiet); }
	.pill:not(.back) { width: 100%; margin-top: 12px; }
	a.pill:not(.back) { margin-top: 22px; }
	[role='status'] p, .pill + .quiet { margin-top: 12px; }
	@media (max-width: 899px) { .do { grid-template-columns: minmax(0, 1fr); } .say { grid-template-rows: auto auto 170px; } }
	@media (max-width: 599px) { .do { min-height: 100svh; margin: 0; padding: 16px 12px 12px; border-radius: 0; align-content: space-between; } .step { padding: 22px; } }
</style>
