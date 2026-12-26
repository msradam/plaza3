<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { leave, type Area, type Part, type Place, type Story } from './data.ts';
	import { worrying } from './hints.ts';
	import { MOMENT_KEYS, MOMENTS, says, type Moment } from './moments.ts';
	import { read, type Reading } from './read.ts';
	import { around, hasContact, headline, PARTS, WEEK, type Draft, type Mine } from './ui.ts';
	import Art from './Art.svelte';
	import Feed, { type Item } from './Feed.svelte';
	import MapView from './Map.svelte';
	import PlaceSearch from './PlaceSearch.svelte';

	type Props = {
		first: Story | null;
		/** They did it at the same place, so the form starts there. */
		same: boolean;
		areas: Area[];
		places: Map<string, Place>;
		draft: Draft;
		left: Mine | null;
		kept: boolean;
		now: Date;
		storyHref: (item: Item) => string;
		onback: (e: MouseEvent) => void;
		onleft: (story: Mine) => void;
	};
	let { first, same, areas, places, draft = $bindable(), left, kept, now, storyHref, onback, onleft }: Props = $props();

	const MIN = 15, MAX = 400, MAX_START = 140;
	let reading = $state<Reading | null | undefined>(untrack(() => (draft.body.trim().length >= MIN ? read(draft.body) : undefined)));
	let picking = $state(false);
	let tried = $state(false);
	let saving = $state(false);
	let failed = $state('');
	let form = $state<HTMLFormElement>();
	let shadow = $state<HTMLDivElement>();
	let pause: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(pause));

	const body = $derived(draft.body.trim());
	const count = $derived([...body].length);
	const place = $derived(draft.placeId ? places.get(draft.placeId) : undefined);
	/** Only the person decides the moment. The reader's guess is put to them as a question. */
	const moment = $derived(draft.choice);
	const evidence = $derived(reading && reading.moment === moment ? reading.quote : '');
	/** Going where they went is following them, whatever came of it. Somewhere else, the same thing has to have happened. */
	const joined = $derived(!!first && (draft.placeId === first.place_id || moment === first.moment));
	const guesses = $derived(reading && !moment && !picking ? [...new Set<Moment>([reading.moment, first && first.moment !== 'other' ? first.moment : reading.moment])] : []);
	const mirror = $derived(around(draft.body, evidence || (guesses.length && reading ? reading.quote : '')));

	const whereWrong = $derived(tried && !place ? 'Choose the place where it happened.' : '');
	const started = $derived(draft.started.trim());
	const bodyWrong = $derived(
		count > MAX ? `That is ${count} characters. There is room for ${MAX}.`
			: tried && count < MIN ? `Write a little more, at least ${MIN} characters.`
			: hasContact(body) ? 'Please leave out emails, phone numbers and web addresses.' : ''
	);
	const startWrong = $derived(
		[...started].length > MAX_START ? `That is ${[...started].length} characters. There is room for ${MAX_START}.`
			: tried && started && started.length < 5 ? 'Write a little more, or leave this empty.'
			: hasContact(started) ? 'Please leave out emails, phone numbers and web addresses.' : ''
	);
	/** Never a reason to stop somebody telling it. */
	const heavy = $derived(worrying(`${draft.body}\n${draft.started}`));
	const covers = $derived.by<Item[]>(() => {
		const told: (Story | Mine)[] = left ? (left.joins && first ? [first, left] : [left]) : [];
		return told.flatMap((story) => { const at = places.get(story.place_id); return at ? [{ place: at, story }] : []; });
	});

	function onpause() {
		clearTimeout(pause);
		if (count < MIN || count > MAX) { reading = undefined; return; }
		pause = setTimeout(() => (reading = read(draft.body)), 800);
	}
	/** Sets the moment, or opens the whole list. The button pressed goes away, so focus moves to what replaced it. */
	async function answer(m: Moment | null) {
		failed = '';
		if (m) draft.choice = m;
		picking = !m;
		await tick();
		form?.querySelector<HTMLElement>('.reader :is(button, input:checked, input)')?.focus();
	}
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (saving) return;
		tried = true;
		failed = '';
		clearTimeout(pause);
		if (count >= MIN && count <= MAX) reading = read(draft.body);
		await tick();
		if (whereWrong || bodyWrong || startWrong) {
			form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			return;
		}
		if (!moment) {
			failed = 'Choose the moment first.';
			await tick();
			form?.querySelector<HTMLElement>('.reader :is(button, input)')?.focus();
			return;
		}
		const story = { place_id: draft.placeId!, moment, body, quote: evidence || body, joins: joined ? first!.id : null, started: started || null, day: draft.day, part: draft.part };
		saving = true;
		try {
			// Trying the same words again is a retry. Changed words are another story.
			const of = JSON.stringify(story);
			if (draft.sent?.of !== of) draft.sent = { id: crypto.randomUUID(), of };
			const id = draft.sent.id;
			await leave('story', { ...story, id });
			onleft({ ...story, id, example: false, waiting: true, created_at: new Date().toISOString() });
		} catch (err) {
			failed = err instanceof Error ? err.message : 'Your story was not saved. Please try again.';
		} finally {
			saving = false;
		}
	}
