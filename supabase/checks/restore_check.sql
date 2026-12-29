-- Is a restored copy complete? Reads only: it changes nothing.
-- Paste it into the SQL editor of the restored project, then of the live one, and compare.
-- Rows named "count" may be a little lower in the copy, because work went on after the backup.
-- Rows named "must be 0" must be 0 in both.
with tables as (
  select n.nspname, c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and (n.nspname = 'public' or (n.nspname, c.relname) in (('auth', 'users'), ('storage', 'objects')))
)
select 'count' as kind, format('%s.%s', nspname, relname) as item,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', nspname, relname), false, true, '')))[1]::text as result
from tables
union all
select 'total', 'payments, in paisa', coalesce(sum(amount_minor), 0)::text from public.payments
union all
select 'total', 'refunds, in paisa', coalesce(sum(amount_minor), 0)::text from public.refunds
union all
select 'total', 'issued invoices, in paisa', coalesce(sum(total_minor), 0)::text from public.invoices where status = 'issued'
union all
select 'must be 0', 'tables without row level security', count(*)::text from tables where nspname = 'public' and not relrowsecurity
union all
select 'must be 0', 'tables or functions open to visitors', (
  (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') and has_table_privilege('anon', c.oid, 'select,insert,update,delete'))
  + (select count(*) from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')))::text
union all
select 'must be 0', 'patients whose balance does not add up', count(*)::text from (
  select x.clinic_id, x.patient_id from (
    select clinic_id, patient_id, amount_minor from public.financial_transactions
    union all select clinic_id, patient_id, -total_minor from public.invoices where status = 'issued'
    union all select clinic_id, patient_id, amount_minor from public.payments
    union all select clinic_id, patient_id, -amount_minor from public.refunds
  ) x group by x.clinic_id, x.patient_id having sum(x.amount_minor) <> 0) y
union all
select 'must be 0', 'signed notes without a signed version', count(*)::text from public.clinical_notes n
  where n.signed_at is not null and not exists (select 1 from public.clinical_note_versions v where v.clinic_id = n.clinic_id and v.consultation_id = n.consultation_id)
union all
select 'must be 0', 'clinics without an owner', count(*)::text from public.clinics c
  where not exists (select 1 from public.clinic_members m join public.roles r on r.id = m.role_id where m.clinic_id = c.id and m.status = 'active' and r.key = 'clinic_owner')
union all
select 'must be 0', 'staff without an account', count(*)::text from public.clinic_members m where not exists (select 1 from auth.users u where u.id = m.user_id)
order by 1, 2;
