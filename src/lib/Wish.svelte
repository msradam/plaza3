<script lang="ts">
	import { CITY, ROOT, rootOf, type City } from './city.ts';
	import { onDestroy, onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { grave } from './grave.ts';
	import { CALM, listen, loadReader, loadWords, only, settle, type Lean } from './mood.ts';
	import { MOMENTS, type Eight } from './moments.ts';
	import type { Reading } from './read.ts';
	import { within, type Area, type Place } from './data.ts';
	import { SHOW, show } from './show.ts';
	import { MOOD_LOOK } from './ui.ts';
	import Art from './Art.svelte';

	type Props = {
		text: string;
		/** This city's neighborhoods, so that their names are not read as moods. */
		areas: Area[];
		/** The mood the cover is painted for. */
		mood: Eight | null;
		/** The place whose whole name they typed, if there is one. The words may be a wish all the same: "best coffee shop" is a shop, too. */
		called?: Place;
		/** True while a place is being found. */
		busy: boolean;
		/** The last one is true when the word list did not come, so nobody could read a mood. */
		onread: (want: Lean | null, mood: Eight | null, deaf?: boolean) => void;
		/** True when they pressed the button for somewhere near them. */
		onsurprise: (close: boolean) => void;
	};
	let { text = $bindable(), areas, mood, called, busy, onread, onsurprise }: Props = $props();

	let calm = CALM;
	/** The text as it was last read, so pressing the button does not undo a mood they chose. */
	let done = '';
	let other = $state<Eight | null>(null);
	/** The words that said nothing to us, once they stopped typing. */
	let puzzled = $state('');
	/** What else we took from the words, said back, and the city they named when it is another one of ours. */
	let echo = $state.raw<{ says: string; city?: City } | null>(null);
	let wait: ReturnType<typeof setTimeout> | undefined;
	let pause: ReturnType<typeof setTimeout> | undefined;
	/** True while the words are still being read, which takes a moment on a slow connection. */
	let reading = $state(false);
	let form = $state<HTMLFormElement>(), nearby = $state<HTMLButtonElement>();
	/** The last reading, for whoever wants to see how it went. It is kept in this page and nowhere else. */
	let how = $state.raw<Reading | null>(null);
	/** When the first key was pressed, by the page's own clock, so the panel can say what the page has asked for since. */
	let since = $state(0);
	/** What shows a reading. Only somebody who types needs it. */
	let Panel = $state.raw<typeof import('./Reading.svelte').default>();
	/** The button for saying it out loud. It comes with the first use of the box, and only draws itself where the browser can hear on the device. */
	let Mic = $state.raw<typeof import('./Mic.svelte').default>();
	/** What the microphone says about itself: that it listens, or why it cannot. */
	let ear = $state('');
	/** The words that were last spoken into the box. */
	let spoke = $state('');
	const hear = () => { listen(); if (!Panel) import('./Reading.svelte').then((m) => (Panel = m.default), () => {}); if (!Mic) import('./Mic.svelte').then((m) => (Mic = m.default), () => {}); };
	/** Spoken words join the box as if they were typed, after what is there. */
	const heard = (words: string) => { text = `${text.trim()} ${words}`.trim().slice(0, 240); spoke = words; typing(); };
	const heavy = $derived(grave(text));
	const press = $derived(text.trim() ? 'Find me a place' : 'Surprise me');
	// app.html holds a press that came before this could hear it.
	onMount(() => { document.documentElement.dataset.ready = ''; const held = form?.dataset.waiting; if (held !== undefined) { delete form!.dataset.waiting; form!.requestSubmit(held ? nearby : null); } });
	onDestroy(() => { clearTimeout(pause); clearTimeout(wait); });
	/** What the box is typing by itself. It is never in the real box. */
	let shown = $state.raw<Parameters<Parameters<typeof show>[0]>[0]>(null);
	const cover = $derived(shown ? shown.mood : mood);
	onMount(() => { if (!text && !mood && !prefersReducedMotion.current) return show((now) => { shown = now; }); });
	const { paint, drawing } = $derived(cover ? MOOD_LOOK[cover] : { paint: '#ff6a45', drawing: 'seats' as const });

	/** Half a word can look like another one, so a word is read once it ends, or once they stop. */
	const typing = () => { since ||= performance.now(); clearTimeout(pause); const half = heavy || /[\p{L}\p{M}\p{N}]$/u.test(text); pause = setTimeout(() => read(half), half ? 500 : 120); };
	/** Reads what was typed, here in the page. Without the word list the button still deals a place. `stopped` means that nothing more seems to come, so the best guess wins. */
	async function read(stopped = true) {
		clearTimeout(pause);
		const asked = text;
		const [words, reader] = await Promise.all([within(8000, loadWords().catch(() => null)), within(8000, loadReader().catch(() => null))]);
		if (asked !== text) return;
		if (stopped) help();
		// Without the list, the next press tries again.
		if (words && reader) done = asked;
		const sad = grave(asked), began = performance.now(), now = sad ? null : words && reader && reader.lean(asked, words, areas), ms = performance.now() - began;
		// A cleared box is a fresh start, not a mood that lingers.
		calm = settle(asked.trim() ? calm : CALM, now);
		if (stopped) calm = settle(calm, now);
		const near = now && calm.mood ? (Object.entries(now) as [Eight, number][]).filter(([m]) => m !== calm.mood).sort((a, b) => b[1] - a[1])[0] : null;
		other = near && near[1] > 0.35 && near[1] > 0.75 * now![calm.mood!] ? near[0] : null;
		onread(calm.mood ? now : null, calm.mood, !words || !reader);
		clearTimeout(wait);
		puzzled = '';
		const asks = reader?.ask(asked, areas), city = asks && reader!.elsewhere(asked, asks, CITY.slug), no = asks ? reader!.lacks(asks) : '';
		echo = { says: city ? `This page is for ${CITY.name}.` : asks ? reader!.says(asked, asks, !!calm.mood) : '', city };
		how = words && reader && asked.trim() && !sad ? reader.reading(asked, words, areas, calm.mood, ms) : null;
		if (words && reader && asked.trim().length > 2 && !calm.mood && !no && !reader.plainly(asks!)) wait = setTimeout(() => (puzzled = asked), 700);
	}
	/** On a small or zoomed screen the number can be below the edge. */
	const help = () => heavy && form?.querySelector('.foot')?.scrollIntoView({ block: 'nearest' });
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		help();
		if (busy || reading || heavy) return;
		const close = !!nearby && e.submitter === nearby;
		reading = true;
		if (text !== done) await read();
		reading = false;
		// They may have written something else meanwhile.
		if (!heavy) onsurprise(close);
	}
	function swap(to: Eight) {
		other = calm.mood;
		calm = { mood: to, rival: null };
		if (how) how = { ...how, mood: to, chose: true };
		onread(only(to), to);
	}
