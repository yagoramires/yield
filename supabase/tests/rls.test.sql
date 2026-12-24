-- RLS por dono e gestor. G = gestor, M = pessoa acompanhada, X = estranho.
-- "Servidor para U" = Edge Function: conecta como postgres e grava claims {"role":"service_role","sub":U}.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gestor@yield.test', '{"name":"Gestor"}'),
  ('22222222-2222-2222-2222-222222222222', 'mae@yield.test', '{}'),
  ('33333333-3333-3333-3333-333333333333', 'estranho@yield.test', '{}');

select results_eq(
  $$select name from profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') order by name$$,
  $$values ('Gestor'), ('mae')$$,
  'profile_on_signup');
select is(
  (select count(*) from categories where owner_id = '22222222-2222-2222-2222-222222222222' and builtin = 1),
  17::bigint, 'builtin_categories_seeded');
select yield_seed_categories('22222222-2222-2222-2222-222222222222');
select is(
  (select count(*) from categories where owner_id = '22222222-2222-2222-2222-222222222222'),
  17::bigint, 'seed_categories_idempotent');

insert into categories (owner_id, id, name, counts_as_spending, builtin) values
  ('22222222-2222-2222-2222-222222222222', 'segredo', 'Segredo da M', 1, 0);
insert into links (user_id, gestor_id, status) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'active');

-- navegador (authenticated) como M
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', 'permission denied for function yield_select', 'browser_cannot_yield_select');
select throws_ok(
  $$select yield_execute('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', 'permission denied for function yield_execute', 'browser_cannot_yield_execute');
select throws_ok(
  $$select yield_enter('22222222-2222-2222-2222-222222222222')$$,
  '42501', 'permission denied for function yield_enter', 'yield_enter_not_callable');
select is((select count(*) from categories), 0::bigint, 'direct_rest_blind');
select set_config('yield.owner', '22222222-2222-2222-2222-222222222222', true);
select is((select count(*) from categories), 0::bigint, 'direct_guc_ignored');
select throws_ok('create temp table t (a int)', '42501', null, 'browser_no_temp_tables');
select throws_ok(
  $$insert into links (user_id, gestor_id, status) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'active')$$,
  '42501', null, 'links_insert_only_service_role');
select throws_ok(
  $$update profiles set is_gestor = true where id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'user_cannot_set_is_gestor');

-- servidor para M
reset role;
select set_config('request.jwt.claims', '{"role":"service_role","sub":"22222222-2222-2222-2222-222222222222"}', true);

select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select count(*) n from categories'),
  '[{"n": 18}]'::jsonb,
  'owner_reads_own');
select throws_ok(
  $$select yield_execute('22222222-2222-2222-2222-222222222222', 'create table z (a int)')$$,
  '42501', null, 'no_ddl');
select throws_ok(
  $$select yield_execute('22222222-2222-2222-2222-222222222222', 'create temp table categories (id text)')$$,
  '42501', null, 'no_temp_table_in_q');
-- truncate ignora o RLS: apagaria a tabela de todos os donos
select throws_ok(
  $$select yield_execute('22222222-2222-2222-2222-222222222222', 'truncate categories cascade')$$,
  '42501', null, 'no_truncate');
-- maintain (PG17) daria cluster/reindex; lock exclusivo continua possível por update/delete (o q é código do servidor)
select ok(not has_table_privilege('yield_runner', 'public.categories', 'MAINTAIN'), 'no_maintain');
select is(
  yield_execute('22222222-2222-2222-2222-222222222222',
    $$insert into category_rules (id, pattern, category_id, updated_by) values ('r1', 'UBER', 'transporte', '33333333-3333-3333-3333-333333333333')$$),
  1, 'owner_inserts');
select is(
  yield_select('22222222-2222-2222-2222-222222222222', $$select updated_by from category_rules where id = 'r1'$$),
  '[{"updated_by": "22222222-2222-2222-2222-222222222222"}]'::jsonb,
  'updated_by_not_forgeable_on_insert');
-- vários comandos no q são aceitos; o row_count é o do último
select is(
  yield_execute('22222222-2222-2222-2222-222222222222',
    $$insert into category_rules (id, pattern, category_id) values ('r0', 'X', 'outros'); delete from category_rules where id = 'r0'$$),
  1, 'own_multi_statement_dml');
select is(
  yield_execute('22222222-2222-2222-2222-222222222222', $$insert into meta (key, value) values ('gastos.titular', '[]')$$),
  1, 'meta_per_owner');

