import type { AccountRepository } from '../../infrastructure/database/account-repository'
import { accessTokenExpired } from '../../kiro/auth'
import type { AccountManager } from '../../plugin/accounts'
import { KiroTokenRefreshError } from '../../plugin/errors'
import { IDC_REFRESH_REJECTED, isPermanentError } from '../../plugin/health'
import * as logger from '../../plugin/logger'
import { STALE_CLI_ACCOUNT_REASON } from '../../plugin/sync/stale-accounts'
import { refreshAccessToken } from '../../plugin/token'
import type { KiroAuthDetails, ManagedAccount } from '../../plugin/types'

type ToastFunction = (message: string, variant: 'info' | 'warning' | 'success' | 'error') => void
type RefreshResult = { account: ManagedAccount; shouldContinue: boolean }

interface TokenRefresherConfig {
  token_expiry_buffer_ms: number
  auto_sync_kiro_cli: boolean
  account_selection_strategy: 'sticky' | 'round-robin' | 'lowest-usage'
}

export class TokenRefresher {
  private readonly pending = new Map<string, Promise<RefreshResult>>()

  constructor(
    private config: TokenRefresherConfig,
    private accountManager: AccountManager,
    private syncFromKiroCli: () => Promise<void>,
    private repository: AccountRepository
  ) {}

  async refreshIfNeeded(
    account: ManagedAccount,
    auth: KiroAuthDetails,
    showToast: ToastFunction
  ): Promise<RefreshResult> {
    if (!accessTokenExpired(auth, this.config.token_expiry_buffer_ms)) {
      return { account, shouldContinue: false }
    }

    // Concurrent requests must not rotate the same refresh token twice.
    const pending = this.pending.get(account.id)
    if (pending) return pending
    const refresh = this.refreshExpired(account, auth, showToast)
    this.pending.set(account.id, refresh)
    try {
      return await refresh
    } finally {
      this.pending.delete(account.id)
    }
  }

  private async refreshExpired(
    account: ManagedAccount,
    auth: KiroAuthDetails,
    showToast: ToastFunction
  ): Promise<RefreshResult> {
    if (this.config.auto_sync_kiro_cli) {
      const recovered = await this.recoverFromSync(account)
      if (recovered) return recovered
    }

    try {
      const newAuth = await refreshAccessToken(auth)
      this.accountManager.updateFromAuth(account, newAuth)
      // Persist only the updated account instead of all accounts — avoids
      // invalidating the whole AccountCache on every token refresh.
      await this.repository.save(account)
      return { account, shouldContinue: false }
    } catch (e) {
      return await this.handleRefreshError(e, account, showToast)
    }
  }

  async forceRefresh(account: ManagedAccount, auth: KiroAuthDetails): Promise<void> {
    if (await this.recoverFromSync(account, auth.access)) return

    try {
      const newAuth = await refreshAccessToken(auth)
      this.accountManager.updateFromAuth(account, newAuth)
      await this.repository.save(account)
      logger.debug('Force refresh: token refreshed via OIDC')
    } catch (e) {
      logger.warn('Force refresh failed, will retry with current token', {
        message: e instanceof Error ? e.message : String(e)
      })
    }
  }

  private async recoverFromSync(
    account: ManagedAccount,
    rejectedAccess?: string
  ): Promise<RefreshResult | undefined> {
    if (this.config.auto_sync_kiro_cli) {
      await this.syncFromKiroCli()
    }

    this.repository.invalidateCache()
    const accounts: ManagedAccount[] = await this.repository.findAll()
    const synced = accounts.find((a) => a.id === account.id)

    // IDC deduplication can delete the former row instead of marking it stale.
    const deduplicated =
      !synced &&
      account.authMethod === 'idc' &&
      !!account.profileArn &&
      accounts.some(
        (a) =>
          a.authMethod === 'idc' &&
          a.profileArn === account.profileArn &&
          a.email === account.email &&
          a.isHealthy
      )
    const replaced =
      synced?.isHealthy === false && synced.unhealthyReason === STALE_CLI_ACCOUNT_REASON
    if (this.config.auto_sync_kiro_cli && (replaced || deduplicated)) {
      this.accountManager.replaceFromSync(accounts)
      return { account: synced ?? account, shouldContinue: true }
    }

    if (
      !synced?.isHealthy ||
      synced.rateLimitResetTime > Date.now() ||
      synced.accessToken === rejectedAccess ||
      accessTokenExpired(
        this.accountManager.toAuthDetails(synced),
        this.config.token_expiry_buffer_ms
      )
    ) {
      return
    }

    this.accountManager.replaceFromSync(accounts)
    return { account: synced, shouldContinue: false }
  }

  private async handleRefreshError(
    error: unknown,
    account: ManagedAccount,
    showToast: ToastFunction
  ): Promise<RefreshResult> {
    logger.error('Token refresh failed', {
      email: account.email,
      code: error instanceof KiroTokenRefreshError ? error.code : undefined,
      message: error instanceof Error ? error.message : String(error)
    })
    // A new login may have completed during the network request.
    const recovered = await this.recoverFromSync(account)
    if (recovered) {
      if (!recovered.shouldContinue) showToast('Credentials recovered from Kiro CLI sync.', 'info')
      return recovered
    }

    const rejectedIdcSession =
      account.authMethod === 'idc' &&
      error instanceof KiroTokenRefreshError &&
      error.code === 'invalid_request' &&
      error.message === 'Refresh failed: Invalid request'
    if (
      error instanceof KiroTokenRefreshError &&
      (rejectedIdcSession ||
        error.code === 'ExpiredTokenException' ||
        error.code === 'InvalidTokenException' ||
        error.code === 'ExpiredClientException' ||
        error.code === 'HTTP_401' ||
        error.code === 'HTTP_403' ||
        error.message.includes('Invalid refresh token provided') ||
        error.message.includes('Invalid token provided') ||
        error.message.includes('Invalid grant provided') ||
        error.message.includes('Client is expired'))
    ) {
      // Generic OAuth codes like `invalid_request` are not classified as permanent,
      // which used to burn max_request_iterations refresh attempts (~10) before the
      // re-auth kicked in. Persist the descriptive message when the code alone
      // would not mark the account as permanently broken.
      const reason = rejectedIdcSession
        ? IDC_REFRESH_REJECTED
        : !isPermanentError(error.code) && isPermanentError(error.message)
          ? error.message
          : error.code || error.message
      this.accountManager.markUnhealthy(account, reason)
      await this.repository.save(account)
      return { account, shouldContinue: true }
    }

    logger.error('Token refresh unrecoverable', {
      email: account.email,
      code: error instanceof KiroTokenRefreshError ? error.code : undefined,
      message: error instanceof Error ? error.message : String(error)
    })
    throw error
  }
}
