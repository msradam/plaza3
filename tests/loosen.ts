import type { PGlite } from '@electric-sql/pglite';

/** One rule made loose, written from what the database's own catalog says is there. */
export type Loosening = { kind: 'policy' | 'row level security' | 'grant' | 'column' | 'function' | 'function, owner’s rights'; sql: string };
/** Who a visitor can be: nobody, or somebody signed in. */
const VISITORS = ['anon', 'authenticated'];

/**
 * Reads the catalog of a database that has every migration in it and writes each way of loosening one rule, one statement at a time:
 * every policy with its condition replaced by true, every table with row level security off, every privilege a visitor lacks on a table granted
 * with a policy that lets every row through, every hidden column of a table a visitor may read, and every function a visitor cannot run.
 * Not written: truncate, references and trigger, which the database's web address has no request for.
 * Only for a throwaway database inside a test. Nothing here belongs in a migration.
 */
export async function loosenings(db: PGlite): Promise<Loosening[]> {
	const rows = async <T>(sql: string) => (await db.query<T>(sql)).rows, made: Loosening[] = [];
	const ours = "n.nspname in ('public', 'private')";
	for (const p of await rows<{ t: string; name: string; qual: string | null; checks: string | null }>(`select schemaname || '.' || tablename as t, policyname as name, qual, with_check as checks from pg_policies n where schemaname in ('public', 'private') order by 1, 2`))
		made.push({ kind: 'policy', sql: `alter policy ${p.name} on ${p.t}${p.qual ? ' using (true)' : ''}${p.checks ? ' with check (true)' : ''}` });

	const tables = await rows<{ t: string; schema: string; guarded: boolean }>(`select n.nspname || '.' || c.relname as t, n.nspname as schema, c.relrowsecurity as guarded from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and ${ours} order by 1`);
	for (const { t, guarded } of tables) if (guarded) made.push({ kind: 'row level security', sql: `alter table ${t} disable row level security` });
	// A schema the visitor cannot enter is opened with it, or the grant would mean nothing.
	const door = (schema: string, who: string) => (schema === 'public' ? '' : `grant usage on schema ${schema} to ${who}; `);
	for (const { t, schema } of tables) for (const who of VISITORS) {
		for (const can of ['select', 'insert', 'update', 'delete']) {
			if ((await rows<{ has: boolean }>(`select has_table_privilege('${who}', '${t}', '${can}') as has`))[0].has) continue;
			made.push({ kind: 'grant', sql: `${door(schema, who)}grant ${can} on ${t} to ${who}; create policy loose on ${t} for ${can} to ${who} ${can === 'insert' ? 'with check' : 'using'} (true)` });
		}
		// Where a visitor reads some columns and not others, each of the others.
		const columns = await rows<{ name: string; has: boolean }>(`select attname as name, has_column_privilege('${who}', '${t}', attname, 'select') as has from pg_attribute where attrelid = '${t}'::regclass and attnum > 0 and not attisdropped order by attnum`);
		if (columns.some((c) => c.has)) for (const c of columns) if (!c.has) made.push({ kind: 'column', sql: `grant select (${c.name}) on ${t} to ${who}` });
	}
	// A function that runs with its owner's rights (security definer) passes every policy, so who may run it is all that guards it from outside.
	for (const f of await rows<{ f: string; schema: string; oid: number; owners: boolean }>(`select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as f, n.nspname as schema, p.oid, p.prosecdef as owners from pg_proc p join pg_namespace n on n.oid = p.pronamespace where ${ours} order by 1`))
		for (const who of VISITORS) if (!(await rows<{ has: boolean }>(`select has_function_privilege('${who}', ${f.oid}, 'execute') as has`))[0].has)
			made.push({ kind: f.owners ? 'function, owner’s rights' : 'function', sql: `${door(f.schema, who)}grant execute on function ${f.f} to ${who}` });
	return made;
}