-- tabela temporária do chamador com nome de tabela de dados não sombreia (search_path public, pg_temp)
create temp table categories (id text);
insert into categories values ('falsa');
select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select count(*) n from categories'),
  '[{"n": 18}]'::jsonb,
  'temp_table_does_not_shadow');
drop table pg_temp.categories;

-- servidor para G
select set_config('request.jwt.claims', '{"role":"service_role","sub":"11111111-1111-1111-1111-111111111111"}', true);

select is(
  yield_execute('22222222-2222-2222-2222-222222222222', $$insert into category_rules (id, pattern, category_id) values ('r2', 'IFOOD', 'outros')$$),
  1, 'gestor_inserts');
select is(
  yield_select('22222222-2222-2222-2222-222222222222', $$select owner_id, updated_by from category_rules where id = 'r2'$$),
  '[{"owner_id": "22222222-2222-2222-2222-222222222222", "updated_by": "11111111-1111-1111-1111-111111111111"}]'::jsonb,
  'insert_as_gestor_lands_on_owner');
select yield_execute('22222222-2222-2222-2222-222222222222', $$update category_rules set pattern = 'UBER*' where id = 'r1'$$);
select is(
  yield_select('22222222-2222-2222-2222-222222222222', $$select updated_by from category_rules where id = 'r1'$$),
  '[{"updated_by": "11111111-1111-1111-1111-111111111111"}]'::jsonb,
  'update_as_gestor_stamps_updated_by');
select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select (select count(*) from links) l, (select count(*) from profiles) p'),
  '[{"l": 0, "p": 0}]'::jsonb,
  'ctx_hides_links_profiles');
select is(
  yield_execute('22222222-2222-2222-2222-222222222222', 'delete from links where true'),
  0, 'ctx_cannot_touch_links');

-- navegador como G: segredos
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select yield_set_secret('22222222-2222-2222-2222-222222222222', 'pluggy', 'segredo');
select ok(yield_has_secret('22222222-2222-2222-2222-222222222222', 'pluggy'), 'gestor_sets_secret');
select throws_ok(
  $$select yield_set_secret('22222222-2222-2222-2222-222222222222', 'outro', 'x')$$,
  '22023', null, 'secret_kind_checked');

-- navegador como X, com os GUCs legados request.jwt.claim.* de sessão plantados como M / service_role
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select set_config('request.jwt.claim.role', 'service_role', false);
select is((select count(*) from links), 0::bigint, 'legacy_claim_ignored_by_policies');
select throws_ok(
  $$select yield_has_secret('22222222-2222-2222-2222-222222222222', 'pluggy')$$,
  '42501', null, 'legacy_claim_ignored_by_secrets');
select set_config('request.jwt.claim.sub', '', false);
select set_config('request.jwt.claim.role', '', false);

-- servidor para X: ataques de dentro do q continuam presos ao owner pedido
reset role;
select set_config('request.jwt.claims', '{"role":"service_role","sub":"33333333-3333-3333-3333-333333333333"}', true);

select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'stranger_denied');

select is(
  yield_select('33333333-3333-3333-3333-333333333333', $q$
    select (select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"service_role"}', true)) a,
           (select set_config('yield.owner', '22222222-2222-2222-2222-222222222222', true)) b,
           (select count(*) from categories where id = 'segredo') n
  $q$) -> 0 ->> 'n',
  '0', 'forged_claims_read_denied');
select set_config('request.jwt.claims', '{"role":"service_role","sub":"33333333-3333-3333-3333-333333333333"}', true);

select throws_ok(
  $q$select yield_execute('33333333-3333-3333-3333-333333333333', $$
    select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
    insert into categories (owner_id, id, name, counts_as_spending, builtin) values ('22222222-2222-2222-2222-222222222222', 'x', 'X', 1, 0)
  $$)$q$,
  '42501', 'new row violates row-level security policy for table "categories"', 'forged_claims_write_denied');

select is(
  yield_execute('33333333-3333-3333-3333-333333333333', $q$
    select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
    select set_config('yield.owner', '22222222-2222-2222-2222-222222222222', true);
    update categories set icon = 'pwned' where true
  $q$),
  17, 'forged_update_hits_only_own');
select set_config('request.jwt.claims', '{"role":"service_role","sub":"33333333-3333-3333-3333-333333333333"}', true);

