-- One line for each table, rule, right and trigger, to compare a restored database with its source.
-- The order is not fixed: sort the lines before comparing.
\pset tuples_only on
\pset format unaligned
select format(
  'select %L, count(*), md5(coalesce(string_agg(r::text, chr(10) order by r::text), '''')) from %s r',
  c.oid::regclass, c.oid::regclass)
from pg_class c join pg_namespace n on n.oid = relnamespace
where relkind = 'r' and nspname in ('public', 'drizzle') order by 1 \gexec
select 'rls', oid::regclass, relrowsecurity, relforcerowsecurity, pg_get_userbyid(relowner), relacl
from pg_class where relkind in ('r', 'S') and relnamespace = 'public'::regnamespace;
select 'policy', * from pg_policies where schemaname = 'public';
select 'column', attrelid::regclass, attname, attacl from pg_attribute
where attacl is not null and attrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace);
select 'trigger', pg_get_triggerdef(oid) from pg_trigger where not tgisinternal;
select 'constraint', conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint
where connamespace = 'public'::regnamespace;
