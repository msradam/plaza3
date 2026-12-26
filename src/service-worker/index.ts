import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { resolve } from '$app/paths';
import { self as sw } from '$app/service-worker';

/** Only one plain page and its letters are kept, for looking at a plan with no connection. Notes, places and every other page always come from the network. */
const KEPT = `plan-${version}`, PAGE = '/plan.html', LETTERS = '/plan-letters.woff2';

sw.addEventListener('install', (e) => {
	e.waitUntil((async () => {
		const cache = await caches.open(KEPT), font = immutable.find((f) => /gabarito-latin-wght.*\.woff2$/.test(f.path));
		await cache.add(new Request(PAGE, { cache: 'reload' }));
		// The page looks right without them too, so they may fail.
		if (font) await fetch(resolve(font.path)).then((r) => (r.ok ? cache.put(LETTERS, r) : undefined)).catch(() => {});
		await sw.skipWaiting();
	})());
});
sw.addEventListener('activate', (e) => {
	e.waitUntil((async () => {
		for (const name of await caches.keys()) if (name !== KEPT) await caches.delete(name);
		await sw.clients.claim();
	})());
});
sw.addEventListener('fetch', (e) => {
	const { request } = e, url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== sw.location.origin) return;
	if (url.pathname === LETTERS) e.respondWith(caches.match(LETTERS).then((r) => r ?? Response.error()));
	else if (request.mode === 'navigate') {
		// An answer of any kind, even a refusal, is shown as it is. Only silence brings out the plan.
		e.respondWith(fetch(request).then((r) => {
			// Some browsers do not ask for a password through a worker, so this one steps aside for the next try.
			if (r.status === 401) e.waitUntil(sw.registration.unregister());
			return r;
		}, async () => (await caches.match(PAGE)) ?? Response.error()));
	}
});
