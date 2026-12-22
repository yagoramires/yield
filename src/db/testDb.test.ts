import { expect, test } from 'vitest'
import { createTestDb } from './testDb'

test('guarda do pg_safeupdate: UPDATE/DELETE sem WHERE falha, com WHERE passa', async () => {
  const db = await createTestDb()
  await expect(db.execute('UPDATE meta SET value = 1')).rejects.toThrow('pg_safeupdate')
  await expect(db.execute('  -- c\nDELETE FROM meta')).rejects.toThrow('pg_safeupdate')
  await expect(db.execute("update meta set value = 'x' where key = 'k'")).resolves.toEqual({ rowsAffected: 0 })
})
