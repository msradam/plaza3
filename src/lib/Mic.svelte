<script lang="ts">
	import { onDestroy, onMount } from 'svelte';

	/** The parts of the browser's speech recognition that are used here. */
	type Ear = { lang: string; processLocally: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start(): void; stop(): void; abort(): void };
	type Ears = { new (): Ear; available(ask: typeof HERE): Promise<string>; install(ask: typeof HERE): Promise<boolean> };
	/** English, and on this device only. Every question to the browser carries it. */
	const HERE = { langs: ['en-US'], processLocally: true };
	const CANNOT = 'This browser could not listen on this device. You can type instead.';
	const WHY: Record<string, string> = { aborted: '', 'no-speech': 'We heard nothing. Press it to try again.', 'not-allowed': 'The microphone is blocked for this page. You can type instead.', 'audio-capture': 'We found no microphone. You can type instead.' };

	/** `onheard` gets the words, and `onsay` a line about the listening itself, or nothing to take it away. */
	let { onheard, onsay }: { onheard: (words: string) => void; onsay: (line: string) => void } = $props();
	/** Set once the browser has said that it can hear on the device, or can fetch what it needs to. Until then there is no button. */
	let Hears = $state.raw<Ears>();
	let ear = $state.raw<Ear | null>(null);
	/** What the browser last said about the language: only "available" lets it start. */
	let pack = '';
	let busy = false;

	onMount(async () => {
		const w = window as unknown as { SpeechRecognition?: Ears; webkitSpeechRecognition?: Ears }, H = w.SpeechRecognition ?? w.webkitSpeechRecognition;
		// An older recognizer has no such switch and sends the sound to a service, so it is never used. A browser driven by a test program is not asked: Chromium's headless shell falls over at the question.
		if (navigator.webdriver || typeof H?.available !== 'function' || typeof H.install !== 'function' || !('processLocally' in H.prototype)) return;
		try { pack = await H.available(HERE); if (pack !== 'unavailable') Hears = H; } catch { /* Then there is no button. */ }
	});
	onDestroy(() => ear?.abort());

	const over = (line: string) => { ear = null; onsay(line); };
	/** Starts listening, or stops and keeps what was heard. Every way through sets `processLocally`, and there is no other way to start. */
	async function press() {
		if (ear) return ear.stop();
		if (busy || !Hears) return;
		busy = true;
		try {
			if (pack !== 'available') {
				onsay('Getting this browser ready to listen on this device.');
				if (!(await Hears.install(HERE))) return onsay(CANNOT);
				pack = 'available';
			}
			const e = new Hears();
			e.lang = 'en-US';
			e.processLocally = true;
			if (e.processLocally !== true) throw new Error('the switch did not hold');
			e.onresult = ({ results }) => { const words = results[results.length - 1]?.[0]?.transcript.trim(); if (words) onheard(words); };
			// Chromium says "language-not-supported" when what it needs is not on the device, and then never says that it ended.
			e.onerror = ({ error }) => { if (ear !== e) return; if (!(error in WHY)) pack = ''; over(WHY[error] ?? CANNOT); e.abort(); };
			e.onend = () => { if (ear === e) over(''); };
			ear = e;
			onsay('Listening on this device.');
			e.start();
		} catch { over(CANNOT); } finally { busy = false; }
	}
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && ear) { const was = ear; over(''); was.abort(); } }} />

{#if Hears}<button type="button" class="pill white" aria-label="Say it out loud" aria-pressed={!!ear} onclick={press}>Say it</button>{/if}

<style>
	/* Beside the question, without making its row any taller. */
	button { grid-area: 1 / 1; justify-self: end; margin-block: -11px; }
	/* Ink while it listens, also under the pointer. */
	button[aria-pressed='true']:is(*, :hover, :active) { background: var(--ink); color: #fff; }
	@media (max-width: 599px) { button.pill { padding-inline: 12px; } }
</style>
