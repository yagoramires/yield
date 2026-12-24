// Resposta HTTP que veio por outro caminho (a Edge Function `binance` manda o status, o corpo e o Retry-After da Binance).
export interface HttpReply { status: number; body: string; retryAfter: string | null }

/** No formato do fetch, para os clientes tratarem igual. */
export function toResponse(r: HttpReply): Response {
  const noBody = r.status === 204 || r.status === 205 || r.status === 304
  return new Response(noBody ? null : r.body, { status: r.status, headers: r.retryAfter ? { 'Retry-After': r.retryAfter } : {} })
}
