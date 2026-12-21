-- RLS por dono e gestor. G = gestor, M = pessoa acompanhada, X = estranho.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gestor@yield.test', '{"name":"Gestor"}'),
  ('22222222-2222-2222-2222-222222222222', 'mae@yield.test', '{}'),
  ('33333333-3333-3333-3333-333333333333', 'estranho@yield.test', '{}');

select results_eq(
  $$select name from profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') order by name$$,
  $$values ('Gestor'), ('mae')$$,
  'profile_on_signup');

insert into categories (owner_id, id, name, counts_as_spending, builtin) values
  ('22222222-2222-2222-2222-222222222222', 'transporte', 'Transporte', 1, 1),
  ('22222222-2222-2222-2222-222222222222', 'outros', 'Outros', 1, 1),
  ('11111111-1111-1111-1111-111111111111', 'outros', 'Outros', 1, 1);
insert into links (user_id, gestor_id, status) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'active');

-- como M
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  yield_select('22222222-2222-2222-2222-222222222222', 'select count(*) n from categories'),
  '[{"n": 2}]'::jsonb,
  'owner_reads_own');

-- fora do yield_select o yield.owner volta a '' (fim de transação no PostgREST)
select set_config('yield.owner', '', true);
select is((select count(*) from categories), 0::bigint, 'direct_rest_blind');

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

reset role;
update links set status = 'pending';
set local role authenticated;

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

-- como X
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select throws_ok(
  $$select yield_select('22222222-2222-2222-2222-222222222222', 'select 1')$$,
  '42501', null, 'stranger_denied');
select throws_ok(
  $$select yield_has_secret('22222222-2222-2222-2222-222222222222', 'pluggy')$$,
  '42501', null, 'stranger_secret_denied');

reset role;
insert into links (user_id, gestor_id, status) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'active');
select throws_ok(
  $$insert into links (user_id, gestor_id, status) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'pending')$$,
  '23505', null, 'one_gestor_per_user');

select * from finish();
rollback;
