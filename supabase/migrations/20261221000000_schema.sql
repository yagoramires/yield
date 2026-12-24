-- Estado final das 22 migrations do SQLite (sem ai_insights), com dono por linha.
-- Os repos não falam de owner_id: o default yield_owner() e o RLS sobre ele escopam tudo.
-- Nomes de coluna iguais aos do SQLite; booleanos continuam 0/1.

-- O q das RPCs roda como yield_runner (definer): dentro de função definer o Postgres recusa SET ROLE,
-- que senão iria a service_role (o authenticator do PostgREST é membro dele). Herda os grants de authenticated.
create role yield_runner nologin;
grant authenticated to yield_runner;
grant yield_runner to postgres;

-- Identidade da chamada, gravada na entrada da RPC antes de rodar o q. O q pode forjar request.jwt.claims e
-- qualquer GUC com set_config, mas não escreve aqui (sem grant); por isso o RLS lê esta tabela e não as claims.
create unlogged table public.yield_ctx (
  xid xid8 primary key,
  owner uuid not null,
  uid uuid,
  token uuid not null
);
alter table public.yield_ctx enable row level security;
revoke all on public.yield_ctx from anon, authenticated, service_role;

-- _if_assigned: fora das RPCs não gasta xid (leitura direta pela REST)
create function public.yield_in_ctx() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.yield_ctx where xid = pg_current_xact_id_if_assigned())
$$;

create function public.yield_owner() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select owner from public.yield_ctx where xid = pg_current_xact_id_if_assigned()
$$;

create function public.yield_uid() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select uid from public.yield_ctx where xid = pg_current_xact_id_if_assigned()
$$;

-- Identidade só de request.jwt.claims, que o PostgREST e a Edge Function gravam a cada transação. auth.uid() e
-- auth.role() leem antes os GUCs legados request.jwt.claim.*, que um set_config de sessão deixa na conexão do pool.
create function public.yield_jwt_uid() returns uuid
language sql stable set search_path = '' as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

create function public.yield_jwt_role() returns text
language sql stable set search_path = '' as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
$$;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  mode text not null default 'simples' check (mode in ('simples', 'avancado')),
  is_gestor boolean not null default false
);

-- pk em user_id: um gestor por pessoa
create table public.links (
  user_id uuid primary key references auth.users on delete cascade,
  gestor_id uuid not null references auth.users on delete cascade,
  status text not null check (status in ('pending', 'active')),
  created_at timestamptz default now()
);
create index links_gestor on public.links (gestor_id);

-- definer: o RLS de links não pode esconder do gestor o vínculo que dá o acesso.
-- Com sub, vale o sub (a Edge Function manda o uid de quem chamou, mesmo como service_role); sem sub, só o service_role
-- (cron, importação). Dentro do q as claims podem estar forjadas: ali ninguém tem acesso a nada além do dono da chamada.
create function public.yield_can_access(o uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(not public.yield_in_ctx() and case
    when public.yield_jwt_uid() is not null then o = public.yield_jwt_uid() or exists (
      select 1 from public.links l where l.gestor_id = public.yield_jwt_uid() and l.user_id = o and l.status = 'active')
    else public.yield_jwt_role() = 'service_role'
  end, false)
$$;

create table public.meta (
  key text not null,
  value text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, key)
);

-- Dados. owner_id e updated_by no fim para não mexer na ordem das colunas de cada tabela.

create table public.notes (
  id text not null,
  number text not null,
  broker text not null,
  trade_date text not null,
  settle_date text not null,
  source text not null check (source in ('manual', 'pdf', 'planilha', 'sem_nota')),
  source_key text,
  label text,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, broker, number, trade_date)
);

create table public.trades (
  id text not null,
  note_id text not null,
  seq bigint not null,
  side text not null check (side in ('C', 'V')),
  asset_type text not null check (asset_type in ('Ação', 'FII', 'ETF', 'BDR', 'ETF RF')),
  ticker text not null,
  qty double precision not null, -- leilão de fração vende 0,9 cota
  price_cents bigint not null,
  fees_cents bigint not null,
  irrf_cents bigint not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  row_seq bigint generated always as identity, -- ordem de criação, o rowid do SQLite (seq já é a ordem na nota)
  primary key (owner_id, id),
  foreign key (owner_id, note_id) references public.notes (owner_id, id) on delete cascade
);
create index trades_note on public.trades (owner_id, note_id);

create table public.corporate_events (
  id text not null,
  kind text not null check (kind in ('bonificacao', 'desdobramento', 'grupamento', 'mudanca_ticker')),
  ticker text not null,
  new_ticker text,
  date text not null,
  qty_delta double precision, -- bonificação credita fração
  unit_cost_cents bigint,
  source_key text,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key)
);

