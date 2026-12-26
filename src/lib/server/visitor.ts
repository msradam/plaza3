import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

const hash = (key: string | Buffer, text: string) => createHmac('sha256', key).update(text).digest();

/** The first half of an IPv6 address: one home or phone holds all of the rest and could change it at will. */
function network(address: string): string {
	const plain = address.replace(/%.*/, '').replace(/^::ffff:(?=\d+\.)/i, '');
	if (isIP(plain) !== 6) return plain;
	const [head, tail] = plain.toLowerCase().split('::').map((s) => (s ? s.split(':') : []));
	const all = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
	return all.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

/**
 * The visitor's address, from CloudFront's own `address:port` header. Checked on the live preview on 2026-12-25: a value sent by the visitor
 * never arrives. X-Forwarded-For is no use there, since Amplify adds three machines of its own after the visitor, and one changes each time.
 * Without the header it is the connection's address, which behind a proxy is shared: strict, not open.
 */
export function addressOf(viewer: string | null, connection: string): string {
	const named = viewer?.replace(/:\d+$/, '').replace(/^\[|\]$/g, '') ?? '';
	return network(isIP(named) ? named : connection);
}

/** Today's keyed hash of an address, then yesterday's. The key changes each day, so rows from different days cannot be matched. */
export function visitors(secret: string, address: string, now: Date): [string, string] {
	return [0, 1].map((ago) => {
		const day = new Date(now.getTime() - ago * 86_400_000).toISOString().slice(0, 10);
		return hash(hash(secret, `visitor ${day}`), address).toString('hex');
	}) as [string, string];
}

/** Opens leave_entry and nothing else. The database keeps only its hash, and it cannot be turned back into the secret. */
export const gate = (secret: string) => hash(secret, 'gate').toString('hex');
