-- O que só existe no Supabase (o PGlite dos testes não aplica): Vault, pg_cron, pg_net e o trigger em auth.users.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Segredos da Pluggy e da Binance no Vault, um por dono: nome = kind || ':' || owner. O gestor também grava.
-- Dentro do q das RPCs o yield_can_access é sempre falso, então as três recusam ali.
create function public.yield_secret_name(owner uuid, kind text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if kind is null or kind not in ('pluggy', 'binance') then
    raise exception 'segredo desconhecido: %', kind using errcode = '22023';
  end if;
  return kind || ':' || owner;
end $$;

create function public.yield_set_secret(owner uuid, kind text, value text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n text := public.yield_secret_name(owner, kind);
  sid uuid;
begin
  if not public.yield_can_access(owner) then
    raise exception 'sem acesso aos dados de %', owner using errcode = '42501';
  end if;
  select id into sid from vault.secrets where name = n;
  if sid is null then
    perform vault.create_secret(value, n);
  else
    perform vault.update_secret(sid, value);
  end if;
end $$;

create function public.yield_clear_secret(owner uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare n text := public.yield_secret_name(owner, kind);
begin
  if not public.yield_can_access(owner) then
    raise exception 'sem acesso aos dados de %', owner using errcode = '42501';
  end if;
  delete from vault.secrets where name = n;
end $$;

create function public.yield_has_secret(owner uuid, kind text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare n text := public.yield_secret_name(owner, kind);
begin
  if not public.yield_can_access(owner) then
    raise exception 'sem acesso aos dados de %', owner using errcode = '42501';
  end if;
  return exists (select 1 from vault.secrets where name = n);
end $$;

revoke execute on function public.yield_set_secret, public.yield_clear_secret, public.yield_has_secret from public, anon;
grant execute on function public.yield_set_secret, public.yield_clear_secret, public.yield_has_secret to authenticated, service_role;

-- Perfil e as 17 categorias padrão da migration 002 do SQLite, para cada conta nova.
create function public.yield_new_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));
  insert into public.categories (owner_id, id, name, counts_as_spending, builtin)
  select new.id, c.id, c.name, c.counts_as_spending, 1 from (values
    ('alimentacao', 'Alimentação', 1), ('mercado', 'Mercado', 1), ('transporte', 'Transporte', 1),
    ('moradia', 'Moradia', 1), ('contas', 'Contas', 1), ('saude', 'Saúde', 1),
    ('educacao', 'Educação', 1), ('lazer', 'Lazer', 1), ('compras', 'Compras', 1),
    ('assinaturas', 'Assinaturas', 1), ('viagem', 'Viagem', 1), ('impostos-e-taxas', 'Impostos e taxas', 1),
    ('outros', 'Outros', 1),
    ('receita', 'Receita', 0), ('transferencia', 'Transferência', 0),
    ('pagamento-de-fatura', 'Pagamento de fatura', 0), ('investimento', 'Investimento', 0)
  ) as c (id, name, counts_as_spending);
  return new;
end $$;

create trigger yield_new_profile after insert on auth.users for each row execute function public.yield_new_profile();
