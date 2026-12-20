import { expect, test } from 'bun:test'
import { AccountSelector } from '../core/account/account-selector.js'
import { AccountCache } from '../infrastructure/database/account-cache.js'
import { AccountRepository } from '../infrastructure/database/account-repository.js'
import { AccountManager } from '../plugin/accounts.js'
import type { ManagedAccount } from '../plugin/types.js'

function fixture(autoSync = true) {
  const rows: ManagedAccount[] = []
  const repo = new AccountRepository(new AccountCache())
  repo.findAll = async () => rows
  let calls = 0
  let fail = false
  const selector = new AccountSelector(
    new AccountManager([]),
    { auto_sync_kiro_cli: autoSync, account_selection_strategy: 'sticky' },
    async () => {
      calls++
      if (fail) throw new Error('CLI busy')
    },
    repo
  )
  return {
    select: () => selector.selectHealthyAccount(() => {}),
    calls: () => calls,
    setBusy: (busy: boolean) => {
      fail = busy
    },
    login: () =>
      rows.push({
        id: 'new',
        email: 'test@example.com',
        authMethod: 'idc',
        region: 'us-east-1',
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresAt: Date.now() + 3600000,
        isHealthy: true,
        failCount: 0,
        rateLimitResetTime: 0
      })
  }
}

test('a late CLI login recovers the same selector and concurrent callers share the import', async () => {
  const app = fixture()
  await expect(app.select()).rejects.toThrow('No accounts')
  app.login()
  const results = await Promise.all([app.select(), app.select()])
  expect(results.map((a) => a?.id)).toEqual(['new', 'new'])
  expect((await app.select())?.id).toBe('new')
  expect(app.calls()).toBe(2)
})

test('a failed import does not poison future attempts', async () => {
  const app = fixture()
  app.setBusy(true)
  await expect(app.select()).rejects.toThrow('CLI busy')
  app.setBusy(false)
  app.login()
  expect((await app.select())?.id).toBe('new')
})

test('an empty pool respects disabled CLI sync', async () => {
  const app = fixture(false)
  app.login()
  await expect(app.select()).rejects.toThrow('No accounts')
  expect(app.calls()).toBe(0)
})
