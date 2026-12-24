-- Reimportar nunca duplica: o banco recusa a mesma nota de origem (B3, leilão, Pluggy) e a mesma linha dentro de uma nota,
-- mesmo que o app deixe passar. Proventos, eventos, renda fixa e transações já tinham unique (owner_id, source_key).
alter table public.notes add constraint notes_source_key_unique unique (owner_id, source_key);
alter table public.trades add constraint trades_note_seq_unique unique (owner_id, note_id, seq);
