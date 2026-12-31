<script lang="ts">
	import { qr } from './qr.ts';

	/** A link as a QR code, with the link in words under it. It is fetched when "Open on your phone", the button before it, is first pressed. */
	let { text, onshut }: { text: string; onshut: () => void } = $props();
	const code = $derived(qr(text));
	/** One small square for each dark one, inside the white edge a camera needs. */
	const d = $derived(code?.flatMap((row, y) => row.flatMap((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : []))).join(''));
	let box = $state<HTMLElement>();
	/** Escape shuts it and goes back to the button. It is heard first and marked as dealt with, since the page takes an Escape nobody took to mean leaving the card. */
	function shut(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		e.preventDefault();
		(box?.previousElementSibling as HTMLElement | null)?.focus();
		onshut();
	}
</script>

<svelte:window onkeydowncapture={shut} />

<div class="qr" bind:this={box}>
	{#if code}
		<svg viewBox="0 0 {code.length + 8} {code.length + 8}" role="img" aria-label="QR code for the link below" shape-rendering="crispEdges"><path {d} /></svg>
		<p>Point your phone’s camera at this, or type the link.</p>
	{:else}
		<p>This link is too long for a code. Here it is in words.</p>
	{/if}
	<a href={text}>{text}</a>
</div>

<style>
	/* It floats over the card like a menu, so it has the one shadow. */
	.qr { position: absolute; z-index: 4; top: calc(100% + 8px); right: 0; width: 280px; padding: 16px; border-radius: var(--inner); background: #fff; box-shadow: 0 6px 28px #1c143033; }
	/* Black on white whatever colors the device picks, since a camera has to read it. */
	svg { display: block; width: 100%; background: #fff; fill: #000; forced-color-adjust: none; }
	p { margin: 8px 0 4px; font-weight: 600; text-wrap: pretty; }
	a { font-size: 15px; overflow-wrap: anywhere; }
</style>
