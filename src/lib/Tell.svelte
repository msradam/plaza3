<script lang="ts">
	import { CITY, ROOT } from './city.ts';
	import { tick, untrack } from 'svelte';
	import { leaveNote, line, type Step } from './checked.ts';
	import { Held, within, type Area, type Part, type Place, type Story } from './data.ts';
	import { worrying } from './hints.ts';
	import { CALM, listen, loadReader, loadWords, settle } from './mood.ts';
	import type { Moment } from './moments.ts';
	import { follows, hasContact, headline, PARTS, sentences, WEEK, type Draft, type Mine } from './ui.ts';
	import Art from './Art.svelte';
	import Cover from './Cover.svelte';
	import Feed, { type Item } from './Feed.svelte';
	import MapView from './MapView.svelte';
	import PlaceSearch from './PlaceSearch.svelte';

	type Props = {
		/** The note this one follows. */
		first: Story | null;
		areas: Area[];
		places: Map<string, Place>;
		draft: Draft;
		/** What these unfinished words were about, when the place has just changed. */
		was?: string;
		/** True when nobody has left a note in this city yet. */
		none: boolean;
		left: Mine | null;
		kept: boolean;
		now: Date;
		storyHref: (item: Item) => string;
		onback: (e: MouseEvent) => void;
		onleft: (story: Mine, open: boolean) => void;
		/** A note that was not put up, and why, in words for its writer. */
		onheld: (body: string, why: string) => void;
		/** Whether that note is public already. */
		out: boolean;
	};
	let { first, areas, places, was, draft = $bindable(), none, left, kept, now, storyHref, onback, onleft, onheld, out }: Props = $props();

	const MIN = 15, MAX = 400, MAX_START = 140;
	let tried = $state(false);
	let saving = $state(false);
	let failed = $state('');
	/** What the server did with the note that was just sent, as it says so. Shown open while it happens. */
	let steps = $state<Step[]>([]);
	let shown = $state(true);
	let form = $state<HTMLFormElement>();
	let more = $state(untrack(() => !!draft.started || draft.day !== null || draft.part !== null));
	// The id is made early, so the cover being written is the cover that gets left.
	untrack(() => { draft.sent ??= { id: crypto.randomUUID(), of: null }; });

	const body = $derived(draft.body.trim());
	const count = $derived([...body].length);
	const place = $derived(draft.placeId ? places.get(draft.placeId) : undefined);
	const lines = $derived(sentences(body));
	/** The sentence on the cover: the first, until they choose another. */
	const quote = $derived(lines[draft.line] ?? lines[0] ?? body);

	const whereWrong = $derived(tried && !place ? 'Choose the place you went to.' : '');
	const started = $derived(draft.started.trim());
	const bodyWrong = $derived(
		count > MAX ? `That is ${count} characters. There is room for ${MAX}.`
			: tried && count < MIN ? `Write a little more, at least ${MIN} characters.`
			: hasContact(body) ? 'Please leave out emails, phone numbers, web addresses and @names.' : ''
	);
	const startWrong = $derived(
		[...started].length > MAX_START ? `That is ${[...started].length} characters. There is room for ${MAX_START}.`
			: tried && started && started.length < 5 ? 'Write a little more, or leave this empty.'
			: hasContact(started) ? 'Please leave out emails, phone numbers, web addresses and @names.' : ''
	);
	/** Never a reason to stop somebody telling it. */
	const heavy = $derived(worrying(`${draft.body}\n${draft.started}`));
	const covers = $derived.by<Item[]>(() => {
		const told: (Story | Mine)[] = left ? (left.joins && first ? [first, left] : [left]) : [];
		return told.flatMap((story) => { const at = places.get(story.place_id); return at ? [{ place: at, story }] : []; });
	});

	/** Whether the map will ever draw it, by the same rule that draws it. */
	const joined = $derived(!!left && !!first && follows(first, left));

	/** Files the note under a mood without asking. Following another note means the same kind of thing happened. The guess is made here, in the page. */
	async function mood(): Promise<Moment> {
		if (first) return first.moment;
		const got = await within(8000, Promise.all([loadWords(), loadReader()]).catch(() => null));
		return (got && settle(CALM, got[1].lean(body, got[0])).mood) ?? 'other';
	}
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (saving) return;
		tried = true;
		failed = '';
		steps = [];
		if (startWrong) more = true;
		await tick();
		if (whereWrong || bodyWrong || startWrong) {
			const wrong = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
			wrong?.focus();
			// Safari does not bring it into view by itself on a very small screen.
			wrong?.scrollIntoView({ block: 'center' });
			return;
		}
		saving = true;
		try {
			const story = { place_id: draft.placeId!, moment: await mood(), body, quote, joins: first?.id ?? null, started: started || null, day: draft.day, part: draft.part };
			// Trying the same words again is a retry. Changed words are another note. The mood is our guess, so it does not count.
			const { moment: _, ...said } = story, of = JSON.stringify(said);
			draft.sent = { id: draft.sent && (draft.sent.of ?? of) === of ? draft.sent.id : crypto.randomUUID(), of };
			const id = draft.sent.id;
			const open = await leaveNote({ ...story, id }, (step) => steps.push(step)).catch((err) => {
				if (err instanceof Held) {
					// Nobody looked at that one, so the same words go again as a new note. A note that was refused keeps its id, and its answer.
					if (err.why === 'unchecked' && draft.sent?.id === id) draft.sent = { id: crypto.randomUUID(), of: null };
					onheld(story.body, err.message);
				}
				throw err;
			});
			onleft({ ...story, id, example: false, waiting: true, created_at: new Date().toISOString() }, open);
		} catch (err) {
			failed = err instanceof Error ? err.message : 'Your note was not saved. Please try again.';
		} finally {
			saving = false;
		}
	}
