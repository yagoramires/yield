// Paleta dos itens do app em torno do verde (#c6ff3d); fundos e cinzas ficam os neutros do tema (index.css).

/** Oito matizes num tom claro, para ícones e marcadores pequenos; é este hexadecimal que vai para o banco. */
export const TINT = {
  verde: '#aed37d', azul: '#83cbff', coral: '#ffa598', violeta: '#d0b2ff', areia: '#e3be80', turquesa: '#50ddd5', ambar: '#f4b768', rosa: '#ffa3cf', cinza: '#9a9da6' /* o cinza neutro do tema */,
} as const

const LETRAS = [TINT.verde, TINT.azul, TINT.coral, TINT.violeta, TINT.areia, TINT.turquesa, TINT.ambar, TINT.rosa]
/** Cor fixa para um nome (a mesma pessoa, loja ou ativo sempre sai igual). */
export const tintOf = (name: string): string => LETRAS[[...name.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % LETRAS.length]

// o verde da entrada de dinheiro e o aviso de "sem categoria": fora do seletor de cor
export const RECEITA = '#c6ff3d', SEM_CATEGORIA = '#fbc959'
const TOM: Record<string, string> = { ...Object.fromEntries(Object.entries(TINT).map(([nome, hex]) => [hex, nome])), [RECEITA]: 'verde', [SEM_CATEGORIA]: 'areia' }
/** A cor salva no tom do tema atual (--tom-*, em index.css). Só para desenhar: grave e compare sempre o hexadecimal. */
export const tom = (color: string): string => (TOM[color] ? `var(--tom-${TOM[color]}, ${color})` : color)

/** Cor de um ícone, avatar ou barra: as classes text-ico, bg-ico-soft e bg-ico-bar tiram dela o traço, o fundo e a barra de cada tema. */
export const ico = (color: string) => ({ '--ico': tom(color) }) as import('react').CSSProperties
