<script lang="ts" module>
	/** Where the big map was left, so that coming back from a place finds the same streets. */
	let left: { center: [number, number]; zoom: number; at: string; aim: string } | undefined;
</script>

<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import { onMount, untrack } from 'svelte';
	import type { GeoJSONSource, Map as MapLibre, StyleSpecification } from 'maplibre-gl';
	import { CITY, ROOT } from './city.ts';
	import type { Area, Place, Story } from './data.ts';
	import { doors } from './opening.ts';
	import { markOf, sign, swing } from './marks.ts';
	import { headline, KINDS, look, PAINT, string, type Mine, type Pair } from './ui.ts';
	import Art from './Art.svelte';

	type Props = {
		places: Map<string, Place>;
		stories: (Story | Mine)[];
		areas?: Area[];
		/** Set for a small still map of just these places. Leave out for the whole city. */
		focus?: Place[];
		/** Set to dim the places that are closed at this time. */
		now?: Date;
		onpick?: (id: string) => void;
		/** The strings to lay on the map, and what happens when one is touched. */
		pairs?: Pair[];
		onpair?: (id: string) => void;
		picked?: string | null;
		/** Places that suit what somebody is in the mood for. */
		lit?: string[];
		glow?: string;
		/** Set to bring these points into view. */
		show?: [number, number][] | null;
		/** What the points above stand for. Coming back to the same, the map stays where it was left. */
		aim?: string;
		/** One point to name on the map. */
		spot?: { name: string; at: [number, number] } | null;
		/** What lies over the bottom of the map on a phone, which points have to stay clear of. */
		panel?: HTMLElement;
		/** Where each place went when a card was dealt, by the number of the step that left it out, and the step to show. Places left out by then are drawn pale and small, and the rest dark. */
		out?: Map<string, number>;
		step?: number;
		/** Set when no search box lies over the top of the map. */
		bare?: boolean;
	};
	let { places, stories, areas = [], focus, now, onpick, pairs = [], onpair, picked = null, lit = [], glow = '#ffcf45', show = null, aim = '', spot = null, panel, out, step = 0, bare = false }: Props = $props();

	let box: HTMLDivElement;
	let gl: typeof import('maplibre-gl') | undefined;
	let map = $state.raw<MapLibre>();
	let failed = $state(false), coming = $state(false);
	let hovering = $state('');
	/** Tilted, with the buildings standing. */
	let deep = $state(false);
	/** Going round one place, until it has been round once or somebody does anything. */
	let turning = $state(false);
	let frame = 0;
	/** Where a small map stood before it flew down. */
	let home: { center: [number, number]; zoom: number } | undefined;
	let fresh = true;
	/** Wider than it is tall. Turning a tablet moves the ends of an open string off the screen, so they are framed again. */
	let wide = $state(false), was = false;
	/** Loads the library and draws the map. Set once the page is ready. */
	let start: () => void = () => {};

	/** One cup per place, in the paint of its newest story. Cups that would hide each other stand side by side. */
	const cups = $derived.by(() => {
		const found: { place: Place; story?: Story | Mine; paint: string; aside: number }[] = [];
		for (const s of stories) {
			const place = places.get(s.place_id);
			if (!place || found.some((c) => c.place.id === place.id)) continue;
			const near = found.filter((c) => Math.hypot(c.place.at[0] - place.at[0], c.place.at[1] - place.at[1]) < 0.002);
			found.push({ place, story: s, paint: look(place.kind, s.id).paint, aside: near.length * 48 });
		}
		for (const place of focus ?? []) if (!found.some((c) => c.place.id === place.id)) found.push({ place, paint: look(place.kind, place.id).paint, aside: 0 });
		return found;
	});
	const threads = $derived(pairs.flatMap(({ id, from: a, to: b }) => {
		const from = places.get(a.place_id), to = places.get(b.place_id);
		return from && to ? [{ id, path: string(from.at, to.at) }] : [];
	}));
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** The lines as they stand `t` milliseconds after they start being drawn. */
	const EACH = 1200, APART = 350;
	const lines = (t: number) => ({
		type: 'FeatureCollection' as const,
		features: threads.flatMap(({ id, path }, i) => {
			const part = Math.min(1, Math.max(0, (t - i * APART) / EACH));
			const points = path.slice(0, Math.ceil(path.length * (1 - (1 - part) ** 3)));
			return points.length < 2 ? [] : [{ type: 'Feature' as const, properties: { id }, geometry: { type: 'LineString' as const, coordinates: points } }];
		})
	});
	const dots = $derived.by(() => {
		// A place with a cup needs no sign as well.
		const held = new Set(cups.map((c) => c.place.id));
		return {
			type: 'FeatureCollection' as const,
			features: [...places.values()].map((p) => {
				const { says, open } = now ? doors(p, now) : { says: '', open: null };
				return { type: 'Feature' as const, properties: { id: p.id, name: p.name, status: open === null ? '' : says, closed: open === false, gone: out?.get(p.id) ?? 9999, cup: held.has(p.id), sign: markOf(p.kind, open === false ? null : look(p.kind, p.id).paint) }, geometry: { type: 'Point' as const, coordinates: p.at } };
			})
		};
	});
	/** The one place this map is about: the only one on a small map, or the only one brought into view. */
	const one = $derived.by(() => {
		if (focus) return focus.length === 1 ? focus[0] : undefined;
		const [at, more] = show ?? [];
		return at && !more ? [...places.values()].find((p) => p.at[0] === at[0] && p.at[1] === at[1]) : undefined;
	});

	const shining = $derived({
		type: 'FeatureCollection' as const,
		features: dots.features.filter((f) => lit.includes(f.properties.id))
	});

	/** Neighborhood names, the ones with the most places first, so those win when there is no room for all. */
	const names = () => {
		const busy = new Map<string, number>();
		for (const p of places.values()) if (p.area) busy.set(p.area, (busy.get(p.area) ?? 0) + 1);
		return {
			type: 'FeatureCollection' as const,
			features: areas.filter(([name]) => busy.has(name)).map(([name, lng, lat]) => ({ type: 'Feature' as const, properties: { name, last: -busy.get(name)! }, geometry: { type: 'Point' as const, coordinates: [lng, lat] } }))
		};
	};

	const style = (): StyleSpecification => {
		const font = ['Noto Sans Regular'];
		const name = { 'text-color': '#4d4663', 'text-halo-color': '#f0ecf6', 'text-halo-width': 1.6 };
		const street = (classes: string[], minzoom: number, from: number, to: number) => ({
			id: `street-${classes[0]}`, type: 'line' as const, source: 'city', 'source-layer': 'transportation', minzoom,
			filter: ['in', ['get', 'class'], ['literal', classes]] as never,
			layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
			paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], minzoom, from, 18, to] as never }
		});
		/** A place's sign, standing on its dot and facing whoever looks, as a point symbol does. From far out they keep apart, so that the city is not all signs, and from close in they overlap, the nearer in front. */
		const post = (id: string, minzoom: number, filter: unknown, more = {}) => ({
			id, type: 'symbol' as const, source: 'places', minzoom, filter: filter as never,
			layout: { visibility: 'none' as const, 'icon-image': ['get', 'sign'] as never, 'icon-anchor': 'bottom' as const, 'icon-padding': ['interpolate', ['linear'], ['zoom'], 11, 14, 15, 2] as never, 'icon-allow-overlap': ['step', ['zoom'], false, 16, true] as never, 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.75, 14.4, 1.15, 17, 1.5] as never, ...more }
		});
		return {
			version: 8,
			// A soft light, so that the buildings keep their shape without going grey.
			light: { intensity: 0.25 },
			glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
			sources: {
				city: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
				labels: { type: 'geojson', data: names() },
				threads: { type: 'geojson', data: lines(0) },
				places: { type: 'geojson', data: dots },
				lit: { type: 'geojson', data: shining }
			},
			layers: [
				{ id: 'land', type: 'background', paint: { 'background-color': '#f0ecf6' } },
				{ id: 'park', type: 'fill', source: 'city', 'source-layer': 'park', filter: ['!', ['in', 'historic', ['get', 'class']]], paint: { 'fill-color': '#c9efd9' } },
				{ id: 'water', type: 'fill', source: 'city', 'source-layer': 'water', paint: { 'fill-color': '#a9c8ff' } },
				street(['minor', 'service'], 12.5, 0.4, 14),
				street(['tertiary', 'secondary'], 11, 0.5, 20),
				street(['primary', 'trunk'], 9.5, 0.6, 24),
				street(['motorway'], 8, 0.8, 24),
				{ id: 'tall', type: 'fill-extrusion', source: 'city', 'source-layer': 'building', minzoom: 13, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': '#e1d8f4', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.6 } },
				{ id: 'dots', type: 'circle', source: 'places', layout: { visibility: focus ? 'none' : 'visible' }, paint: { 'circle-color': ['case', ['get', 'closed'], '#c3bad6', '#6a5b8f'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.2, 13, 3, 16, 6], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, 0, 14, 1.2] } },
				{ id: 'lit', type: 'circle', source: 'lit', paint: { 'circle-color': glow, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 5, 13, 9, 16, 13], 'circle-stroke-color': '#1c1430', 'circle-stroke-width': 2.5 } },
				{ id: 'area', type: 'symbol', source: 'labels', minzoom: 9, layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 13, 'text-max-width': 7, 'text-padding': 26, 'symbol-sort-key': ['get', 'last'] }, paint: name },
				{ id: 'names', type: 'symbol', source: 'places', minzoom: 15.2, layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 9, visibility: focus ? 'none' : 'visible' }, paint: { ...name, 'text-color': '#1c1430' } },
				// What is later here is given its room first, so the signs come after the names: a neighborhood's name keeps wide room around it, which in Manhattan left none for a sign. Signs give way to each other until there is room for all, and open places are served first. Closed ones wait until the streets can be told apart.
				post('shut', 14, ['all', ['get', 'closed'], ['!', ['get', 'cup']]]),
				post('marks', 8, ['all', ['!', ['get', 'closed']], ['!', ['get', 'cup']]]),
				post('here', 8, ['==', ['get', 'id'], ''], { 'icon-allow-overlap': true, 'icon-size': 1.8 }),
				{ id: 'threads', type: 'line', source: 'threads', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1c1430', 'line-width': 4 } },
				{ id: 'picked', type: 'line', source: 'threads', filter: ['==', ['get', 'id'], ''], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff6a45', 'line-width': 9, 'line-opacity': 0, 'line-opacity-transition': { duration: still() ? 0 : 380, delay: 0 } } }
			]
		};
	};

	/** An open string hides the search box on a short screen, so that there is room for both its ends. */
	const top = () => (bare || (panel?.querySelector('h2') && innerHeight < 800) ? 48 : 205);
	/** Leaves the search box and the panel at the bottom clear of anything that matters. On a short, wide window both stand beside it. */
	const room = () => (focus ? 50 : box.clientWidth < 700 && (box.clientWidth < 560 || box.clientHeight > 500) ? { top: top(), bottom: Math.min(panel ? box.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 34 : 150, box.clientHeight - top() - 75), left: 36, right: 36 } : { top: 60, bottom: 60, left: 370, right: 60 });
	/** How far east or north a place has to be to have that part of all the places west or south of it. */
	const cut = (i: 0 | 1, part: number) => [...places.values()].map((p) => p.at[i]).sort((a, b) => a - b)[Math.floor((places.size - 1) * part)];
	/** The part of the city the cups are in. Before there are a few it is where most of the places are, since the whole city is mostly water and highway with the places too small to see. */
	function bounds(): typeof CITY.frame {
		const at = (focus ?? cups.map((c) => c.place)).map((p) => p.at);
		if (!focus && at.length < 3) {
			return places.size ? [[cut(0, 0.15), cut(1, 0.15)], [cut(0, 0.85), cut(1, 0.85)]] : CITY.frame;
		}
		const xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
		return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
	}

	/** Tilts the city and stands its buildings up, pale, with a sign over each place, or lays it flat again. Buildings are only drawn close in, so from far out it goes to the middle of the places, and not to whatever water is in the middle of the screen. */
	function stand() {
		const m = map!;
		rest();
		deep = !deep;
		m.setLayoutProperty('tall', 'visibility', deep ? 'visible' : 'none');
		// The signs wait for their pictures, and by then the city may be flat again.
		dress(m).then(() => { for (const id of SIGNS) m.setLayoutProperty(id, 'visibility', deep ? 'visible' : 'none'); });
		if (!focus) {
			m.dragRotate[deep ? 'enable' : 'disable']();
			m.touchZoomRotate[deep ? 'enableRotation' : 'disableRotation']();
		}
		if (deep && one) return circle(one.at);
		const far = deep && m.getZoom() < 13 && places.size > 0;
		// A small map cannot be moved by hand, so it goes back to where it stood.
		m.easeTo({ pitch: deep ? 58 : 0, bearing: deep ? -24 : 0, ...(far && { zoom: 14.4, center: [cut(0, 0.5), cut(1, 0.5)] }), ...(!deep && focus && home), duration: still() ? 0 : far ? 1400 : 900 });
	}
	const SIGNS = ['shut', 'marks', 'here'];
	/** The signs are cut from the sheets the cups use, the first time the city stands up. Until they come the dots do. */
	let dressed: Promise<unknown> | undefined;
	const dress = (m: MapLibre) => (dressed ??= Promise.all((Object.keys(KINDS) as (keyof typeof KINDS)[]).map(async (kind) => {
		const sheet = Object.assign(new Image(), { src: `/art/mark-${kind}.png` });
		await sheet.decode();
		for (const paint of [...PAINT, null]) if (!m.hasImage(markOf(kind, paint))) m.addImage(markOf(kind, paint), sign(sheet, paint), { pixelRatio: 2 });
	})).catch(() => (dressed = undefined)));
	/** Whatever a visitor does that ends a turn. */
	const STOPS = ['pointerdown', 'wheel', 'keydown'];
	function rest() {
		turning = false;
		cancelAnimationFrame(frame);
		for (const on of STOPS) removeEventListener(on, rest, true);
	}
	/** Flies down to one place and goes round it once, slowly, with the place in the middle. The turn is a long time to hold a phone's drawing, so it is not repeated. */
	const ROUND = 32_000;
	function circle(at: [number, number]) {
		const m = map!, to = { center: at, zoom: 16.6, pitch: 60, bearing: -24 };
		const { lng, lat } = m.getCenter();
		home = { center: [lng, lat], zoom: m.getZoom() };
		if (still()) return void m.jumpTo(to);
		turning = true;
		for (const on of STOPS) addEventListener(on, rest, { capture: true, passive: true });
		// Whatever was moving ends now, so the next end is the flight's own, arrived or cut short. Only one that was left alone goes on to turn.
		m.stop();
		m.once('moveend', () => {
			if (!turning) return;
			const from = performance.now();
			frame = requestAnimationFrame(function step(now) {
				const t = (now - from) / ROUND;
				m.setBearing(to.bearing + 360 * swing(t));
				if (t < 1) frame = requestAnimationFrame(step); else rest();
			});
		});
		m.flyTo({ ...to, duration: 2600 });
	}
	/** A mouse has no plain way to turn a map, so a button does it an eighth at a time. */
	const turn = () => map!.easeTo({ bearing: map!.getBearing() + 45, duration: still() ? 0 : 600 });

	onMount(() => {
		let gone = false;
		let made: MapLibre | undefined;
		start = async () => {
			failed = false;
			coming = true;
			try {
				// It is the largest file here, so a thin line gets a while, but not forever.
				gl = await Promise.race([import('maplibre-gl'), new Promise<never>((_, no) => setTimeout(no, 45_000, 'It took too long.'))]);
				coming = false;
				if (gone) return;
				gl.setWorkerUrl(workerUrl);
				made = new gl.Map({
					container: box, style: style(), ...(left && !focus && !out ? { center: left.center, zoom: left.zoom } : { bounds: bounds() }),
					fitBoundsOptions: { padding: room(), maxZoom: 14.6 },
					minZoom: 8, maxBounds: [[CITY.frame[0][0] - 1.5, CITY.frame[0][1] - 0.7], [CITY.frame[1][0] + 1.5, CITY.frame[1][1] + 0.7]], attributionControl: false, interactive: !focus, dragRotate: false, pitchWithRotate: false
				});
				const m = made;
				was = wide = box.clientWidth > box.clientHeight;
				m.on('resize', () => (wide = box.clientWidth > box.clientHeight));
				m.addControl(new gl.AttributionControl({ compact: false }));
				m.on('style.load', () => (map = m));
				// Streets may fail to arrive. The places are ours and still draw, so only the console hears about it.
				m.on('error', (e) => console.warn('Map:', e.error?.message));
				if (focus) {
					m.getCanvas().removeAttribute('tabindex');
					return;
				}
				// A deal shown on the map moves it by itself, and that is not where anybody left the city's map.
				m.on('moveend', () => { if (out) return; const { lng, lat } = m.getCenter(); left = { center: [lng, lat], zoom: m.getZoom(), at: location.href, aim }; });
				m.touchZoomRotate.disableRotation();
				m.getCanvas().setAttribute('aria-label', `Map of places in ${CITY.name}. Arrow keys move it, plus and minus zoom. Every place is also in the search box.`);
				// A glowing dot is larger than the dots under it, and a sign stands above its dot, so anywhere on either means that place.
				const under = (p: { x: number; y: number }, r: number) => {
					const on = m.queryRenderedFeatures([p.x, p.y], { layers: ['lit'] });
					const up = on.length ? on : m.queryRenderedFeatures([p.x, p.y], { layers: SIGNS });
					return (up.length ? up : m.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers: ['dots'] }))
						.map((f) => {
							const q = m.project((f.geometry as unknown as { coordinates: [number, number] }).coordinates);
							return { is: f.properties, at: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, d: Math.hypot(q.x - p.x, q.y - p.y) };
						})
						.sort((a, b) => a.d - b.d);
				};
				/** A mouse shows the name of the dot it is on. A finger covers several, so among many it gets a closer look first. */
				const mouse = matchMedia('(hover: hover)').matches;
				// Two quick taps zoom in, so a place waits a moment to be sure it was only one.
				let one: ReturnType<typeof setTimeout> | undefined;
				const wait = () => { clearTimeout(one); one = undefined; };
				m.on('zoomstart', wait);
				m.on('click', (e) => {
					if (one) return wait();
					const thread = map && m.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['threads'] })[0];
					if (thread) { onpair?.(thread.properties.id); return; }
					const hits = map ? under(e.point, 22) : [], [hit] = hits, xs = hits.map((h) => h.at[0]), ys = hits.map((h) => h.at[1]);
					const crowd = new Set(hits.map((h) => h.is.id)).size > 1 && m.getZoom() < 15.5 && !(mouse && hit.d <= 10);
					one = setTimeout(() => {
						one = undefined;
						if (!hit || gone) return;
						if (crowd) m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: room(), maxZoom: 16, duration: 700 });
						else onpick?.(hit.is.id);
					}, 320);
				});
				if (mouse) m.on('mousemove', (e) => {
					const hit = map && under(e.point, 10)[0]?.is;
					m.getCanvas().style.cursor = hit ? 'pointer' : '';
					hovering = hit ? [hit.name, hit.status].filter(Boolean).join(', ') : '';
				});
				m.on('mouseout', () => (hovering = ''));
			} catch (e) {
				console.warn('Map:', e);
				coming = false;
				failed = true;
			}
		};
		// The small map on a story is far down the page, so its library waits until somebody gets near it.
		const seen = focus && new IntersectionObserver(([e]) => { if (e.isIntersecting) { (seen as IntersectionObserver).disconnect(); start(); } }, { rootMargin: '100px' });
		if (seen) seen.observe(box); else start();
		return () => { gone = true; rest(); if (seen) seen.disconnect(); made?.remove(); };
	});

	const pinned = (c: (typeof cups)[number]) => (element: HTMLElement) => {
		const marker = new gl!.Marker({ element, offset: [c.aside, 0] }).setLngLat(c.place.at).addTo(map!);
		return () => marker.remove();
	};

	/** Somebody going through the pictures with a keyboard sees the one they are on. */
	function reach(at: [number, number]) {
		if (!map!.getBounds().contains(at)) map!.fitBounds([at, at], { padding: room(), maxZoom: map!.getZoom(), duration: 0 });
	}
	const flagged = (at: [number, number]) => (element: HTMLElement) => {
		const marker = new gl!.Marker({ element, anchor: 'bottom' }).setLngLat(at).addTo(map!);
		return () => marker.remove();
	};

	$effect(() => {
		(map?.getSource('places') as GeoJSONSource | undefined)?.setData(dots);
	});
	$effect(() => {
		(map?.getSource('lit') as GeoJSONSource | undefined)?.setData(shining);
	});
	$effect(() => {
		map?.setPaintProperty('lit', 'circle-color', glow);
	});
	// A deal shown step by step: what a step has left out goes pale and small, under the rest. Only the paint changes from step to step, so nothing is drawn again.
	$effect(() => {
		if (!map) return;
		const gone = ['<=', ['get', 'gone'], step], or = (a: unknown, b: unknown) => ['case', gone, a, b], size = (a: unknown, b: unknown, c: unknown) => ['interpolate', ['linear'], ['zoom'], 9, a, 13, b, 16, c];
		map.setPaintProperty('dots', 'circle-color', (out ? or('#c3bad6', '#1c1430') : ['case', ['get', 'closed'], '#c3bad6', '#6a5b8f']) as never);
		map.setPaintProperty('dots', 'circle-opacity', (out ? or(0.5, 1) : 1) as never);
		map.setPaintProperty('dots', 'circle-radius', (out ? size(or(1, 2.2), or(2.2, 4.4), or(4, 7.5)) : size(1.2, 3, 6)) as never);
		map.setLayoutProperty('dots', 'circle-sort-key', (out ? or(0, 1) : 0) as never);
	});
	// While a deal is shown, another place's name under the dot would read as the name of the one drawn. So only that one is named, at any zoom, clear of its ring.
	$effect(() => {
		if (!map) return;
		map.setFilter('names', out ? ['in', ['get', 'id'], ['literal', lit]] : null);
		map.setLayerZoomRange('names', out ? 0 : 15.2, 24);
		map.setLayoutProperty('names', 'text-allow-overlap', !!out);
		map.setLayoutProperty('names', 'text-size', out ? 16 : 13);
		map.setLayoutProperty('names', 'text-offset', out ? [0, 1.3] : [0, 0.8]);
	});
	$effect(() => {
		// The place being circled keeps its sign whatever is beside it.
		map?.setFilter('here', ['all', ['==', ['get', 'id'], one?.id ?? ''], ['!', ['get', 'cup']]]);
		map?.setFilter('marks', ['all', ['!', ['get', 'closed']], ['!', ['get', 'cup']], ['!=', ['get', 'id'], one?.id ?? '']]);
	});
	$effect(() => {
		const turned = wide !== was;
		was = wide;
		if (!map) return;
		const first = fresh;
		fresh = false;
		// Coming back from a place to the same map, it already stands where it was left.
		if (!show?.length || (turned && !untrack(() => picked)) || (first && left?.at === location.href && left.aim === aim)) return;
		const xs = show.map((p) => p[0]), ys = show.map((p) => p[1]);
		// The library jumps instead of flying for anybody who asked for less motion.
		map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: room(), maxZoom: 15.4, duration: 700 });
	});
	$effect(() => {
		map?.setFilter('picked', ['==', ['get', 'id'], picked ?? '']);
		map?.setPaintProperty('picked', 'line-opacity', picked ? 1 : 0);
	});
	$effect(() => {
		const source = map?.getSource('threads') as GeoJSONSource | undefined;
		if (!source || !threads.length) return;
		const total = EACH + APART * (threads.length - 1);
		if (still()) { source.setData(lines(total)); return; }
		// Wait for the streets, though not for long, so the lines are drawn on a finished map.
		const opened = performance.now();
		let start = Infinity;
		let frame = requestAnimationFrame(function step(at) {
			if (start === Infinity && (map!.areTilesLoaded() || at - opened > 2500)) start = at + 400;
			source.setData(lines(at - start));
			if (at - start < total) frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	});
</script>

<section class={['map', { still: focus, bare }]} aria-label={focus ? undefined : 'Map'} data-turning={turning || undefined}>
	<div class="canvas" bind:this={box}></div>
	{#if map}
		{#each cups as c (c.place.id)}
			<a class="cup" href="{ROOT}?place={c.place.id}" aria-label={c.story ? `“${headline(c.story)}” ${c.place.name}` : c.place.name} title={c.place.name} inert={!!focus} onfocus={() => reach(c.place.at)} {@attach pinned(c)}><Art disc={c.paint} kind={c.place.kind} /></a>
		{/each}
	{/if}
	<!-- Once the drawn place is named, the pill for where the deal started would sit on that name on a small screen, so it steps aside. -->
	{#if map && spot && !(out && lit.length)}{#key spot}<div class="spot" {@attach flagged(spot.at)}>{spot.name}</div>{/key}{/if}
	{#if map && (!focus || one)}<div class="views">{#if deep && !focus}<button class="pill white" onclick={turn}>Turn</button>{/if}<button class="pill white" aria-pressed={deep} onclick={stand}>{one ? 'See it in 3D' : '3D map'}</button></div>{/if}
	{#if hovering}<p class="name" aria-hidden="true">{hovering}</p>{/if}
	{#if coming}<p class="failed coming">Loading the map</p>{/if}
	{#if failed}<div class="failed" role="alert"><p>The map did not load.</p><button class="pill" onclick={() => start()}>Try again</button></div>{/if}
</section>

<style>
	.map { position: relative; width: 100%; height: 100%; background: var(--soft); overflow: hidden; }
	.canvas { width: 100%; height: 100%; }
	.cup { display: block; width: 50px; height: 50px; border-radius: 50%; }
	.cup:hover, .cup:focus-visible { z-index: 1; }
	.name { position: absolute; bottom: 36px; left: 50%; translate: -50%; padding: 6px 14px; border-radius: 99px; background: var(--ink); color: #fff; font-weight: 600; pointer-events: none; }
	.spot { padding: 5px 12px; border-radius: 99px; background: #fff; border: 2.5px solid var(--ink); font-size: 15px; font-weight: 700; pointer-events: none; }
	.spot::after { content: ''; position: absolute; top: 100%; left: 50%; translate: -50% 0; border: 8px solid transparent; border-top-color: var(--ink); border-bottom: 0; }
	.views { position: absolute; top: 16px; right: 16px; display: flex; gap: 8px; }
	/* On a phone the search box lies across the top. */
	@media (max-width: 699px) { .views { top: 213px; } .bare .views { top: 16px; } }
	.still .views { top: 12px; right: 12px; }
	/* The land is the colour a white pill turns when pointed at, and on a phone it stays that colour after a press. An edge keeps it a pill, and is the ring of one that is on. */
	.views .pill { border: 2.5px solid var(--ink); padding-block: 8px; box-shadow: none; }
	.failed { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; }
	/* Most of the time the map is here before anybody would read this. */
	.coming { font-weight: 600; animation: show 0s 2s both; }
	@keyframes show { from { visibility: hidden; } to { visibility: visible; } }
	.map :global(.maplibregl-map) { font: 450 12px/1.4 'Gabarito Variable', system-ui, sans-serif; }
	.map :global(.maplibregl-ctrl-attrib), .map :global(.maplibregl-ctrl-attrib a) { color: var(--quiet); }
	.map :global(.maplibregl-ctrl-attrib) { padding: 2px 10px; border-radius: 8px 0 0; }
	.still :global(.maplibregl-ctrl-attrib) { padding: 2px 16px 3px 8px; }
	.map :global(.maplibregl-canvas:focus-visible) { outline-offset: -4px; }
</style>
