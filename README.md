# opencode-kiro-auth (matiascja fork)

**This is a private fork.** It is NOT published to npm and is not the same package as
`@zhafron/opencode-kiro-auth`. Always install it via `file://` pointing at a local clone
of THIS repo (`matiascja/opencode-kiro-auth`), never via `npm install @zhafron/...` — that
resolves a different, independently-versioned package that may register the OpenCode
provider under a different id (`kiro` instead of `kiro-auth`; see "Provider id" below).

OpenCode plugin for AWS Kiro (CodeWhisperer) providing access to Claude, GPT 5.6, and
open-weight models via Kiro's CodeWhisperer backend.

Generation uses `https://runtime.<region>.kiro.dev/generateAssistantResponse`.
The legacy `q.<region>.amazonaws.com` generation endpoint can reject requests with
`403 FEATURE_NOT_SUPPORTED` and “This version of Kiro is no longer supported”,
even when Kiro CLI works. This is an adapter compatibility issue, not necessarily
an outdated CLI or invalid account. The SDK transport uses the runtime endpoint;
the intercepted OpenAI-compatible URL and usage API are unchanged.

> Fork of [`tickernelz/opencode-kiro-auth`](https://github.com/tickernelz/opencode-kiro-auth),
> merged forward from upstream `v2.0.0`. Adds a fix for IAM Identity Center (IDC)
> deployments whose corporate sessions force a `kiro-cli login` every few hours. Upstream
> historically rebuilt account ids on every login because IDC rotates the OIDC `clientId`,
> leaving stale "Invalid refresh token" rows in `kiro.db`. This fork keeps a single stable
> IDC account row across reauths (upstream later converged on an equivalent fix
> independently — see `createDeterministicAccountId` for the merged logic).

## Provider id: `kiro-auth`, not `kiro`

This fork intentionally registers the OpenCode provider as **`kiro-auth`**. Upstream used
`kiro-auth` in `v1.10.x`, then reverted to **`kiro`** starting in `v1.11.0`. If you (or
anyone using this environment's `opencode.json`, SDD profiles, or wiki docs) ever install
the real npm package `@zhafron/opencode-kiro-auth` without pinning to `1.10.x`, you will
get the `kiro` provider instead — and every `kiro-auth/<model>` reference in this
environment's configs will fail to resolve with an error like
`"undefined/chat/completions" cannot be parsed as a URL`, and models added after Opus 4.6
(Opus 4.7+) will appear missing because they are exposed under a provider id you're not
referencing.

**There must be only one "real" install of Kiro auth in this environment**: this fork,
loaded via `file:///.../opencode-kiro-auth/dist/index.js`. Do not additionally install
`@zhafron/opencode-kiro-auth` from npm alongside it.

## Fork changes vs upstream `v2.0.0`

- **Stable IDC account id.** `createDeterministicAccountId` (and the mirror in
  `storage/locked-operations`) ignores the rotating `clientId` for `auth_method = idc`.
  Identity is keyed on `email + auth_method + profile_arn`, so each `kiro-cli login`
  refreshes the existing row instead of minting a new one.
- **Logical IDC dedupe.** `deduplicateAccounts` groups IDC rows by their logical
  identity, prefers healthy rows over permanent-error ghosts, and `KiroDatabase` now
  deletes the discarded legacy rows during `upsertAccount` / `batchUpsertAccounts`.
- **Stale ghost cleanup at startup.** `KiroDatabase.init()` purges accounts with
  permanent auth errors (`Invalid refresh token`, `HTTP_401/403`,
  `ExpiredTokenException`, etc.) older than `STALE_UNHEALTHY_THRESHOLD_MS` (24h).
- **Skip expired CLI tokens.** `syncFromKiroCli` no longer imports rows whose
  `expires_at` is already in the past.
- **Quieter lock contention.** `addAccount` lock-contention errors are demoted to debug
  to avoid log spam during normal multi-process startup.
- **GPT 5.6 model family.** Sol, Terra, and Luna are exposed in the default model
  registry without configurable thinking variants.
- **Opus 5 support.** The default registry exposes standard and thinking entries,
  including the complete effort ladder inherited from upstream v2.0.0.
- **Tests.** New suites in `src/__tests__/` cover health helpers, deterministic IDs,
  and IDC dedupe behaviour.

Branch: [`fix/idc-ghost-accounts`](https://github.com/matiascja/opencode-kiro-auth/tree/fix/idc-ghost-accounts).

## Features

- **Multiple Auth Methods**: Supports AWS Builder ID (IDC), IAM Identity Center (custom
  Start URL), and Kiro Desktop (CLI-based) authentication.
- **Auto-Sync Kiro CLI**: Automatically imports and synchronizes active sessions from
  your local `kiro-cli` SQLite database.
- **Gradual Context Truncation**: Intelligently prevents error 400 by reducing context
  size dynamically during retries.
- **Intelligent Account Rotation**: Prioritizes multi-account usage based on lowest
  available quota.
- **High-Performance Storage**: Efficient account and usage management using native Bun
  SQLite.
- **Native Thinking Mode**: Streams Kiro's native reasoning to OpenCode's thinking
  block, with the reasoning flags declared on every thinking model, so it renders
  without any model configuration.
- **Kiro Effort Mapping**: Maps OpenCode thinking budgets to Kiro's native effort
  levels automatically, across the full `low`–`max` ladder.
- **Automated Recovery**: Exponential backoff for rate limits and automated token
  refresh.
- **IDC Ghost-Account Prevention (fork)**: Stable account id across `kiro-cli login`
  cycles, logical IDC dedupe, and startup cleanup of stale permanent-error rows.

## Installation

### Use this fork (the only supported install path)

This package is private and not published to npm. Clone this repo, build it, and point
OpenCode's `plugin` entry at the built `dist/index.js`:

```bash
git clone https://github.com/matiascja/opencode-kiro-auth.git
cd opencode-kiro-auth
bun install
bun test
bun run build
```

```json
{
  "plugin": ["file:///absolute/path/to/opencode-kiro-auth/dist/index.js"]
}
```

The plugin auto-injects its curated model registry under the `kiro-auth` provider, so a
separate `provider.kiro-auth.models` block is not required unless you want to override
defaults (see below). Restart any running OpenCode processes after building so they pick
up the new `dist/`.

### Available models

Default models exposed by the plugin (all reachable as `kiro-auth/<id>`):

- Claude Sonnet 4.5, 4.6, 5, 5.5, and 5.6 (5.6 is experimental in Kiro, US profiles
  only). (Sonnet 4 was removed after Kiro retired it on
  2026-10-14.)
- Claude Haiku 4.5 and 5.5.
- Claude Opus 4.5, 4.6, 4.7, 4.8, 5, and 5.5.
- GPT 5.6 Sol, Terra, and Luna.
- GPT 6.2 Astra and GPT 6 Luna (Kiro Enterprise organizations only).
- Amazon Ergo (open-weight preview in Kiro, text only).
- Grok 4.7.
- DeepSeek 3.2, GLM-5, MiniMax M2.5/M2.1, and Qwen3 Coder Next.

Kiro spells the point releases with a dot (`claude-opus-5.5`, `claude-sonnet-5.6`);
the OpenCode-facing slug uses a dash, so they are `claude-opus-5-5`,
`claude-sonnet-5-5`, and `claude-sonnet-5-6`. Opus 5.5 bills at 2.0x, slightly below
Opus 5's 2.2x, with the same 1M window.

Anthropic keeps Claude 5.6 thinking always on, but Kiro still accepts Sonnet 5.6
requests with no effort fields (checked live on 2026-12-28), so it gets the same base
model plus `-thinking` companion as Sonnet 5.5.

For which model to pick, see [docs/model-ranking.md](docs/model-ranking.md): a
best-to-worst ranking with a short justification and sources. A test keeps it in sync
with the advertised models, so adding or removing a model requires updating it.

Effort-capable Claude models receive a `-thinking` companion automatically. The
GPT 5.6 tiers carry reasoning on the base model instead, since their reasoning is
intrinsic rather than opt-in, so there is no `gpt-5.6-sol-thinking`.

### Reasoning effort

Both families accept an effort level, but through different keys of
`additionalModelRequestFields`, and Kiro rejects the wrong one:

| Family | Key | Levels offered |
| --- | --- | --- |
| Claude, xhigh-capable | `output_config.effort` | `low`–`max`, including `xhigh` |
| Claude, others | `output_config.effort` | `low`–`max`, no `xhigh` |
| GPT 5.6 | `reasoning.effort` | `low`–`max`, including `xhigh` |

Sending `reasoning.effort` to Claude, or `output_config.effort` to GPT, fails with
`property '<key>' is not defined in the schema`. `getEffortSchemaPath` in
`src/plugin/effort.ts` picks the right one per model, and the same
`buildEffortRequestFields` builds both the wire body and the request log so they
cannot describe different things.

GPT 5.6 also does not use Claude's `<thinking>` tag protocol: the plugin omits the
`<thinking_mode>` system prefix and does not replay prior reasoning as `<thinking>`
tags for those models. Its reasoning arrives natively on `reasoningContentEvent`,
the same channel Claude uses.

### Context windows

Advertised context limits live in `src/plugin/model-context.ts`, cross-checked
against Kiro's own catalog (`kiro-cli chat --list-models --format json`, field
`models[].context_window_tokens`). Both the model registry and
`getContextWindowSize` read from there. That matters because
the registry's `limit.context` drives OpenCode's context bar and auto-compaction,
while `getContextWindowSize` converts Kiro's `contextUsagePercentage` into a token
count. If the two disagree, a model can be truncated server-side while the client
still believes it has headroom. A test asserts they stay equal.

GPT 5.6 Sol, Terra, and Luna moved from 272K to a 1M window on 2026-09-14. Kiro
markets that as 1M, but its catalog reports 986000 tokens for the GPT family
(including GPT 6.2 Astra), so the plugin advertises 986000. Their credit
multipliers follow a two-tier model: requests up to 272K bill at the short-context
rate and requests above it bill at double, which is why their display names carry
both figures (for example `GPT 5.6 Sol (4.4x/8.8x)`).

### Override or extend models

If you want to override defaults (for example, to rename or restrict models),
provide a `provider.kiro-auth.models` block in `opencode.json`. This replaces the
plugin registry, so include every model you still want to expose:

```json
{
  "plugin": ["file:///absolute/path/to/opencode-kiro-auth/dist/index.js"],
  "provider": {
    "kiro-auth": {
      "models": {
        "gpt-5.6-sol": {
          "name": "GPT 5.6 Sol (4.4x/8.8x)",
          "limit": { "context": 1000000, "output": 64000 },
          "modalities": { "input": ["text"], "output": ["text"] }
        }
      }
    }
  }
}
```

### Thinking Effort Configuration

Every effort-capable Claude model gets a `-thinking` companion, already carrying
the reasoning flags and an effort ladder as variants. Nothing to configure: pick a
`-thinking` model and cycle its variants to change reasoning depth.

Each `-thinking` entry declares two fields that OpenCode needs in order to render
reasoning:

```json
{
  "reasoning": true,
  "interleaved": { "field": "reasoning_content" }
}
```

Both are required. `reasoning` declares the capability, and `interleaved.field`
tells OpenCode that reasoning arrives in the non-standard `reasoning_content`
delta this plugin emits. If either is missing, OpenCode silently drops every
reasoning chunk and no thinking block appears.

If you override `provider.kiro-auth.models` in your own config, you replace the
plugin's registry wholesale — copy both fields onto any `-thinking` model you
define, or reasoning will stop rendering.

Reasoning itself comes from the API: Kiro streams `reasoningContentEvent` on
thinking models, and the plugin forwards each one as a `reasoning_content` delta.
Nothing needs to be enabled for that. Models that instead inline reasoning as
`<thinking>` tags in their answer are still handled, via a fallback scraper.

Variants set `thinkingConfig.thinkingBudget`, which the plugin maps to Kiro's
native `effort` field. Bands are scaled to Kiro's real thinking ceiling
(1024-128000 on opus-4.8/opus-5), so every effort level including `xhigh` is
reachable from a budget alone:

| OpenCode budget | Kiro effort |
| --------------- | ----------- |
| `<= 16384` | `low` |
| `<= 32768` | `medium` |
| `<= 65536` | `high` |
| `<= 98304` | `xhigh` |
| `> 98304` | `max` |

`xhigh` is only available on opus-4.7, opus-4.8, opus-5 and sonnet-5. Those models
get a five-variant ladder; the rest get four, and a budget in the `xhigh` band is
clamped to `max`.

Kiro's GPT-5.6 tiers are advertised without thinking variants because they do not
use Claude's `output_config.effort` request path.

Use `~/.config/opencode/kiro.json` for plugin-wide behavior such as auth sync,
account selection, retry limits, and `auto_effort_mapping`. A top-level `effort`
setting is a global override for all supported models, not a per-model setting.

## Setup

Restart any running OpenCode processes after building so they load the fork build.
Already-running processes keep the previously loaded plugin in memory and may continue
emitting old `Lock file is already being held` warnings until restarted.

1. **Authentication via Kiro CLI (Recommended)**:
   - Perform login directly in your terminal using `kiro-cli login`.
   - The plugin automatically bootstraps a minimal `kiro-auth` placeholder in
     OpenCode's `auth.json` when it detects the Kiro CLI database, then imports
     and synchronizes your active session on startup.
   - On Windows, OpenCode stores auth at `~/.local/share/opencode/auth.json`, while
     Kiro CLI stores its database at `%LOCALAPPDATA%\Kiro-Cli\data.sqlite3`.
   - For AWS IAM Identity Center (SSO/IDC), the plugin imports both the token and device
     registration (OIDC client credentials) from the `kiro-cli` database.
2. **Direct Authentication**:
   - Run `opencode auth login`.
   - Select `Other`, type `kiro-auth`, and press enter.
   - You'll be prompted for your **IAM Identity Center Start URL** and **IAM Identity
     Center region** (`sso_region`).
     - Leave it blank to sign in with **AWS Builder ID**.
     - Enter your company's Start URL (e.g. `https://your-company.awsapps.com/start`) to
       use **IAM Identity Center (SSO)**.
   - Note: the TUI `/connect` flow currently does **not** run plugin OAuth prompts
     (Start URL / region), so Identity Center logins may fall back to Builder ID unless
     you use `opencode auth login` (or preconfigure defaults in
     `~/.config/opencode/kiro.json`).
   - For **IAM Identity Center**, you may also need a **profile ARN** (`profileArn`).
     - If `kiro-cli` is installed and you've selected a profile once
       (`kiro-cli profile`), the plugin auto-detects it.
     - Otherwise, set `idc_profile_arn` in `~/.config/opencode/kiro.json`.
   - A browser window will open directly to AWS' verification URL (no local auth
     server). If it doesn't, copy/paste the URL and enter the code printed by OpenCode.
   - You can also pre-configure defaults in `~/.config/opencode/kiro.json` via
     `idc_start_url` and `idc_region`.
3. Configuration will be automatically managed at `~/.config/opencode/kiro.db`.

## Local plugin development

The simplest way to test local changes is to point OpenCode directly at your local repo
path in `opencode.json` or `opencode.jsonc`:

```json
{
  "plugin": ["/path/to/opencode-kiro-auth"]
}
```

Then build and restart OpenCode to pick up changes:

```bash
bun run build
```

## Troubleshooting

### Symptom: `kiro.db` keeps growing after every IDC login (fork-specific notes)

If you used a pre-fork version of the plugin and your `kiro.db` accumulated multiple
rows per IDC email with `unhealthy_reason = 'Refresh failed: Invalid refresh token
provided'`, this fork addresses the root cause:

- New logins reuse the same account row instead of creating a new one.
- Startup cleanup drops rows whose permanent-error `last_used` is older than 24h.
- Stale legacy rows that share the same logical identity are deleted during the next
  upsert by `KiroDatabase.upsertAccount` / `batchUpsertAccounts`.

If you want to clean ghost rows immediately after upgrading to the fork, take a backup
of `kiro.db` first and then run something like:

```sql
DELETE FROM accounts
WHERE is_healthy = 0
  AND unhealthy_reason LIKE 'Refresh failed%';
```

After that, restart OpenCode so all processes load the fork build.

### Symptom: hourly `Refresh failed: Invalid token provided` + browser re-auth (IDC)

Happens when the IAM Identity Center instance and the CodeWhisperer profile live in
different regions (e.g. SSO in `us-east-2`, `KiroProfile-us-east-1`). Older builds
stored the profile ARN region as the OIDC refresh region for accounts imported from
`kiro-cli`, so every refresh hit the wrong `oidc.<region>.amazonaws.com/token` endpoint.

This fork now:

- Takes the refresh region from the `kiro-cli` token / device registration
  (`auth.idc.region`), keeping the ARN region only for `q.<region>` service calls.
- Re-imports rows whose stored regions are wrong on the next sync (no manual DB edit).
- Re-authenticates immediately on deterministic refresh errors instead of retrying ~10
  times.
- Never writes a refresh token minted for the plugin's own OIDC client back into
  `kiro-cli` (that broke `kiro-cli`'s own refresh and forced `kiro-cli login`).

After updating, rebuild and restart **every** OpenCode process (old builds stay loaded
in memory). If `kiro-cli whoami` reports you are logged out, run `kiro-cli login` once.

### Updating this fork

`dist/` is not tracked, so `git pull` alone changes nothing at runtime:

```bash
git pull
bun install
bun run build
# then close and reopen all OpenCode sessions
```

### Error: Status: 403 (AccessDeniedException / User is not authorized)

If you're using **IAM Identity Center** (a custom Start URL), the Q Developer /
CodeWhisperer APIs typically require a **profile ARN**.

This plugin reads the active profile ARN from your local `kiro-cli` database
(`state.key = api.codewhisperer.profile`) and sends it as `profileArn`.

Fix:

1. Run `kiro-cli profile` and select a profile (e.g. `QDevProfile-us-east-1`).
2. Retry `opencode auth login` (or restart OpenCode so it re-syncs).

### Error: No accounts

This happens when the plugin has no records in `~/.config/opencode/kiro.db`.

1. Ensure `kiro-cli login` succeeds.
2. Ensure `auto_sync_kiro_cli` is `true` in `~/.config/opencode/kiro.json`.
3. On Windows, verify `%LOCALAPPDATA%\Kiro-Cli\data.sqlite3` exists. Use
   `KIROCLI_DB_PATH` only if your Kiro CLI database is in a non-standard location.
4. Retry the request; the plugin will attempt a Kiro CLI sync when it detects zero
   accounts.

### Note: `/connect` vs `opencode auth login`

If you need to enter provider-specific values for an OAuth login (like IAM Identity
Center Start URL / region), use `opencode auth login`. The current TUI `/connect` flow
may not display plugin OAuth prompts, so it can’t collect those inputs.

Note for IDC/SSO (ODIC): the plugin may temporarily create an account with a placeholder
email if it cannot fetch the real email during sync (e.g. offline).
It will replace it with the real email once usage/email lookup succeeds.

### Kiro CLI (Google/GitHub OAuth) users: plugin sync does not start

If you authenticated via `kiro-cli login` using Google or GitHub OAuth (not AWS Builder
ID or IAM Identity Center), OpenCode still needs a stored `kiro-auth` auth entry before it
will call the plugin loader.

The plugin now creates that minimal placeholder automatically when it detects the local
Kiro CLI database. Restart OpenCode after `kiro-cli login`; the loader should then run
and sync your actual tokens into `kiro.db`. The placeholder values are not used for API
calls.

If bootstrap is skipped because `auth.json` is malformed, fix the JSON first. The plugin
will not overwrite malformed auth files because they may contain other provider
credentials.

**Important:** Ensure `auto_sync_kiro_cli` is `true` in `~/.config/opencode/kiro.json`
and that `kiro-cli login` succeeds.

The plugin supports extensive configuration options.
Edit `~/.config/opencode/kiro.json`:

```json
{
  "auto_sync_kiro_cli": true,
  "account_selection_strategy": "lowest-usage",
  "default_region": "us-east-1",
  "idc_start_url": "https://your-company.awsapps.com/start",
  "idc_region": "us-east-1",
  "rate_limit_retry_delay_ms": 5000,
  "rate_limit_max_retries": 3,
  "max_request_iterations": 20,
  "request_timeout_ms": 120000,
  "token_expiry_buffer_ms": 120000,
  "usage_sync_max_retries": 3,
  "usage_tracking_enabled": true,
  "usage_refresh_interval_ms": 600000,
  "auto_effort_mapping": true,
  "enable_log_api_request": false
}
```

### Configuration Options

- `auto_sync_kiro_cli`: Automatically sync sessions from Kiro CLI (default: `true`).
- `account_selection_strategy`: Account rotation strategy (`sticky`, `round-robin`,
  `lowest-usage`).
- `default_region`: AWS region (`us-east-1`, `us-west-2`).
- `idc_start_url`: Default IAM Identity Center Start URL (e.g.
  `https://your-company.awsapps.com/start`). Leave unset/blank to default to AWS Builder
  ID.
- `idc_region`: IAM Identity Center (SSO OIDC) region (`sso_region`). When unset, the
  plugin uses the region `kiro-cli` logged in with (`auth.idc.region`), then the profile
  ARN region, then `us-east-1`. `idc_start_url` falls back to `kiro-cli`'s
  `auth.idc.start-url` the same way, so automatic re-auth works with an empty
  `kiro.json`.
- `rate_limit_retry_delay_ms`: Delay between rate limit retries (1000-60000ms).
- `rate_limit_max_retries`: Maximum retry attempts for rate limits (0-10).
- `max_request_iterations`: Maximum loop iterations to prevent hangs (10-1000).
- `request_timeout_ms`: Request timeout in milliseconds (60000-600000ms).
- `token_expiry_buffer_ms`: Token refresh buffer time (30000-300000ms).
- `usage_sync_max_retries`: Retry attempts for usage sync (0-5).
- `auth_server_port_start`: Legacy/ignored (no local auth server).
- `auth_server_port_range`: Legacy/ignored (no local auth server).
- `usage_tracking_enabled`: Enable usage tracking and toast notifications.
- `usage_refresh_interval_ms`: How often to re-read Kiro credit usage while OpenCode
  runs (default `600000`, 10 minutes; minimum `60000`; `0` turns periodic refresh off).
  A `Kiro usage (...)` toast appears at startup and then only when usage changed.
  Env override: `KIRO_USAGE_REFRESH_INTERVAL_MS`.

On OpenCode V2 a server plugin has no toast API, so the plugin ships a TUI entrypoint
(`tui.ts`) that shows the toasts the server side queues, over the `kiro-toast` RPC.
OpenCode loads it automatically from the plugin directory.
- `auto_effort_mapping`: Automatically map OpenCode thinking budgets to Kiro effort
  levels for supported models (default: `true`).
- `enable_log_api_request`: Enable detailed API request logging. Request logs
  include the resolved `additionalModelRequestFields`, so this is how you confirm
  which effort level actually went out on the wire.

## Storage

**Linux/macOS:**

- SQLite Database: `~/.config/opencode/kiro.db`
- Plugin Config: `~/.config/opencode/kiro.json`

**Windows:**

- SQLite Database: `%APPDATA%\opencode\kiro.db`
- Plugin Config: `%APPDATA%\opencode\kiro.json`

## Acknowledgements

Special thanks to [AIClient-2-API](https://github.com/justlovemaki/AIClient-2-API) for
providing the foundational Kiro authentication logic and request patterns.

## Disclaimer

This plugin is provided strictly for learning and educational purposes.
It is an independent implementation and is not affiliated with, endorsed by, or
supported by Amazon Web Services (AWS) or Anthropic.
Use of this plugin is at your own risk.

Feel free to open a PR to optimize this plugin further.
