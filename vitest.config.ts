import { defineConfig } from 'vitest/config'
import { fileURLToPath, URL } from 'node:url'

// datas da Pluggy seguem o fuso da máquina; os testes fixam o de Brasília para dar o mesmo resultado em qualquer lugar
process.env.TZ = 'America/Sao_Paulo'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['src/**/*.test.ts'], globals: true },
})
