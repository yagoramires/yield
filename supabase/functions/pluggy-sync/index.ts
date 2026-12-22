import postgres from 'npm:postgres@3'
import { pluggySyncHandler } from './handler.ts'

Deno.serve(pluggySyncHandler(postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false }), fetch))
