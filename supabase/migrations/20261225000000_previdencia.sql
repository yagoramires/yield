-- Previdência (PGBL/VGBL) como classe própria nos ativos cadastrados à mão. Só amplia a lista aceita.
alter table public.manual_assets drop constraint manual_assets_asset_class_check;
alter table public.manual_assets add constraint manual_assets_asset_class_check
  check (asset_class in ('renda_fixa', 'previdencia', 'cripto', 'dolar', 'exterior', 'outro'));
