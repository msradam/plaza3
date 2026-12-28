<script lang="ts">
	import type { Place } from './data.ts';
	import { doors } from './opening.ts';
	import { calendar, named, times } from './when.ts';

	type Props = { place: Place; /** The line on the card. */ text: string; /** The id of that line. */ seed: string; link: string; now: Date; /** The time they picked before, if any. */ on?: number; onpick: (at: number | undefined) => void };
	let { place, text, seed, link, now, on, onpick }: Props = $props();
	const { today, later, closed } = $derived(times(place, now, seed));
	const ahead = $derived(on && on > +now - 3 * 3_600_000 ? on : undefined);
	let open = $state<'today' | 'later' | null>(null);
	let made = $state('');
	const list = $derived(open === 'today' ? today : open === 'later' ? later : []);
	/** The file is made here, and nothing is sent anywhere. */
	function pick(at: number) {
		const file = URL.createObjectURL(new Blob([calendar({ place, text, link, at, now: Date.now() })], { type: 'text/calendar;charset=utf-8' }));
		Object.assign(document.createElement('a'), { href: file, download: 'little-plan.ics' }).click();
		setTimeout(() => URL.revokeObjectURL(file), 60_000);
		onpick(at);
		made = named(at, now);
	}
</script>

{#if today.length || later.length}
	<div class="when js" role="group" aria-labelledby="when">
		<p id="when">When?</p>
		<div class="row">
			<button class={['pill', { soft: open || ahead }]} aria-pressed={!open && !ahead} onclick={() => { open = null; made = ''; onpick(undefined); }}>{doors(place, now).open === false ? 'No time yet' : 'Now'}</button>
			{#if today.length}<button class={['pill', { soft: open !== 'today' }]} aria-expanded={open === 'today'} onclick={() => { open = open === 'today' ? null : 'today'; }}>Later today</button>{/if}
			{#if later.length}<button class={['pill', { soft: open !== 'later' }]} aria-expanded={open === 'later'} onclick={() => { open = open === 'later' ? null : 'later'; }}>Another day</button>{/if}
		</div>
		{#if list.length}
			<div class="row times">{#each list as t (t.at)}<button class={['pill', { soft: t.at !== ahead }]} aria-pressed={t.at === ahead} onclick={() => pick(t.at)}>{t.says}</button>{/each}</div>
			{#if !made}<p class="hint">{open === 'later' && closed.length ? `${closed.join(' and ')} ${closed.length > 1 ? 'are holidays, so the' : 'is a holiday, so its'} hours may differ. ` : ''}Picking one saves a calendar file with a reminder.</p>{/if}
		{/if}
		<div role="status">{#if ahead}<p>{made ? `${made}. Open the calendar file to add it.` : `You picked ${named(ahead, now)}.`} Hours may change, so check before you go.</p>{/if}</div>
		{#if ahead && !made}<button class="link" onclick={() => pick(ahead)}>Get the calendar file</button>{/if}
	</div>
{/if}

<style>
	.when { margin: 20px 0; }
	#when { font-weight: 700; }
	.row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
	.row .pill { min-height: 44px; padding: 10px 16px; }
	.hint, [role=status] p { margin-top: 10px; }
</style>
