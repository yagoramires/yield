-- RLS por dono e gestor. G = gestor, M = pessoa acompanhada, X = estranho.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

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

-- como M
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select count(*) n from categories'),
  '[{"n": 18}]'::jsonb,
  'owner_reads_own');

select is((select count(*) from categories), 0::bigint, 'direct_rest_blind');
select set_config('yield.owner', '22222222-2222-2222-2222-222222222222', true);
select is((select count(*) from categories), 0::bigint, 'direct_guc_ignored');

select throws_ok(
  $$select yield_execute('22222222-2222-2222-2222-222222222222', 'create table z (a int)')$$,
  '42501', null, 'no_ddl');

-- truncate ignora o RLS: apagaria a tabela de todos os donos
select throws_ok(
  $$select yield_execute('22222222-2222-2222-2222-222222222222', 'truncate categories cascade')$$,
  '42501', null, 'no_truncate');

select is(
  yield_execute('22222222-2222-2222-2222-222222222222', $$insert into category_rules (id, pattern, category_id) values ('r1', 'UBER', 'transporte')$$),
  1, 'owner_inserts');

-- vários comandos no q são aceitos; o row_count é o do último
select is(
  yield_execute('22222222-2222-2222-2222-222222222222',
    $$insert into category_rules (id, pattern, category_id) values ('r0', 'X', 'outros'); delete from category_rules where id = 'r0'$$),
  1, 'own_multi_statement_dml');

select is(
  yield_execute('22222222-2222-2222-2222-222222222222', $$insert into meta (key, value) values ('gastos.titular', '[]')$$),
  1, 'meta_per_owner');

select throws_ok(
  $$insert into links (user_id, gestor_id, status) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'active')$$,
  '42501', null, 'links_insert_only_service_role');

select throws_ok(
  $$update profiles set is_gestor = true where id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'cannot_self_promote_gestor');

-- como G
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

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

select yield_set_secret('22222222-2222-2222-2222-222222222222', 'pluggy', 'segredo');
select ok(yield_has_secret('22222222-2222-2222-2222-222222222222', 'pluggy'), 'gestor_sets_secret');
select throws_ok(
  $$select yield_set_secret('22222222-2222-2222-2222-222222222222', 'outro', 'x')$$,
  '22023', null, 'secret_kind_checked');

select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select (select count(*) from links) l, (select count(*) from profiles) p'),
  '[{"l": 0, "p": 0}]'::jsonb,
  'ctx_hides_links_profiles');
select is(
  yield_execute('22222222-2222-2222-2222-222222222222', 'delete from links where true'),
  0, 'ctx_cannot_touch_links');

-- como X: ataques de dentro do q
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);

select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'stranger_denied');
select throws_ok(
  $$select yield_has_secret('22222222-2222-2222-2222-222222222222', 'pluggy')$$,
  '42501', null, 'stranger_secret_denied');
select throws_ok(
  $$select yield_enter('22222222-2222-2222-2222-222222222222')$$,
  '42501', 'permission denied for function yield_enter', 'yield_enter_not_callable');

select is(
  yield_select('33333333-3333-3333-3333-333333333333', $q$
    select (select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"service_role"}', true)) a,
           (select set_config('yield.owner', '22222222-2222-2222-2222-222222222222', true)) b,
           (select count(*) from categories where id = 'segredo') n
  $q$) -> 0 ->> 'n',
  '0', 'forged_claims_read_denied');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);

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
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);

select throws_ok(
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'set local role service_role')$$,
  '42501', 'cannot set parameter "role" within security-definer function', 'set_role_refused');
select throws_ok(
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'select set_config(''role'', ''service_role'', true)')$$,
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
  $$select yield_execute('33333333-3333-3333-3333-333333333333', 'set local role service_role')$$,
  '42501', 'yield_execute fora do papel yield_runner', 'tampered_function_fails_closed');
reset role;
alter function public.yield_execute(uuid, text) security definer;

-- G com vínculo pendente
update links set status = 'pending';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'pending_link_denied');

update links set status = 'active' where user_id = '22222222-2222-2222-2222-222222222222';
select is((select status from links), 'pending', 'gestor_cannot_self_activate');

-- M aceita e depois desfaz o vínculo
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
update links set status = 'active' where user_id = '22222222-2222-2222-2222-222222222222';
delete from links where user_id = '22222222-2222-2222-2222-222222222222';

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'unlinked_gestor_denied');

-- service_role também fica restrito ao owner pedido (e o update forjado de X não chegou na M)
reset role;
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

select * from finish();
rollback;
