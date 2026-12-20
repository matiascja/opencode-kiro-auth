import { describe, expect, test } from 'bun:test'
import { TokenRefresher } from '../core/auth/token-refresher.js'
import { AccountCache } from '../infrastructure/database/account-cache.js'
import { AccountRepository } from '../infrastructure/database/account-repository.js'
import { AccountManager } from '../plugin/accounts.js'
import { KiroTokenRefreshError } from '../plugin/errors.js'
import { STALE_CLI_ACCOUNT_REASON } from '../plugin/sync/stale-accounts.js'
import type { ManagedAccount } from '../plugin/types.js'

function loginFixture() {
  const old: ManagedAccount = {
    id: 'old',
    email: 'user@example.com',
    authMethod: 'idc',
    region: 'us-east-1',
    profileArn: 'profile',
    clientId: 'old-client',
    clientSecret: 'test',
    refreshToken: 'old-refresh',
    accessToken: 'old-access',
    expiresAt: Date.now() - 1000,
    isHealthy: true,
    failCount: 0,
    rateLimitResetTime: 0
  }
  const active = {
    ...old,
    id: 'new',
    clientId: 'new-client',
    accessToken: 'new-access',
    refreshToken: 'new-refresh',
    expiresAt: Date.now() + 3600000
  }
  const manager = new AccountManager([old])
  const repository = new AccountRepository(new AccountCache())
  const rows: ManagedAccount[] = [active]
  let syncs = 0
  repository.findAll = async () => rows
  repository.save = async () => {
    throw new Error('Unexpected credential write')
  }
  const refresher = new TokenRefresher(
    {
      token_expiry_buffer_ms: 300000,
      auto_sync_kiro_cli: true,
      account_selection_strategy: 'sticky'
    },
    manager,
    async () => {
      syncs++
    },
    repository
  )
  const refresh = () => refresher.refreshIfNeeded(old, manager.toAuthDetails(old), () => {})
  return { old, active, rows, manager, refresher, refresh, syncs: () => syncs }
}

describe('TokenRefresher CLI recovery', () => {
  test('concurrent expired requests share one sync and drop a deleted IDC row', async () => {
    const { refresh, manager, syncs } = loginFixture()
    const results = await Promise.all([refresh(), refresh()])
    expect(results.every((result) => result.shouldContinue)).toBe(true)
    expect(syncs()).toBe(1)
    expect(manager.getCurrentOrNext()?.id).toBe('new')
  })

  test('a 403 on a still-valid login respects replacement and rate limits', async () => {
    const { old, active, rows, manager, refresher } = loginFixture()
    old.expiresAt = active.expiresAt
    rows.push({ ...old, isHealthy: false, unhealthyReason: STALE_CLI_ACCOUNT_REASON })
    active.rateLimitResetTime = Date.now() + 60000
    await refresher.forceRefresh(old, manager.toAuthDetails(old))
    expect(manager.getCurrentOrNext()).toBeNull()
    active.rateLimitResetTime = 0
    expect(manager.getCurrentOrNext()?.id).toBe('new')
  })

  test('same-ID token rotation is picked up before refresh; valid requests skip sync', async () => {
    const { old, active, refresh, manager, syncs, refresher } = loginFixture()
    active.id = old.id
    const result = await refresh()
    expect(result.shouldContinue).toBe(false)
    expect(result.account.accessToken).toBe('new-access')
    await refresher.refreshIfNeeded(active, manager.toAuthDetails(active), () => {})
    expect(syncs()).toBe(1)
  })

  test('updates the in-memory account and resumes with recovered credentials', async () => {
    const staleAccount: any = {
      id: 'account-1',
      email: 'user@example.com',
      accessToken: 'stale-access',
      expiresAt: Date.now() - 60_000
    }
    const recoveredAccount: any = {
      ...staleAccount,
      isHealthy: true,
      accessToken: 'recovered-access',
      expiresAt: Date.now() + 3_600_000
    }
    let inMemoryAccount = staleAccount
    const accountManager: any = {
      replaceFromSync: (accounts: any[]) => {
        inMemoryAccount = accounts[0]
      },
      toAuthDetails: (account: any) => ({
        access: account.accessToken,
        expires: account.expiresAt
      })
    }
    const repository: any = {
      invalidateCache: () => {},
      findAll: async () => [recoveredAccount]
    }
    const refresher = new TokenRefresher(
      {
        token_expiry_buffer_ms: 0,
        auto_sync_kiro_cli: true,
        account_selection_strategy: 'sticky'
      },
      accountManager,
      async () => {},
      repository
    )
    const toasts: string[] = []

    const result = await (refresher as any).handleRefreshError(
      new KiroTokenRefreshError('Invalid token', 'HTTP_401'),
      staleAccount,
      (message: string) => toasts.push(message)
    )

    expect(inMemoryAccount).toBe(recoveredAccount)
    expect(result).toEqual({ account: recoveredAccount, shouldContinue: false })
    expect(toasts).toEqual(['Credentials recovered from Kiro CLI sync.'])
  })
})