</script>

{#if left}
	<div class="done">
		<a class="pill white back" href="/" onclick={onback}>Back</a>
		<h1 id="tell-title" tabindex="-1" data-focus>Your story is saved</h1>
		<p>A person reads each story before it is public. {kept ? 'Until then, only this browser shows it.' : 'This browser could not keep a copy for you.'}</p>
		<Feed items={covers} {now} href={storyHref} />
		<div class="map"><MapView {places} {areas} stories={covers.map((c) => c.story!)} focus={covers.map((c) => c.place)} /></div>
	</div>
{:else}
	<div class="tell">
		<div class="say">
			<a class="pill white back" href="/" onclick={onback}>Back</a>
			<h1 id="tell-title" tabindex="-1" data-focus>{!first ? 'Tell yours' : same ? 'I did it too' : 'It happened to me too'}</h1>
			{#if first}<p class="theirs">“{headline(first)}” <span>{places.get(first.place_id)?.name}</span></p>{/if}
			<div class="art"><Art drawing={first ? 'two cups' : 'cup and notebook'} /></div>
		</div>
		<form aria-labelledby="tell-title" bind:this={form} onsubmit={submit} novalidate>
			<div>
				<PlaceSearch {places} label="Where?" value={draft.placeId} invalid={!!whereWrong} describedby="where-wrong" onpick={(id) => (draft.placeId = id)} />
				<p id="where-wrong" class={{ wrong: whereWrong }} aria-live="polite">{whereWrong}</p>
			</div>
			<div>
				<label class="label" for="what">What happened?</label>
				<div class="write field">
					<div class="mirror" aria-hidden="true" bind:this={shadow}>{mirror[0]}<mark>{mirror[1]}</mark>{mirror[2]}{'\n'}</div>
					<textarea id="what" dir="auto" bind:value={draft.body} oninput={onpause} onscroll={(e) => { if (shadow) shadow.scrollTop = e.currentTarget.scrollTop; }} placeholder={first && first.moment !== 'other' ? MOMENTS[first.moment].asks : undefined} aria-invalid={!!bodyWrong} aria-describedby="what-help"></textarea>
				</div>
				<p id="what-help" class={{ wrong: bodyWrong }} aria-live="polite">
					{bodyWrong || (count >= MAX - 60 ? `${MAX - count} character${MAX - count === 1 ? '' : 's'} left` : '')}
				</p>
			</div>

			<div class="reader">
				<div role="status">
					{#if moment}
						<p class="moment">{says(moment)}</p>
						{#if first && !joined}<p>It will not be joined to theirs.</p>{/if}
					{:else if guesses.length}
						<p class="label">{guesses.length > 1 ? 'Which was it?' : `Would you say “${says(guesses[0])}”?`}</p>
					{:else if reading === null && !picking}
						<p>I don’t see a moment yet.</p>
					{/if}
				</div>
				{#if guesses.length}
					{#each guesses as m (m)}<button type="button" class="pill soft" onclick={() => answer(m)}>{guesses.length > 1 ? says(m) : 'Yes'}</button>{/each}
					<button type="button" class="pill soft" onclick={() => answer(null)}>{guesses.length > 1 ? 'Neither of these' : 'No, something else'}</button>
				{:else if picking || (reading === null && !moment)}
					<fieldset>
						<legend class="label">Which moment is closest?</legend>
						{#each [...MOMENT_KEYS, 'other' as const] as m (m)}
							<label><input type="radio" name="moment" value={m} checked={moment === m} onchange={() => { picking = true; draft.choice = m; failed = ''; }} />{says(m)}</label>
						{/each}
					</fieldset>
				{:else if moment}
					<button type="button" class="link" onclick={() => answer(null)}>Change moment</button>
				{/if}
			</div>

			<div>
				<label class="label" for="how">How did it start?</label>
				<textarea id="how" dir="auto" class="field" rows="2" bind:value={draft.started} aria-invalid={!!startWrong} aria-describedby="how-hint how-wrong"></textarea>
				<p id="how-hint" class="quiet hint">What would somebody need to say or do? You can leave this empty.</p>
				<p id="how-wrong" class={{ wrong: startWrong }} aria-live="polite">{startWrong}</p>
			</div>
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

			<div role="status">
				{#if heavy}<p class="kind">If things are hard right now, you do not have to be alone with it. <a href="tel:988">Call</a> or <a href="sms:988">text</a> 988 at any hour in the US. It is free. You can still send your story.</p>{/if}
			</div>
			<p class="wrong" role="alert" hidden={!failed}>{failed}</p>
			<button class="pill" disabled={saving}>{saving ? 'Saving' : first && (!moment || joined) ? 'Pull up a chair' : 'Tell it'}</button>
			<p class="quiet">A person reads each story before it is public.</p>
		</form>
	</div>
{/if}

<style>
	.tell { display: grid; grid-template-columns: 1.1fr 1fr; gap: 24px; margin: 18px var(--edge) 48px; padding: 24px; border-radius: 34px; background: var(--pink); }
	.say { display: grid; grid-template-rows: auto auto auto minmax(320px, 1fr); justify-items: start; }
	h1 { margin: 24px 4px 0; font-size: clamp(45px, 5vw, 72px); line-height: 0.95; letter-spacing: -0.04em; }
	.theirs { margin: 16px 4px; font-size: 20px; font-weight: 650; overflow-wrap: anywhere; }
	.theirs span { display: block; font-weight: 450; }
	.art { grid-row: 4; width: 100%; min-height: 0; position: relative; }
	.art :global(svg) { position: absolute; inset: 0; width: auto; max-width: 100%; aspect-ratio: 5 / 3; margin: 0 auto; }
	form { display: grid; gap: 16px; align-content: start; padding: 24px; border-radius: 30px; background: #fff; }
	.write { position: relative; overflow: hidden; padding: 0; font-size: 20px; line-height: 1.35; }
	.mirror { min-height: 108px; max-height: 300px; overflow: hidden; scrollbar-gutter: stable; padding: 12px 14px; color: #0000; white-space: pre-wrap; overflow-wrap: anywhere; }
	.mirror mark { background: var(--pink); color: #0000; }
	.write textarea { position: absolute; inset: 0; display: block; width: 100%; height: 100%; margin: 0; padding: 12px 14px; border: 0; border-radius: 15px; background: none; line-height: inherit; letter-spacing: inherit; resize: none; overflow: hidden auto; scrollbar-gutter: stable; overflow-wrap: anywhere; }
	textarea::placeholder { color: var(--quiet); opacity: 1; }
	#how { resize: none; field-sizing: content; min-height: 74px; max-height: 200px; }
	.hint { margin-top: 6px; }
	select { min-width: 0; }
	.reader { display: grid; gap: 8px; justify-items: start; }
	.reader:not(:has(p, button, fieldset)) { display: none; }
	.reader .pill, fieldset { width: 100%; }
	.moment { display: inline-block; padding: 8px 14px; border-radius: 99px; background: var(--pink); font-weight: 700; }
	.moment + p { margin-top: 8px; }
	fieldset { display: grid; grid-template-columns: 1fr 1fr; column-gap: 10px; }
	.when legend { margin-bottom: 6px; }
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
	.done > p { margin: 12px 4px 24px; }
	.done .map { height: 340px; margin-top: 12px; border-radius: 28px; overflow: hidden; }
	/* The two stories stay side by side on a phone too. */
	@media (max-width: 699px) {
		.done :global(ul) { margin: 0 -5px; }
		.done :global(li:not(:only-child)) { grid-column: span 30; padding: 0 5px; }
		.done :global(li:not(:only-child) .who) { flex-direction: column; justify-content: start; gap: 0; }
		.done :global(li:not(:only-child) .right) { max-width: none; text-align: left; }
	}
	@media (max-width: 899px) {
		.tell { grid-template-columns: minmax(0, 1fr); }
		.say { grid-template-rows: auto auto auto 190px; }
	}
	@media (max-width: 599px) {
		.tell { min-height: 100svh; margin: 0; padding: 16px 12px 12px; gap: 12px; border-radius: 0; align-content: space-between; }
		form { padding: 22px; }
	}
</style>
