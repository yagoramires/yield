-- Orçamento automático (a 023 do app de mesa): o plano do mês se monta sozinho e aqui ficam só os ajustes da pessoa. Só aditiva.

-- Como a categoria entra no plano do mês: 'fixo' | 'variavel' | 'guardado' | 'fora'. null = inferir (planKindOf em domain/categoriaPlano).
alter table public.categories add column plan_kind text check (plan_kind in ('fixo', 'variavel', 'guardado', 'fora'));

-- Ajuste numa linha do plano. Vale de from_month em diante, ou só nele (only_month = 1); o mais recente até o mês ganha.
create table public.budget_overrides (
  key text not null,
  from_month text not null,
  only_month bigint not null default 0,
  removed bigint not null default 0,
  amount_cents bigint,
  name text,
  category_id text,
  bloco text, -- 'entrada' | 'fixo' | 'variavel' | 'guardado'
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, key, from_month, only_month)
);

-- Objetivo do guardado: quanto quer juntar no total.
create table public.savings_goals (
  category_id text not null,
  target_cents bigint,
  owner_id uuid not null default public.yield_owner() references auth.users on delete cascade,
  updated_by uuid default public.yield_uid(),
  primary key (owner_id, category_id),
  foreign key (owner_id, category_id) references public.categories (owner_id, id) on delete cascade
);

-- O loop de policy/trigger e os revokes do schema valem só para as tabelas de lá: repete aqui.
do $$
declare t text;
begin
  foreach t in array array['budget_overrides', 'savings_goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy yield_dono on public.%I using (owner_id = (select public.yield_owner())) with check (owner_id = (select public.yield_owner()))', t);
    execute format('create trigger yield_updated_by before insert or update on public.%I for each row execute function public.yield_stamp_updated_by()', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, trigger, references, maintain on public.%I from authenticated', t);
  end loop;
end $$;
