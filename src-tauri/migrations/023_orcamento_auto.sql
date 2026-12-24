-- Orçamento automático: o plano do mês se monta sozinho e aqui ficam só os ajustes da pessoa. Migração só aditiva.

-- Como a categoria entra no plano do mês: 'fixo' | 'variavel' | 'guardado' | 'fora'. NULL = inferir (planKindOf em domain/categoriaPlano:
-- sub segue a categoria de cima; Investimento = guardado; outras fora dos gastos = fora; Moradia, Contas, Saúde… = fixo).
ALTER TABLE categories ADD COLUMN plan_kind TEXT;

-- Ajuste numa linha do plano. Vale de from_month em diante, ou só nele (only_month = 1); o mais recente até o mês ganha.
-- key: 'fonte:<id>', 'sub:…'/'parc:…'/'bem:…' (sugestão sem o mês), 'linha:<kind>:<nome>', 'var:<categoria>', 'guard:<categoria>', 'manual:<uuid>'.
-- removed = 1 tira a linha; sem removed e sem valor/nome/categoria volta ao automático dali em diante.
CREATE TABLE budget_overrides (
  key TEXT NOT NULL,
  from_month TEXT NOT NULL,
  only_month INTEGER NOT NULL DEFAULT 0,
  removed INTEGER NOT NULL DEFAULT 0,
  amount_cents INTEGER,
  name TEXT,
  category_id TEXT,
  bloco TEXT, -- 'entrada' | 'fixo' | 'variavel' | 'guardado'
  PRIMARY KEY (key, from_month, only_month)
);

-- Objetivo do guardado (categoria de guardado): quanto quer juntar no total. A meta do mês é uma linha do plano (guard:<categoria>).
CREATE TABLE savings_goals (
  category_id TEXT PRIMARY KEY REFERENCES categories(id) ON DELETE CASCADE,
  target_cents INTEGER
);

UPDATE meta SET value = '23' WHERE key = 'schema_version';
