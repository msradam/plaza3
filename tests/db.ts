import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/** The roles and default grants that Amplify's own database has. */
const PLATFORM = `
	create role anon; create role authenticated; create role service_role bypassrls; create role amplify_admin;
	create schema auth authorization amplify_admin;
	create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub' $$;
	grant usage on schema auth, public to anon, authenticated, service_role; grant create, usage on schema public to amplify_admin;
	grant create on database postgres to amplify_admin;
	alter default privileges for role amplify_admin in schema public grant select, insert, update, delete, truncate on tables to service_role;
	alter default privileges for role amplify_admin revoke execute on functions from public;
	alter default privileges for role amplify_admin in schema public grant execute on functions to service_role;`;

/** A throwaway Postgres inside this process with every migration run in it, as the role that owns the tables. */
export async function database(): Promise<PGlite> {
	const db = await PGlite.create();
	await db.exec(PLATFORM);
	await db.exec('set role amplify_admin');
	for (const f of readdirSync('migrations').filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(`migrations/${f}`, 'utf8'));
	return db;
}

/**
 * Answers one request to the database's web address the way a visitor gets it: the same statement, run as `anon` in this database, so its policies and grants decide.
 * Only the wrapping is copied, from what Amplify documents: a missing grant is 401 with the database's own code and message. It knows the few shapes the site sends.
 */
export async function rest(db: PGlite, method: string, table: string, query: URLSearchParams, body: string): Promise<{ status: number; said: unknown }> {
	const name = (v: string) => { if (!/^[a-z_]+$/.test(v)) throw Object.assign(new Error(`"${v}" is not a name`), { code: 'PGRST100' }); return v; };
	try {
		// One at a time, and undone when the database refuses.
		return await db.transaction(async (tx) => {
			await tx.exec('set local role anon');
			if (method === 'POST') {
				const row = JSON.parse(body) as Record<string, unknown>, cols = Object.keys(row).map(name);
				await tx.query(`insert into public.${name(table)} (${cols}) values (${cols.map((_, i) => `$${i + 1}`)})`, Object.values(row));
				return { status: 201, said: null };
			}
			const where: string[] = [], args: string[] = [];
			for (const [k, v] of query) {
				const [, is, what] = /^(eq|neq)\.(.*)$/s.exec(v) ?? [];
				if (is && !['select', 'order', 'limit'].includes(k)) where.push(`${name(k)} ${is === 'eq' ? '=' : '<>'} $${args.push(what)}`);
			}
			const order = query.get('order')?.split(',').map((o) => `${name(o.split('.')[0])} ${o.endsWith('.desc') ? 'desc' : 'asc'}`);
			const rows = `select ${(query.get('select') ?? '*').split(',').map((c) => (c === '*' ? c : name(c)))} from public.${name(table)}${where.length ? ` where ${where.join(' and ')}` : ''}`
				+ `${order ? ` order by ${order}` : ''}${/^\d+$/.test(query.get('limit') ?? '') ? ` limit ${query.get('limit')}` : ''}`;
			return { status: 200, said: (await tx.query<{ said: unknown }>(`select coalesce(json_agg(t), '[]'::json) as said from (${rows}) t`, args)).rows[0].said };
		});
	} catch (e) {
		return refusal(e);
	}
}
const refusal = (e: unknown) => { const { code = 'PGRST102', message } = e as { code?: string; message: string }; return { status: code === '42501' ? 401 : 400, said: { code, message, details: null, hint: null } }; };
/** Calls leave_entry the way a visitor's browser can, as `anon`, so the function's own check on the key is what answers. */
export async function rpcLeave(db: PGlite, { gate = '', visitors = [], kind = '', entry = {} }: { gate?: string; visitors?: string[]; kind?: string; entry?: object }): Promise<{ status: number; said: unknown }> {
	try {
		return await db.transaction(async (tx) => {
			await tx.exec('set local role anon');
			return { status: 200, said: (await tx.query<{ said: string }>('select public.leave_entry($1, $2::text[], $3, $4::jsonb) as said', [gate, visitors, kind, JSON.stringify(entry)])).rows[0].said };
		});
	} catch (e) {
		return refusal(e);
	}
}
