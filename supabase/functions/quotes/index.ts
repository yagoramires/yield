import { asUser } from '../_shared/http.ts'
import { quotesHandler } from './handler.ts'

Deno.serve(quotesHandler({
  signedIn: async jwt => !!(await asUser(jwt).auth.getUser(jwt)).data.user,
  fetch,
}))