</script>

<!-- Without scripts this asks the server to deal a place. The box has no name, so its words are never sent. -->
<form class={['wish', { shown, heavy }]} action={ROOT} style:background={paint} onsubmit={submit} bind:this={form}>
	<input type="hidden" name="go" value="surprise" />
	<label for="wish">What are you in the mood for?</label>
	<textarea
		id="wish" rows="2" maxlength="240" enterkeyhint="go" dir="auto" autocomplete="off" placeholder={SHOW[0][0]} aria-describedby="wish-note" bind:value={text}
		onfocus={hear}
		oninput={() => { ear = ''; typing(); }}
		onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
	></textarea>
	{#if Mic}<Mic onheard={heard} onsay={(line) => (ear = line)} />{/if}
	{#if shown}<p class="ghost" aria-hidden="true">{shown.text}</p>{/if}
	<div class="art">
		{#key drawing}<div class={{ fresh: cover }}><Art {drawing} /></div>{/key}
	</div>
	<div class="foot">
		<div class="mood">
			<p role="status" class={{ puzzled: !mood }}>{#if heavy}That sounds heavy. You can call or text 988 at any hour. It is free and private.{:else if text.trim() && mood}Sounds like <b>{MOMENTS[mood].wants}</b>{:else if mood && !text}You picked <b>{MOMENTS[mood].wants}</b>{:else if puzzled && puzzled === text && !called}We could not tell the mood, but we’ll find you somewhere.{/if}</p>
			{#if !called && text.trim() && mood && other && !heavy}<button type="button" class="link" onclick={() => swap(other!)}>or {MOMENTS[other].wants.toLowerCase()}?</button>{/if}
			<div class="echo" role="status">{#if ear && !heavy}<p class="called">{ear}</p>{:else if called && !heavy}<p class="called">Do you mean <a href="{ROOT}?place={called.id}">{called.name}</a>?</p>{:else if echo?.says && text.trim() && !heavy}<p class="called">{echo.says}{#if echo.city}{' '}<a data-sveltekit-reload href={rootOf(echo.city)}>Go to {echo.city.name}</a>{/if}</p>{/if}</div>
		</div>
		<div class="go">
			{#if heavy}
				<a class="pill" href="tel:988">Call 988</a>
				<a class="pill white" href="sms:988">Text 988</a>
			{:else}
				<button class="pill" aria-disabled={busy || reading}>{busy || reading ? 'Finding a place' : press}</button>
				<button class="pill white" data-near aria-label="{press} nearby" aria-disabled={busy || reading} bind:this={nearby}>Nearby</button>
			{/if}
		</div>
		<p id="wish-note">Your words and your location stay on this device.</p>
		{#if Panel}<Panel how={text.trim() && !heavy ? how : null} {since} heard={!!spoke && text.includes(spoke)} />{/if}
		<noscript><p class="plain">Without JavaScript we cannot read it, so any place may come up.</p></noscript>
	</div>
</form>

<style>
	.wish { display: grid; grid-template-rows: auto auto minmax(150px, 1fr) auto; min-height: 480px; padding: 24px 24px 20px; border-radius: var(--box); overflow: hidden; transition: background-color 220ms; }
	/* No bright cover and no drawing beside the number. */
	.wish.heavy { grid-template-rows: auto auto auto auto; background: var(--soft) !important; }
	.heavy .art { display: none; }
	/* It shares its place with the button for speaking, which sits at the end of the row. */
	label { grid-area: 1 / 1; font-weight: 700; }
	/* On a narrow phone the question takes a second line sooner than run under the button. */
	.wish:has(> :global(button[aria-pressed])) label { padding-right: 76px; }
	textarea, .ghost { grid-area: 2 / 1; font-size: clamp(32px, 3.3vw - 8px, 44px); font-weight: 750; line-height: 1.04; letter-spacing: -0.03em; }
	/* Over the box and as if it were not there: it takes no room and no taps. */
	.ghost { height: 0; margin-top: 20px; pointer-events: none; opacity: 0.72; }
	/* The words keep the label's left edge, and the ring has room around them. The box is as tall as what is in it. */
	textarea { width: calc(100% + 28px); margin: 10px -14px 0; padding: 10px 14px; border: 0; border-radius: 16px; background: none; resize: none; field-sizing: content; max-height: calc(4.2em + 20px); caret-color: var(--ink); }
	textarea:focus-visible { outline-offset: 0; }
	textarea::placeholder { color: var(--ink); opacity: 0.72; }
	.shown textarea::placeholder { opacity: 0; }
	.art { position: relative; min-height: 0; }
	.art > div { position: absolute; inset: 0; }
	/* The first drawing is there with the page, and only a new one fades in. */
	@media (prefers-reduced-motion: no-preference) { .fresh { animation: fresh 220ms; } }
	@keyframes fresh { from { opacity: 0; } }
	.foot { position: relative; display: grid; gap: 8px; margin-top: 12px; }
	.mood { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; min-height: 44px; }
	/* Nothing to say yet, so the drawing gets the room. */
	.mood:not(:has(button, .called)):has(p:empty) { min-height: 0; }
	/* Kept for what it may say next, without the gap beside it. */
	.mood > p:empty { margin-right: -12px; }
	.mood > p { font-weight: 600; }
	b { font-weight: 800; }
	/* A line of its own, or it runs on from the mood. */
	.echo:not(:empty) { flex-basis: 100%; }
	.called { font-weight: 600; text-wrap: pretty; overflow-wrap: anywhere; }
	.called a { display: inline-block; padding: 10px 0; }
	.go { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
	.pill { min-height: 58px; font-size: 21px; }
	/* Only the page can ask the device where it is. */
	@media (scripting: none) { .go { grid-template-columns: 1fr; } [data-near] { display: none; } }
	#wish-note, .plain { text-wrap: balance; font-size: 15px; font-weight: 550; text-align: center; }
	@media (max-width: 599px) {
		/* The drawing gives up room here, so the button is on the first screen under a phone browser's own bars. */
		.wish { grid-template-rows: auto auto minmax(100px, 1fr) auto; min-height: 322px; padding: 18px 18px 14px; }
		textarea { width: calc(100% + 20px); margin-inline: -10px; padding-inline: 10px; }
	}
	@media (max-width: 374px) { .go .pill { padding-inline: 14px; } }
	@media (prefers-reduced-motion: reduce) { .wish { transition: none; } }
</style>