create table public.dividends (
  id text not null,
  ticker text not null,
  kind text not null check (kind in ('Dividendo', 'JCP', 'Rendimento')),
  pay_date text not null,
  amount_cents bigint not null,
  broker text,
  source text not null check (source in ('b3', 'planilha', 'manual')),
  source_key text,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key)
);

create table public.darf_payments (
  month text not null,
  paid_at text not null,
  principal_cents bigint not null,
  total_paid_cents bigint not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, month)
);

create table public.quotes (
  symbol text not null,
  price_cents bigint not null,
  fetched_at text not null,
  source text not null check (source in ('yahoo', 'manual')),
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, symbol)
);

create table public.manual_assets (
  id text not null,
  name text not null,
  asset_class text not null check (asset_class in ('renda_fixa', 'cripto', 'dolar', 'exterior', 'outro')),
  quote_symbol text,
  quantity double precision,
  value_cents bigint,
  updated_at text not null,
  source_key text,
  currency text not null default 'BRL' check (currency in ('BRL', 'USD')),
  cost_cents bigint,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key)
);

create table public.ticker_aliases (
  spec text not null,
  ticker text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, spec)
);

create table public.accounts (
  id text not null,
  source text not null check (source in ('pluggy', 'arquivo')),
  external_id text not null,
  institution text not null,
  name text not null,
  kind text not null check (kind in ('conta', 'cartao')),
  number text,
  item_id text,
  last_sync_at text,
  balance_cents bigint,
  balance_at text,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, external_id)
);

create table public.transactions (
  id text not null,
  account_id text not null,
  date text not null,
  description text not null,
  amount_cents bigint not null,
  pending bigint not null,
  installment text,
  operation_type text,
  fingerprint text not null,
  source_key text not null,
  pluggy_category text,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key),
  foreign key (owner_id, account_id) references public.accounts (owner_id, id) on delete cascade
);
create index transactions_account_date on public.transactions (owner_id, account_id, date);

create table public.categories (
  id text not null,
  name text not null,
  counts_as_spending bigint not null,
  builtin bigint not null,
  icon text,
  color text,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  row_seq bigint generated always as identity, -- ordem de criação, o rowid do SQLite
  primary key (owner_id, id),
  unique (owner_id, name)
);

-- As 17 categorias padrão da migration 002 do SQLite. Chamada pelo trigger de conta nova (platform) e pelo PGlite dos testes.
create function public.yield_seed_categories(o uuid) returns void
language sql set search_path = '' as $$
  insert into public.categories (owner_id, id, name, counts_as_spending, builtin)
  select o, c.id, c.name, c.counts_as_spending, 1 from (values
    ('alimentacao', 'Alimentação', 1), ('mercado', 'Mercado', 1), ('transporte', 'Transporte', 1),
    ('moradia', 'Moradia', 1), ('contas', 'Contas', 1), ('saude', 'Saúde', 1),
    ('educacao', 'Educação', 1), ('lazer', 'Lazer', 1), ('compras', 'Compras', 1),
    ('assinaturas', 'Assinaturas', 1), ('viagem', 'Viagem', 1), ('impostos-e-taxas', 'Impostos e taxas', 1),
    ('outros', 'Outros', 1),
    ('receita', 'Receita', 0), ('transferencia', 'Transferência', 0),
    ('pagamento-de-fatura', 'Pagamento de fatura', 0), ('investimento', 'Investimento', 0)
  ) as c (id, name, counts_as_spending)
  on conflict do nothing
$$;
revoke execute on function public.yield_seed_categories from public, anon, authenticated;

create table public.category_rules (
  id text not null,
  pattern text not null,
  category_id text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, pattern),
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete cascade
);

create table public.category_overrides (
  fingerprint text not null,
  category_id text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, fingerprint),
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete cascade
);

create table public.subscription_dismissals (
  merchant_key text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, merchant_key)
);

create table public.pluggy_items (
  item_id text not null,
  label text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, item_id)
);

create table public.budget_months (
  month text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, month)
);

create table public.income_sources (
  id text not null,
  name text not null,
  kind text not null check (kind in ('pj', 'mei', 'clt', 'fixo')),
  gross_cents bigint,
  pro_labore_pct double precision not null,
  irpj_pct double precision not null,
  inss_pct double precision not null,
  contabilidade_cents bigint not null,
  outros_cents bigint not null,
  net_cents bigint,
  source_key text,
  dependents bigint not null default 0,
  das_cents bigint not null default 0,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key)
);

