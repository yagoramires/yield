import { defineConfig } from 'vitest/config'
import { fileURLToPath, URL } from 'node:url'

// datas da Pluggy seguem o fuso da máquina; os testes fixam o de Brasília para dar o mesmo resultado em qualquer lugar
process.env.TZ = 'America/Sao_Paulo'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    // PGlite oscila acima de 5 s com a máquina carregada
    testTimeout: 30000,
    environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'], globals: true,
    // só para o createClient do supabase.ts não falhar ao ser importado; nenhum teste fala com o Supabase
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'teste' },
  },
})
