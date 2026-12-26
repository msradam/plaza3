<script lang="ts">
	import type { Pencil, Place, Story } from './data.ts';
	import { MOMENT_KEYS } from './moments.ts';
	import { opening } from './opening.ts';
	import { about, around, directions, look, PENCIL_SAYS, when, type Mine } from './ui.ts';
	import Ask from './Ask.svelte';
	import Cover from './Cover.svelte';
	import Feed, { type Item } from './Feed.svelte';
	import MapView from './Map.svelte';
	import Rows, { type Row } from './Rows.svelte';

	type Props = {
		place: Place;
		story?: Story | Mine;
		others: Item[];
		/** Everyone who followed this story, oldest first. */
		chain: Row[];
		/** The story this one followed. */
		before?: { href: string; says: string };
		pencil?: Pencil;
		now: Date;
		saved: boolean;
		storyHref: (item: Item) => string;
		onsave: () => void;
		/** Share the story, and resolve to true if its link was copied. */
		onshare: () => Promise<boolean>;
		onback: (e: MouseEvent) => void;
	};
	let { place, story, others, chain, before, pencil, now, saved, storyHref, onsave, onshare, onback }: Props = $props();

	let all = $state(false);
	let copied = $state('');
	const notes = $derived(
		MOMENT_KEYS.map((m) => ({ m, n: pencil?.seen[m] ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
	);
	const site = $derived(place.site && /^https?:/i.test(place.site) && URL.canParse(place.site) ? new URL(place.site) : null);
	const status = $derived(opening(place.hours, now));
	const paint = $derived(look(place.kind, story?.id ?? place.id).paint);
	const words = $derived(story ? around(story.body, story.quote) : null);
	const mine = $derived(!!story && 'waiting' in story);
</script>

{#snippet lines(some: typeof notes)}
	<ul>{#each some as { m, n } (m)}<li>{PENCIL_SAYS[m]} in {n} of {pencil?.of}</li>{/each}</ul>
{/snippet}

<article aria-labelledby="place-title">
	<div class="top">
		<a class="pill white back" href="/" onclick={onback}>Back</a>
		<div class="keep">
			{#if story && !mine}<button class="pill white" onclick={async () => { const id = story.id; if (await onshare()) copied = id; }}>{copied === story.id ? 'Link copied' : 'Share'}</button>{/if}
			<button class="pill white" onclick={onsave}>{saved ? 'Saved' : 'Save'}</button>
		</div>
		<Cover {place} {story} back />
	</div>
	<div class="about">
		<h1 id="place-title" tabindex="-1" data-focus={story ? undefined : ''}>{place.name}</h1>
		<p class="quiet">{about(place)}{place.street ? `, ${place.street}` : ''}</p>
		{#if status}<p class="quiet">{status}</p>{/if}
		{#if site}<a class="link" href={site.href} rel="external noopener nofollow">{site.hostname.replace(/^www\./, '')}</a>{/if}

		{#if words && story && words[1] && (words[0] || words[2].length > 1)}
			<p class="words" dir="auto">{words[0]}<mark style:background={paint}>{words[1]}</mark>{words[2]}</p>
		{/if}
		{#if story?.example}<p class="quiet">Made-up example</p>{/if}
		{#if mine}<p class="quiet">Yours, waiting to be read</p>{/if}

		{#if story && (story.started || when(story))}
			<section class="how">
				<h2>How it started</h2>
				{#if story.started}<p dir="auto">{story.started}</p>{/if}
				{#if when(story)}<p class="quiet">{when(story)}</p>{/if}
			</section>
		{/if}

		<div class="row">
			{#if story && !mine}
				<a class="pill" href="/?story={story.id}&do=1">Do what they did</a>
				<a class="pill soft" href="/?story={story.id}&place={place.id}&leave=same" aria-describedby="opens-form">I did it too</a>
				<a class="pill soft" href="/?story={story.id}&leave=joined" aria-describedby="opens-form">It happened to me somewhere else</a>
				<span id="opens-form" hidden>Opens a form to tell your own story, joined to this one.</span>
			{:else}
				<a class="pill" href={directions(place)} target="_blank" rel="noopener">Take me there</a>
				<a class="pill soft" href="/?place={place.id}&leave=new">{story ? 'Tell another' : 'Tell the first story'}</a>
			{/if}
		</div>
		<div class="map">
			<MapView places={new Map([[place.id, place]])} stories={story ? [story] : []} focus={[place]} />
		</div>

		{#if notes.length}
			<section class="notes">
				<h2>From reviews up to 2021</h2>
				{@render lines(notes.slice(0, 3))}
				{#if notes.length > 3}
					<details bind:open={all}>
						<summary>{all ? 'Show fewer' : 'Show all'}</summary>
						{@render lines(notes.slice(3))}
					</details>
				{/if}
				<p class="quiet">A model read these and may be wrong.</p>
			</section>
		{/if}
		<div class="rule">
			{#if story}{#key story.id}<Ask about="story" id={story.id} summary="Ask us to remove this" />{/key}{/if}
			<Ask about="place" id={place.id} summary="Not a place to stay?">
				<p>A place earns its dot when anybody can walk in, sit down and stay, without booking or belonging. We work that out from OpenStreetMap, which has mistakes, so this one may have slipped through. Tell us and we will look.</p>
			</Ask>
		</div>
	</div>

	{#if chain.length || before}
		<section class="chain">
			<h2>{chain.length ? 'What it started' : 'What came before'}</h2>
			{#if before}<p><a href={before.href}>{before.says}</a></p>{/if}
			{#if chain.length}<Rows rows={chain} />{/if}
		</section>
	{/if}
	{#if others.length}
		<section class="more"><h2>More from here</h2><Feed items={others} {now} href={storyHref} /></section>
	{/if}
</article>

<style>
	article { display: grid; grid-template: auto 1fr / 1.1fr 1fr; gap: 24px 40px; align-items: start; padding: 18px var(--edge) 48px; }
	.top { position: relative; }
	.back, .keep { position: absolute; z-index: 1; top: 16px; }
	.back { left: 16px; }
	.keep { display: flex; gap: 8px; right: 16px; }
	.about h1 { font-size: clamp(30px, 4vw, 52px); margin-bottom: 8px; }
	.quiet { color: var(--quiet); }
	.words { margin: 18px 0 6px; font-size: 21px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
	.how { margin-top: 20px; padding: 18px 20px; border-radius: 24px; background: var(--soft); }
	.how h2 { font-size: 17px; letter-spacing: 0; }
	.how p:not(.quiet) { margin: 6px 0 2px; font-size: 25px; font-weight: 750; line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
	.row :first-child:not(:nth-last-child(2)) { grid-column: 1 / -1; }
	.row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0; }
	.row .pill { padding: 12px 16px; }
	.map { height: 220px; border-radius: 24px; overflow: hidden; }
	.notes { margin-top: 28px; }
	.notes h2 { font-size: 21px; letter-spacing: -0.02em; margin-bottom: 8px; }
	.notes li { padding: 3px 0; }
	summary { display: flex; align-items: center; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	.rule { margin-top: 12px; }
	/* Beside the place on a wide screen, under the cover. After the place on a narrow one. */
	.about { grid-row: 1 / span 2; grid-column: 2; }
	.chain h2 { margin-bottom: 8px; }
	.chain p { padding: 8px 0; }
	.chain p a { display: inline-block; padding: 10px 0; }
	.more { grid-column: 1 / -1; margin-top: 24px; }
	.more h2 { margin-bottom: 18px; }
	/* A cover on its own stays the size of the others on the page. */
	@media (min-width: 900px) { .more:has(:global(li:only-child)) { max-width: calc(52.4% - 10px); } }
	@media (max-width: 899px) { article { grid-template: none / minmax(0, 1fr); } .about { grid-area: auto; } }
	@media (max-width: 599px) {
		article { padding-top: 0; }
		.top { margin: 0 calc(var(--edge) * -1); }
		.top :global(.cover) { border-radius: 0 0 34px 34px; }
		.map { height: 190px; }
		.row:has(#opens-form) { grid-template-columns: 1fr; }
	}
</style>
