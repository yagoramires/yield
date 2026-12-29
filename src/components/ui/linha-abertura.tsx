const LINHA = 'M16 118L48 98L80 108L112 76L144 88L176 48L200 58L226 18'

/** Desenho da tela de abertura: a linha do gráfico se desenha subindo, com o ponto da marca na frente. Cores e movimento em index.css (`.abrindo`). */
export function LinhaAbertura() {
  return (
    <svg aria-hidden viewBox="0 0 240 150" className="abrindo w-full max-w-90">
      {[30, 62, 94, 126].map(y => <path key={y} className="abrindo-grade" d={`M8 ${y}H232`} />)}
      <path className="abrindo-area" d={`${LINHA}V134H16Z`} />
      <path className="abrindo-linha" d={LINHA} pathLength={1} />
      <circle className="abrindo-anel" cx={226} cy={18} r={8} />
      <circle className="abrindo-ponto" r={7} style={{ offsetPath: `path("${LINHA}")` }} />
    </svg>
  )
}