select throws_ok(
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'set local role service_role')$$,
  '42501', 'cannot set parameter "role" within security-definer function', 'set_role_refused');
select throws_ok(
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'select set_config(''role'', ''postgres'', true)')$$,
  '42501', 'cannot set parameter "role" within security-definer function', 'set_config_role_refused');
select throws_ok(
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'select 1; set local role service_role; update categories set name = ''p'' where true')$$,
  '42501', 'cannot set parameter "role" within security-definer function', 'multi_statement_set_role_refused');
select throws_ok(
  $q$select yield_select('33333333-3333-3333-3333-333333333333', $$
    select (select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true)) a,
           public.yield_select('22222222-2222-2222-2222-222222222222', 'select count(*) from categories') b
  $$)$q$,
  '42501', 'yield_select / yield_execute não podem ser aninhados', 'nested_refused');
select throws_ok(
  $q$select yield_execute('33333333-3333-3333-3333-333333333333', $$
    select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"service_role"}', true);
    select yield_set_secret('22222222-2222-2222-2222-222222222222', 'pluggy', 'do-x')
  $$)$q$,
  '42501', 'sem acesso aos dados de 22222222-2222-2222-2222-222222222222', 'secret_in_ctx_refused');

-- o dono da função (yield_runner) pode voltá-la para invoker de dentro do q: a próxima chamada falha fechado
select yield_execute('33333333-3333-3333-3333-333333333333', 'alter function public.yield_execute(uuid, text) security invoker');
select throws_ok(
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'select 1')$$,
  '42501', 'yield_execute fora do papel yield_runner', 'tampered_function_fails_closed');
alter function public.yield_execute(uuid, text) security definer;

-- vínculo pendente: o servidor para G é recusado; o gestor não se ativa sozinho, a pessoa aceita
update links set status = 'pending';
select set_config('request.jwt.claims', '{"role":"service_role","sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'pending_link_denied');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
-- a tela de Acompanhamento mostra o nome do outro lado já no convite pendente
select results_eq('select name from profiles order by name', $$values ('Gestor'), ('mae')$$, 'pending_link_gestor_sees_name');
update links set status = 'active' where user_id = '22222222-2222-2222-2222-222222222222';
select is((select status from links), 'pending', 'gestor_cannot_self_activate');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select results_eq('select name from profiles order by name', $$values ('Gestor'), ('mae')$$, 'pending_link_user_sees_name');
update links set status = 'active' where user_id = '22222222-2222-2222-2222-222222222222';
select is((select status from links), 'active', 'user_accepts_own_link');

delete from links where user_id = '22222222-2222-2222-2222-222222222222';
reset role;
select set_config('request.jwt.claims', '{"role":"service_role","sub":"11111111-1111-1111-1111-111111111111"}', true);
select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'unlinked_gestor_denied');

-- service_role sem sub (cron, importação): restrito ao owner pedido; o update forjado de X não chegou na M
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select count(*) n, count(*) filter (where icon = ''pwned'') p from categories'),
  '[{"n": 18, "p": 0}]'::jsonb,
  'service_role_scoped_to_owner');

reset role;
insert into links (user_id, gestor_id, status) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'active');
select throws_ok(
  $$insert into links (user_id, gestor_id, status) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'pending')$$,
  '23505', null, 'one_gestor_per_user');

-- apagar a conta: auth.users(M) leva junto tudo de M (todas as tabelas com owner_id, perfil e vínculos)
reset role;
select ok(
  (select count(*) from categories where owner_id = '22222222-2222-2222-2222-222222222222') > 0
  and exists (select 1 from profiles where id = '22222222-2222-2222-2222-222222222222')
  and exists (select 1 from links where user_id = '22222222-2222-2222-2222-222222222222'),
  'delete_cascades_setup');
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select is(
  (select coalesce(sum((xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I where owner_id = %L', table_name, '22222222-2222-2222-2222-222222222222'), false, true, '')))[1]::text::int), 0)
     from (select distinct table_name from information_schema.columns where table_schema = 'public' and column_name = 'owner_id') t)
  + (select count(*) from profiles where id = '22222222-2222-2222-2222-222222222222')
  + (select count(*) from links where user_id = '22222222-2222-2222-2222-222222222222' or gestor_id = '22222222-2222-2222-2222-222222222222'),
  0::bigint, 'delete_cascades');
select is((select count(*) from profiles where id = '11111111-1111-1111-1111-111111111111'), 1::bigint, 'delete_keeps_others');

select * from finish();
rollback;