-- set null só da coluna da FK: owner_id é not null e faz parte das duas FKs compostas
create table public.budget_lines (
  id text not null,
  month text not null,
  kind text not null check (kind in ('entrada', 'saida')),
  name text not null,
  amount_cents bigint not null,
  recurring bigint not null,
  position bigint not null,
  category_id text,
  installment_current bigint,
  installment_total bigint,
  source_key text,
  source_id text,
  grupo text check (grupo in ('fixo', 'variavel', 'meta')),
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key),
  foreign key (owner_id, month) references public.budget_months (owner_id, month) on delete cascade,
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete set null (category_id),
  foreign key (owner_id, source_id) references public.income_sources (owner_id, id) on delete set null (source_id)
);
create index budget_lines_month on public.budget_lines (owner_id, month);

create table public.budget_dismissals (
  month text not null,
  key text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, month, key)
);

create table public.issuers (
  ticker text not null,
  name text not null,
  cnpj text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, ticker)
);

create table public.brokers (
  code text not null,
  name text not null,
  cnpj text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, code)
);

create table public.rf_moves (
  id text not null,
  key text not null,
  product text not null,
  date text not null,
  kind text not null check (kind in ('aplicacao', 'saida', 'juros')),
  qty double precision not null,
  value_cents bigint, -- null: a B3 não informou (ex. "VENCIMENTO" com valor 0)
  source_key text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id),
  unique (owner_id, source_key)
);
create index rf_moves_key on public.rf_moves (owner_id, key);

create table public.rf_positions (
  key text not null,
  family text not null check (family in ('tesouro', 'rf')),
  product text not null,
  issuer text,
  indexer text not null,
  maturity text,
  qty double precision not null,
  applied_cents bigint,
  value_cents bigint not null,
  as_of text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, key)
);

create table public.crypto_balances (
  asset text not null,
  qty double precision not null,
  cost_cents bigint,
  fetched_at text not null,
  cost_manual bigint not null default 0,
  cost_partial bigint not null default 0,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, asset)
);

create table public.budget_goals (
  month text not null,
  key text not null check (key = 'investir' or key = 'variaveis' or key like 'cat:%'),
  amount_cents bigint check (amount_cents is null or amount_cents > 0), -- null: sem meta deste mês em diante
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, month, key)
);

create table public.pluggy_investments (
  id text not null,
  item_id text not null,
  name text not null,
  type text not null,
  subtype text,
  balance_cents bigint not null,
  cost_cents bigint,
  fetched_at text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id)
);
create index pluggy_investments_item on public.pluggy_investments (owner_id, item_id);

create table public.possessions (
  id text not null,
  kind text not null check (kind in ('apartamento', 'casa', 'terreno', 'imovel', 'veiculo', 'outro')),
  name text not null,
  details text,
  bought_at text not null,
  cost_cents bigint not null,
  value_cents bigint,
  value_at text,
  down_payment_cents bigint,
  installment_cents bigint,
  installments_total bigint,
  first_installment text,
  debt_cents bigint,
  category_ids text not null default '[]',
  reminders text not null default '[]',
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, id)
);

create table public.quote_dividends (
  symbol text not null,
  sum_12m double precision not null,
  last_amount double precision not null,
  last_date text not null,
  fetched_at text not null,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, symbol)
);

create table public.asset_segments (
  symbol text not null,
  segment text,
  source text not null check (source in ('yahoo', 'manual')),
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, symbol)
);

-- "editado por {nome}": quem mexeu por último, inclusive o gestor (fora das RPCs fica null)
create function public.yield_stamp_updated_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := public.yield_uid();
  return new;
end $$;

do $$
declare t text;
begin
  for t in select table_name from information_schema.columns where table_schema = 'public' and column_name = 'owner_id' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy yield_dono on public.%I using (owner_id = (select public.yield_owner())) with check (owner_id = (select public.yield_owner()))', t);
    execute format('create trigger yield_updated_by before insert or update on public.%I for each row execute function public.yield_stamp_updated_by()', t);
  end loop;
end $$;

-- links e profiles só pela REST direta, com o uid do JWT; dentro do q (yield_in_ctx) somem
alter table public.links enable row level security;
create policy links_ver on public.links for select using (public.yield_jwt_uid() in (user_id, gestor_id) and not public.yield_in_ctx());
-- só a pessoa aceita; o gestor não se ativa sozinho
create policy links_aceitar on public.links for update
  using (user_id = public.yield_jwt_uid() and not public.yield_in_ctx())
  with check (user_id = public.yield_jwt_uid() and status = 'active' and not public.yield_in_ctx());
