<script lang="ts">
	import type { Area, Place } from './data.ts';
	import { about, findAreas, findMarks, findPlaces } from './ui.ts';

	type Props = {
		places: Map<string, Place>;
		label: string;
		value?: string | null;
		invalid?: boolean;
		describedby?: string;
		onpick: (id: string | null) => void;
		/** Leave both out where only a place will do. */
		areas?: Area[];
		onarea?: (area: Area) => void;
		/** Landmarks, which the map can move to like a neighborhood. */
		marks?: Area[];
	};
	let { places, label, value = null, invalid = false, describedby, onpick, areas = [], onarea, marks = [] }: Props = $props();

	const uid = $props.id();
	let typed = $state('');
	let open = $state(false);
	let active = $state(-1);
	const chosen = $derived(value ? places.get(value) : undefined);
	const text = $derived(chosen ? [chosen.name, chosen.street].filter(Boolean).join(', ') : typed);
	const here = $derived(open && !value ? findPlaces(places.values(), typed) : []);
	const found = $derived<{ id: string; name: string; more: string; place?: Place; area?: Area }[]>(open && !value ? [
		...(onarea ? findAreas(areas, places.values(), typed) : []).map((area) => ({ id: `area ${area[0]}`, name: area[0], more: 'Neighborhood', area })),
		...(onarea ? findMarks(marks, places.values(), typed, here) : []).map((area) => ({ id: `mark ${area[0]}`, name: area[0], more: 'Landmark', area })),
		...here.map((place) => ({ id: place.id, name: place.name, more: `${about(place)}${place.street ? `, ${place.street}` : ''}`, place }))
	] : []);

	/** The list is taller than its box, so it follows the keys. */
	$effect(() => { if (active >= 0) document.getElementById(`${uid}-${active}`)?.scrollIntoView({ block: 'nearest' }); });

	function pick({ place, area }: (typeof found)[number]) {
		typed = area ? area[0] : '';
		open = false;
		active = -1;
		if (area) onarea?.(area);
		else onpick(place!.id);
	}
	function onkeydown(e: KeyboardEvent) {
		// Safari says 229 for the Enter that accepts a word on a Japanese or Chinese keyboard.
		if (e.isComposing || e.keyCode === 229) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			open = true;
			if (found.length) active = (active + (e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + found.length) % found.length;
		} else if (e.key === 'Enter') {
			// Enter in this box chooses a place; it never sends the form.
			e.preventDefault();
			const p = found[Math.max(active, 0)];
			if (p) pick(p);
		} else if (e.key === 'Escape' && open && typed && !value) {
			e.preventDefault();
			open = false;
			active = -1;
		}
	}
</script>

<div class="search">
	<label class="label" for="{uid}-in">{label}</label>
	<input
		id="{uid}-in"
		class="field"
		type="text"
		role="combobox"
		autocomplete="off"
		spellcheck="false"
		aria-autocomplete="list"
		aria-expanded={found.length > 0}
		aria-controls="{uid}-list"
		aria-activedescendant={active >= 0 && found[active] ? `${uid}-${active}` : undefined}
		aria-invalid={invalid}
		aria-describedby={describedby}
		placeholder={marks.length ? `${marks[0][0]}, for example` : undefined}
		value={text}
		oninput={(e) => {
			typed = e.currentTarget.value;
			open = true;
			active = -1;
			if (value) onpick(null);
		}}
		onfocus={() => (open = true)}
		onblur={() => (open = false)}
		{onkeydown}
	/>
	<ul id="{uid}-list" role="listbox" aria-label="Found" hidden={!found.length}>
		{#each found as p, i (p.id)}
			<!-- Keys are handled by the input, which keeps focus. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{uid}-{i}"
				role="option"
				tabindex="-1"
				aria-selected={i === active}
				onpointerdown={(e) => e.preventDefault()}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => pick(p)}
			>
				{p.name} <span>{p.more}</span>
			</li>
		{/each}
	</ul>
	<p role="status">
		{#if open && typed.trim() && !value}
			{#if found.length}<span class="sr">{found.length} shown. Use the arrow keys.</span>{:else if places.size > 200}<span class="none">Nothing matches. Try a street, a neighborhood, or “bookstore”.</span>{/if}
		{/if}
	</p>
</div>

<style>
	.search { position: relative; }
	.none { display: block; margin-top: 8px; }
	ul { position: absolute; z-index: 3; left: 0; right: 0; margin-top: 6px; padding: 6px; border-radius: 16px; background: #fff; box-shadow: 0 6px 24px #1c143033; max-height: 300px; overflow-y: auto; scrollbar-width: thin; }
	ul[hidden] { display: none; }
	li { padding: 8px 10px; min-height: 44px; border-radius: 12px; line-height: 1.3; font-weight: 600; cursor: pointer; }
	li span { display: block; font-size: 15px; font-weight: 450; color: var(--quiet); }
	li:hover { background: var(--soft); }
	li[aria-selected='true'], li[aria-selected='true'] span { background: var(--ink); color: #fff; }
</style>
