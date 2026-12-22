-- Sync diária da Pluggy de todos os donos: 09:00 UTC (06:00 em Brasília), antes de abrirem o app.
-- No deploy, crie no Vault (o PGlite e o banco novo não têm):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<chave service_role, a JWT legada: a mesma SUPABASE_SERVICE_ROLE_KEY das funções>', 'service_role_key');
-- Sem eles o post sai sem URL e o pg_net só registra o erro.
-- timeout: o pg_net corta em 5 s por padrão; a função leva até ~150 s com todos os donos.
-- x-region: roda perto do banco, como o app.
select cron.schedule('pluggy-sync-diario', '0 9 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/pluggy-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-region', 'sa-east-1',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{"all": true}'::jsonb,
    timeout_milliseconds := 150000
  )
$$);