create policy links_desfazer on public.links for delete using (public.yield_jwt_uid() in (user_id, gestor_id) and not public.yield_in_ctx());
-- convite só pela Edge Function (service_role); sem policy de insert
revoke insert on public.links from authenticated, anon;
revoke update on public.links from authenticated, anon;
grant update (status) on public.links to authenticated;

alter table public.profiles enable row level security;
create policy profiles_ver on public.profiles for select using (
  not public.yield_in_ctx() and (id = public.yield_jwt_uid() or exists (
    select 1 from public.links l
    where (l.user_id = public.yield_jwt_uid() and l.gestor_id = profiles.id) or (l.gestor_id = public.yield_jwt_uid() and l.user_id = profiles.id)
  ))
);
create policy profiles_editar on public.profiles for update
  using (id = public.yield_jwt_uid() and not public.yield_in_ctx())
  with check (id = public.yield_jwt_uid() and not public.yield_in_ctx());
-- is_gestor fora do grant: quem vira gestor é decidido fora do app
revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (name, mode) on public.profiles to authenticated;

-- Entrada e saída do contexto. Checam o acesso com o JWT real (nenhum SQL do usuário rodou ainda nesta chamada).
-- Aninhar é recusado: o q de fora pode ter forjado as claims. O token impede o q de apagar o contexto.
create function public.yield_enter(owner uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare t uuid := gen_random_uuid();
begin
  if public.yield_in_ctx() then
    raise exception 'yield_select / yield_execute não podem ser aninhados' using errcode = '42501';
  end if;
  if not public.yield_can_access(owner) then
    raise exception 'sem acesso aos dados de %', owner using errcode = '42501';
  end if;
  insert into public.yield_ctx (xid, owner, uid, token) values (pg_current_xact_id(), owner, public.yield_jwt_uid(), t);
  return t;
end $$;

create function public.yield_leave(t uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from public.yield_ctx where xid = pg_current_xact_id() and token = t
$$;

-- Definer de yield_runner. Um erro no q desfaz também o insert do contexto.
-- shortcut: o q roda como dono das RPCs e pode dar DROP/ALTER nelas (DoS para todos, sem vazar dados); upgrade quando o cadastro deixar de ser só por convite: q fora do SQL (Edge Function com allowlist).
-- O dono pode, de dentro do q, voltar a função para invoker: a checagem de current_user falha fechado.
create function public.yield_select(owner uuid, q text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; t uuid;
begin
  if current_user <> 'yield_runner' then
    raise exception 'yield_select fora do papel yield_runner' using errcode = '42501';
  end if;
  t := public.yield_enter(owner);
  execute format('select coalesce(jsonb_agg(t), ''[]'') from (%s) t', q) into r;
  perform public.yield_leave(t);
  return r;
end $$;

-- q com vários comandos é aceito; row_count é o do último
create function public.yield_execute(owner uuid, q text) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer; t uuid;
begin
  if current_user <> 'yield_runner' then
    raise exception 'yield_execute fora do papel yield_runner' using errcode = '42501';
  end if;
  t := public.yield_enter(owner);
  execute q;
  get diagnostics n = row_count;
  perform public.yield_leave(t);
  return n;
end $$;

-- alter owner exige que o novo dono possa criar no schema
grant create on schema public to yield_runner;
alter function public.yield_select(uuid, text) owner to yield_runner;
alter function public.yield_execute(uuid, text) owner to yield_runner;
revoke create on schema public from yield_runner;

-- O SQL roda só no servidor (Edge Function com o código dos repos); o navegador não chama as RPCs de SQL.
-- Além disso: contexto em yield_ctx, RLS e privilégios de yield_runner/authenticated, sem DDL nem tabela temporária.
revoke create on schema public from authenticated, anon;
do $$ begin execute format('revoke temporary on database %I from public', current_database()); end $$;
revoke all on all tables in schema public from anon;
-- o default do Supabase dá "all": truncate ignora o RLS, maintain permite lock/cluster, trigger e references não têm uso
revoke truncate, trigger, references, maintain on all tables in schema public from authenticated;
-- shortcut: estes revokes e o loop de policy/trigger acima valem só para as tabelas de agora; migration que criar tabela repete os dois
revoke execute on function public.yield_select, public.yield_execute from public, anon, authenticated;
grant execute on function public.yield_select, public.yield_execute to service_role;
revoke execute on function public.yield_enter, public.yield_leave from public, anon, authenticated, service_role;
grant execute on function public.yield_enter, public.yield_leave to yield_runner;
