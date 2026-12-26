import { createHash, timingSafeEqual } from 'node:crypto';
import { PREVIEW_PASSWORD } from '$app/env/private';
import type { Handle } from '@sveltejs/kit/hooks';

const digest = (s: string) => createHash('sha256').update(s).digest();

/** A page that sets its own stricter rule keeps it. */
function safe(response: Response): Response {
	for (const [name, value] of [['x-content-type-options', 'nosniff'], ['referrer-policy', 'strict-origin-when-cross-origin'], ['x-frame-options', 'SAMEORIGIN']])
		if (!response.headers.has(name)) response.headers.set(name, value);
	return response;
}

/** Keeps the preview closed. The files the pages load (scripts, open map data) are served before this runs and stay readable. */
export const handle: Handle = async ({ event, resolve }) => {
	if (!PREVIEW_PASSWORD) return safe(await resolve(event));
	const [scheme, given = ''] = (event.request.headers.get('authorization') ?? '').split(' ');
	const password = scheme.toLowerCase() === 'basic' ? Buffer.from(given, 'base64').toString().split(':').slice(1).join(':') : '';
	if (!timingSafeEqual(digest(password), digest(PREVIEW_PASSWORD)))
		return new Response('This preview is private.', { status: 401, headers: { 'www-authenticate': 'Basic realm="plaza cubed preview", charset="UTF-8"', 'cache-control': 'no-store' } });
	const response = safe(await resolve(event));
	response.headers.set('cache-control', 'private, no-store');
	response.headers.set('x-robots-tag', 'noindex');
	return response;
};