</script>

{#snippet receipt()}
	{#if steps.length}
		<details class="checked" bind:open={shown}>
			<summary>How this was checked</summary>
			<ol aria-live="polite">{#each steps as step, i (i)}<li>{line(step)}{#if step.did === 'rules'}<a href="/about#rules">Read the rules</a>{/if}</li>{/each}</ol>
		</details>
	{/if}
{/snippet}

{#if left}
	<div class="done">
		<a class="pill white back" href={ROOT} onclick={onback}>Back</a>
		<h1 id="tell-title" tabindex="-1" data-focus>Thank you</h1>
		<p>{#if out}Your note is public now.{joined ? ' A string joins the two on the map.' : ''}{:else}Your note appears after a quick check. {kept ? 'Until then, only this browser shows it.' : 'This browser could not keep a copy for you.'}{joined ? ' Then a string joins the two on the map.' : ''}{/if}</p>
		{@render receipt()}
		<Feed items={covers} {now} href={storyHref} />
		<div class="map"><MapView {places} {areas} stories={covers.map((c) => c.story!)} focus={covers.map((c) => c.place)} /></div>
	</div>
{:else}
	<div class="tell">
		<div class="say">
			<a class="pill white back" href={ROOT} onclick={onback}>Back</a>
			<h1 id="tell-title" tabindex="-1" data-focus>Leave a note for the next person.</h1>
			{#if first}<p class="theirs">After “{headline(first)}” <span>{places.get(first.place_id)?.name}</span></p>{:else if none}<p class="theirs">Nobody has left one around {CITY.name} yet. Yours would be the first.</p>{/if}
			{#if place && body}
				<!-- The same words are in the box, so this picture of them is not read out twice. -->
				<div class="preview" aria-hidden="true"><Cover {place} story={{ id: draft.sent?.id ?? '', body, quote, started: started || null }} /></div>
			{:else}
				<div class="art"><Art drawing={first ? 'two cups' : 'cup and notebook'} /></div>
			{/if}
		</div>
		<form aria-labelledby="tell-title" bind:this={form} onsubmit={submit} oninput={() => { failed = ''; steps = []; }} novalidate>
			<div>
				<PlaceSearch {places} label="Where around {CITY.name} did you go?" value={place ? draft.placeId : null} invalid={!!whereWrong} describedby="where-wrong" onpick={(id) => { draft.placeId = id; failed = ''; }} />
				{#if was && place}<p>You started this one about {was}. It is for {place.name} now.</p>{/if}
				<p id="where-wrong" class={{ wrong: whereWrong }} aria-live="polite">{whereWrong}</p>
			</div>
			<div>
				<label class="label" for="what">What happened? One or two sentences is plenty.</label>
				<textarea id="what" class="field" rows="4" dir="auto" bind:value={draft.body} readonly={saving} onfocus={listen} placeholder="I tried it, and..." aria-invalid={!!bodyWrong} aria-describedby="what-help"></textarea>
				<p id="what-help" class={{ wrong: bodyWrong }} aria-live="polite">
					{#key bodyWrong}<span>{bodyWrong || (count >= MAX - 60 ? `${MAX - count} character${MAX - count === 1 ? '' : 's'} left` : '')}</span>{/key}
				</p>
			</div>
			{#if lines.length > 1 && count <= MAX}
				<fieldset class="lines">
					<legend class="label">Which line goes on the cover?</legend>
					{#each lines as line, i (i)}
						<label><input type="radio" name="line" checked={line === quote && (lines[draft.line] ? i === draft.line : i === 0)} onchange={() => (draft.line = i)} /><span dir="auto">{line}</span></label>
					{/each}
				</fieldset>
			{/if}
			<details bind:open={more}>
				<summary>Add how it started, or when</summary>
				<label class="label" for="how">How did it start?</label>
				<textarea id="how" dir="auto" class="field" rows="2" bind:value={draft.started} readonly={saving} placeholder="I asked what everyone was playing." aria-invalid={!!startWrong} aria-describedby="how-wrong"></textarea>
				<p id="how-wrong" class={{ wrong: startWrong }} aria-live="polite">{startWrong}</p>
				<fieldset class="when">
					<legend class="label">When was it?</legend>
					<select class="field" aria-label="Day" bind:value={draft.day}>
						<option value={null}>Any day</option>
						{#each WEEK as d, i (d)}<option value={i}>{d}</option>{/each}
					</select>
					<select class="field" aria-label="Part of the day" bind:value={draft.part}>
						<option value={null}>Any time</option>
						{#each Object.entries(PARTS) as [part, name] (part)}<option value={part as Part}>{name[0].toUpperCase() + name.slice(1)}</option>{/each}
					</select>
				</fieldset>
			</details>

			<div role="status">
				{#if heavy}<p class="kind">If things are hard right now, you do not have to be alone with it. <a href="tel:988">Call</a> or <a href="sms:988">text</a> 988 at any hour in the US. It is free. You can still leave your note.</p>{/if}
			</div>
			<p class="wrong" role="alert" hidden={!failed}>{failed}</p>
			{@render receipt()}
			<button class="pill" aria-disabled={saving}>{saving ? 'Saving' : 'Leave a note'}</button>
			<p class="quiet">Each note is checked before it is public. No name, no account.</p>
		</form>
	</div>
{/if}

<style>
	.tell { display: grid; grid-template-columns: 1.1fr 1fr; gap: 24px; margin: 18px var(--edge) 48px; padding: 24px; border-radius: var(--box); background: var(--pink); }
	.say { display: grid; grid-template-rows: auto auto auto minmax(250px, 1fr); justify-items: start; }
	h1 { margin: 24px 4px 0; font-size: clamp(45px, 5vw, 72px); line-height: 0.95; letter-spacing: -0.04em; }
	.theirs { text-wrap: balance; margin: 16px 4px; font-size: 21px; font-weight: 600; overflow-wrap: anywhere; }
	.theirs span { display: block; font-weight: 450; }
	.art, .preview { grid-row: 4; }
	.art { width: 100%; min-height: 0; position: relative; }
	.art :global(svg) { position: absolute; inset: 0; width: auto; max-width: 100%; aspect-ratio: 5 / 3; margin: 0 auto; }
	/* A long word breaks in its box instead of pushing the box off the page. */
	form { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; padding: 24px; border-radius: var(--inner); background: #fff; }
	#what { resize: none; field-sizing: content; min-height: 120px; max-height: 300px; font-size: 21px; }
	textarea::placeholder { color: var(--quiet); opacity: 1; }
	#how { resize: none; field-sizing: content; min-height: 74px; max-height: 200px; }
	/* Safari gives a menu its own height until it is told not to. */
	select { min-width: 0; appearance: none; padding-right: 34px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8' fill='none' stroke='%231d1433' stroke-width='2'%3E%3Cpath d='m1 1 5 5 5-5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 14px center; background-size: 12px; }
	details .label { margin-top: 10px; }
	.checked ol { margin: 0 0 4px; padding-left: 1.4em; color: var(--quiet); font-size: 15px; font-weight: 550; }
	.checked li + li { margin-top: 4px; }
	.checked a { margin-left: 0.3em; }
	.done .checked { margin: -12px 0 20px; }
	summary { display: flex; align-items: center; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	/* A white edge, since one of the covers is as pink as the page. */
	.preview { width: 100%; margin-top: 20px; align-self: start; border: 6px solid #fff; border-radius: var(--box); background: #fff; }
	/* Under each other where "Late at night" would be cut off. */
	.when { margin-top: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(8.6em, 100%), 1fr)); gap: 8px 10px; }
	@media (forced-colors: active) { select { appearance: auto; background-image: none; } }
	.lines span { min-width: 0; padding: 6px 0; overflow-wrap: anywhere; }
	/* A margin above the legend itself does nothing in Chrome. */
	.when legend { margin: 0 0 6px; }
	legend { padding: 0; }
	fieldset label { display: flex; align-items: center; gap: 8px; min-height: 44px; line-height: 1.15; cursor: pointer; }
	input[type='radio'] { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--ink); }
	form > .wrong { margin: 0; }
	div:has(> .kind) { padding: 14px 16px; border-radius: 18px; background: var(--soft); }
	.kind a { font-weight: 700; padding: 10px 0; }
	form > [role='status']:not(:has(p)) { display: none; }
	.quiet { color: var(--quiet); font-size: 15px; }
	.done { padding: 18px var(--edge) 48px; }
	.done .back { background: var(--soft); }
	.done .back:is(:hover, :active) { background: var(--soft-hover); }
	/* The note they left is set down on the table, once. */
	@media (prefers-reduced-motion: no-preference) { .done :global(.cover) { animation: set-down 420ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards; } }
	@keyframes set-down { from { opacity: 0; translate: 0 -18px; } }
	.done h1 { margin-inline: 0; }
	.done > p { margin: 12px 0 24px; }
	.done .map { height: 340px; margin-top: 12px; border-radius: var(--inner); overflow: hidden; }
	/* The two stories stay side by side on a phone too. */
	@media (max-width: 699px) {
		.done :global(ul) { margin: 0 -5px; }
		.done :global(li) { padding: 0 5px; }
		.done :global(li:not(:only-child)) { grid-column: span 30; }
	}
	@media (max-width: 899px) {
		.tell { grid-template-columns: minmax(0, 1fr); }
		.say { grid-template-rows: auto auto auto auto; }
		.art { height: 190px; }
	}
	@media (max-width: 599px) {
		.tell { min-height: 100svh; margin: 0; padding: 16px 12px 12px; gap: 12px; border-radius: 0; align-content: space-between; }
		form { padding: 22px; }
	}
</style>
