import type { ClassKey } from '../pages/carteira/build.ts'

/** Modelos prontos de metas por classe, em %. */
export const PERFIS: { id: 'conservador' | 'moderado' | 'arrojado'; nome: string; descricao: string; metas: Partial<Record<ClassKey, number>> }[] = [
  { id: 'conservador', nome: 'Conservador', descricao: 'Prioriza preservar o patrimônio, com a maior parte em renda fixa.', metas: { renda_fixa: 70, FII: 15, Ação: 10, exterior: 5 } },
  { id: 'moderado', nome: 'Moderado', descricao: 'Equilibra segurança e crescimento entre renda fixa e renda variável.', metas: { renda_fixa: 40, FII: 20, Ação: 25, exterior: 10, cripto: 5 } },
  { id: 'arrojado', nome: 'Arrojado', descricao: 'Busca crescimento no longo prazo e aceita oscilar mais.', metas: { renda_fixa: 15, FII: 20, Ação: 40, exterior: 20, cripto: 5 } },
]
