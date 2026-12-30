<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { leave, type Ask } from './data.ts';
	import { REASONS } from './reasons.ts';

	type Props = { about: 'story' | 'place'; id: string; summary: string; waiting?: boolean; children?: Snippet };
	let { about, id, summary, waiting, children }: Props = $props();

	const MAX = 300;
	const uid = $props.id();
	let reason = $state('');
	let note = $state('');
	let saving = $state(false);
	let failed = $state('');
	let done = $state(false);
	/** The last try, so pressing again after no answer is known to be the same request. */
	let sent: { id: string; of: string } | null = null;
	let form = $state<HTMLFormElement>();
	let thanks = $state<HTMLParagraphElement>();
	const over = $derived([...note.trim()].length - MAX);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (saving) return;
		failed = !reason ? 'Choose a reason first.' : over > 0 ? `The note is ${over} character${over === 1 ? '' : 's'} too long.` : '';
		if (failed) {
			form?.querySelector<HTMLElement>(reason ? 'textarea' : 'input')?.focus();
			return;
		}
		const ask = { reason, note: note.trim() || null, ...(about === 'story' ? { story_id: id } : { place_id: id }) };
		const of = JSON.stringify(ask);
		if (sent?.of !== of) sent = { id: crypto.randomUUID(), of };
		saving = true;
		try {
			await leave('request', { ...ask, id: sent.id } as Ask);
			done = true;
			await tick();
			thanks?.focus();
		} catch (err) {
			failed = err instanceof Error ? err.message : 'That was not saved. Please try again.';
		} finally {
			saving = false;
		}
	}
</script>

<details>
	<summary>{summary}</summary>
	{@render children?.()}
	{#if done}
		<p tabindex="-1" bind:this={thanks}>{about === 'story' ? (waiting ? 'Thank you. Your note will not be made public.' : 'Thank you. The note is hidden now, and gone from this page the next time it loads.') : 'Thank you. That is noted.'}</p>
	{:else}
		<form bind:this={form} onsubmit={submit} novalidate>
			<fieldset>
				<legend class="label">{about === 'story' ? 'Why should it go?' : 'What is wrong?'}</legend>
				{#each Object.entries(REASONS[about]) as [value, says] (value)}
					<label><input type="radio" name="{uid}-reason" {value} bind:group={reason} onchange={() => (failed = '')} />{says}</label>
				{/each}
			</fieldset>
			<div>
				<label class="label" for="{uid}-note">Anything we should know?</label>
				<textarea id="{uid}-note" class="field" rows="2" bind:value={note} aria-invalid={over > 0} aria-describedby="{uid}-hint"></textarea>
				<p id="{uid}-hint" class="quiet">You can leave this empty. We cannot write back.</p>
			</div>
			<p class="wrong" role="alert" hidden={!failed}>{failed}</p>
			<button class="pill soft" aria-disabled={saving}>{saving ? 'Sending' : 'Send'}</button>
		</form>
	{/if}
</details>

<style>
	summary { display: flex; align-items: center; width: fit-content; min-height: 44px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
	form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; justify-items: start; margin: 10px 0 18px; padding: 18px 20px; border-radius: 24px; border: 2px solid var(--soft); }
	form > :not(.pill) { width: 100%; }
	fieldset { padding: 0; border: 0; margin: 0; min-width: 0; }
	legend { padding: 0; }
	fieldset label { display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
	input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--ink); }
	textarea { resize: none; field-sizing: content; min-height: 74px; max-height: 200px; }
	.quiet { margin-top: 6px; color: var(--quiet); font-size: 15px; }
	.wrong { margin: 0; }
</style>
