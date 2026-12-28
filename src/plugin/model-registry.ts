import { getSupportedEffortLevels, supportsEffort, THINKING_BUDGETS } from './effort.js'
import { getAdvertisedContextLimit } from './model-context.js'
import { resolveKiroModel } from './models.js'

type Modalities = {
  input: Array<'text' | 'image' | 'pdf'>
  output: ['text']
}

const TEXT_ONLY: Modalities = { input: ['text'], output: ['text'] }
const TEXT_IMAGE: Modalities = { input: ['text', 'image'], output: ['text'] }
const MULTIMODAL: Modalities = { input: ['text', 'image', 'pdf'], output: ['text'] }

interface ModelSpec {
  /** Display name, without the credit multiplier suffix. */
  name: string
  /** Kiro credit multiplier, rendered into the display name. */
  rate: string
  modalities: Modalities
  /**
   * How this model exposes reasoning, if at all.
   *
   * - `companion`: emit a separate `-thinking` entry, leaving the base model
   *   non-reasoning. Claude's shape, since its reasoning is opt-in per request.
   * - `native`: mark the base model itself as reasoning-capable. GPT-5.6's shape,
   *   since reasoning is intrinsic and cannot be turned off, only dialled down.
   *
   * Either way the effort ladder comes from the model's own capabilities in
   * effort.ts, never from this field.
   */
  effort?: 'companion' | 'native'
}

/**
 * Models Kiro exposes, keyed by the OpenCode-facing model ID.
 *
 * GPT-5.6 tiers are advertised without thinking variants. They use a different
 * reasoning contract and remain on their existing non-configurable request path.
 */
const MODEL_SPECS: Record<string, ModelSpec> = {
  auto: { name: 'Auto', rate: '1.0x', modalities: MULTIMODAL },

  // Claude Sonnet
  'claude-sonnet-4-5': {
    name: 'Claude Sonnet 4.5',
    rate: '1.3x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-sonnet-4-6': {
    name: 'Claude Sonnet 4.6',
    rate: '1.3x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-sonnet-5': {
    name: 'Claude Sonnet 5',
    rate: '1.3x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-sonnet-5-5': {
    name: 'Claude Sonnet 5.5',
    rate: '1.3x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  // Experimental in Kiro since 2026-12-24. Anthropic keeps 5.6 thinking always on,
  // but Kiro accepted the base model with no effort fields in a live check on
  // 2026-12-28, so it follows Sonnet 5.5's base + -thinking companion shape.
  'claude-sonnet-5-6': {
    name: 'Claude Sonnet 5.6',
    rate: '1.3x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },

  // Claude Haiku
  'claude-haiku-4-5': {
    name: 'Claude Haiku 4.5',
    rate: '0.4x',
    modalities: TEXT_IMAGE
  },
  // Two billing tiers per Kiro's changelog: up to 100K tokens at 0.06x, above at 0.3x.
  // Effort support is unverified against the live API, so no -thinking companion.
  'claude-haiku-5-5': {
    name: 'Claude Haiku 5.5',
    rate: '0.06x/0.3x',
    modalities: TEXT_IMAGE
  },

  // Claude Opus
  'claude-opus-4-5': {
    name: 'Claude Opus 4.5',
    rate: '2.2x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-opus-4-6': {
    name: 'Claude Opus 4.6',
    rate: '2.2x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-opus-4-7': {
    name: 'Claude Opus 4.7',
    rate: '2.2x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-opus-4-8': {
    name: 'Claude Opus 4.8',
    rate: '2.2x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  'claude-opus-5': {
    name: 'Claude Opus 5',
    rate: '2.2x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },
  // Cheaper than Opus 5 (2.0x vs 2.2x) at the same 1M window, per Kiro's catalog.
  'claude-opus-5-5': {
    name: 'Claude Opus 5.5',
    rate: '2.0x',
    modalities: MULTIMODAL,
    effort: 'companion'
  },

  // OpenAI GPT 5.6 (via Kiro, no configurable effort).
  //
  // Kiro raised the GPT-5.6 family to a 1M context window on 2026-09-14 and moved
  // billing to two tiers: requests up to 272K bill at the short-context rate, and
  // requests above 272K bill at double. The rate label shows both, short/long.
  //
  // Short-tier rates come from Kiro's catalog (`kiro-cli chat --list-models`), which
  // reports Luna at 0.6x — the launch changelog's 0.1x figure never took effect.
  'gpt-5.6-sol': {
    name: 'GPT 5.6 Sol',
    rate: '4.4x/8.8x',
    modalities: TEXT_ONLY,
    effort: 'native'
  },
  'gpt-5.6-terra': {
    name: 'GPT 5.6 Terra',
    rate: '2.2x/4.4x',
    modalities: TEXT_ONLY,
    effort: 'native'
  },
  'gpt-5.6-luna': {
    name: 'GPT 5.6 Luna',
    rate: '0.6x/1.2x',
    modalities: TEXT_ONLY,
    effort: 'native'
  },

  // OpenAI GPT 6.2 Astra, Enterprise only in Kiro; Active since 2026-12-14 (launched
  // 2026-11-25): 7.2x up to 272K tokens, 14.4x above. Effort support is unverified
  // live, so it is advertised without reasoning variants until a request confirms
  // the schema.
  'gpt-6.2-astra': {
    name: 'GPT 6.2 Astra',
    rate: '7.2x/14.4x',
    modalities: TEXT_ONLY
  },

  // OpenAI GPT 6 Luna, Enterprise only in Kiro; Active since 2026-12-14 (launched
  // 2026-11-27): 0.2x up to 272K tokens, 0.4x above. Effort support is unverified live.
  'gpt-6-luna': {
    name: 'GPT 6 Luna',
    rate: '0.2x/0.4x',
    modalities: TEXT_ONLY
  },

  // Amazon Ergo 1.0, open-weight preview in Kiro (changelog 2026-12-01). Text input
  // only per its model card; effort support is unverified live.
  'amazon-ergo': {
    name: 'Amazon Ergo',
    rate: '1.2x',
    modalities: TEXT_ONLY
  },

  // xAI Grok 4.7, Active in Kiro since 2026-12-14. Two billing tiers per Kiro's changelog: up
  // to 200K tokens at 2.7x, above at 5.4x. Image input and effort support are
  // unverified against the live API, so it is advertised as text-only without effort.
  'grok-4.7': {
    name: 'Grok 4.7',
    rate: '2.7x/5.4x',
    modalities: TEXT_ONLY
  },

  // Open weight models
  'deepseek-3.2': {
    name: 'DeepSeek 3.2',
    rate: '0.25x',
    modalities: TEXT_ONLY
  },
  'glm-5': { name: 'GLM-5', rate: '0.5x', modalities: TEXT_ONLY },
  'minimax-m2.5': {
    name: 'MiniMax M2.5',
    rate: '0.25x',
    modalities: TEXT_ONLY
  },
  'minimax-m2.1': {
    name: 'MiniMax M2.1',
    rate: '0.15x',
    modalities: TEXT_ONLY
  },
  'qwen3-coder-next': {
    name: 'Qwen3 Coder Next',
    rate: '0.05x',
    modalities: TEXT_ONLY
  }
}

/**
 * Build the reasoning variants a model supports.
 *
 * Levels come from the model's own effort capabilities, so a level that would be
 * clamped or rejected is never offered, and the budgets stay in step with
 * budgetToEffort.
 */
function buildVariants(kiroModel: string): Record<string, unknown> {
  const variants: Record<string, unknown> = {}

  for (const level of getSupportedEffortLevels(kiroModel)) {
    variants[level] = { thinkingConfig: { thinkingBudget: THINKING_BUDGETS[level] } }
  }

  return variants
}

/**
 * Model registry advertised to OpenCode.
 *
 * Reasoning entries carry `reasoning` and `interleaved`. Both are required:
 * `reasoning` declares the capability, and `interleaved.field` tells OpenCode
 * that reasoning arrives in the non-standard `reasoning_content` delta this
 * plugin emits (see streaming/openai-converter.ts). Without them OpenCode
 * silently drops every reasoning chunk and no thinking block is rendered.
 *
 * Two shapes, per `ModelSpec.effort`: Claude gets a separate `-thinking`
 * companion, GPT-5.6 carries reasoning on the base model itself.
 */
export function buildModelRegistry(): Record<string, unknown> {
  const models: Record<string, unknown> = {}

  for (const [modelID, spec] of Object.entries(MODEL_SPECS)) {
    // Limits come from model-context.ts, the same source getContextWindowSize
    // reads, so what OpenCode is told and what usage estimation assumes cannot
    // drift apart.
    const limit = getAdvertisedContextLimit(modelID)
    if (!limit) {
      throw new Error(`Missing context limit for advertised model: ${modelID}`)
    }

    const base = {
      name: `${spec.name} (${spec.rate})`,
      limit,
      modalities: spec.modalities
    }

    models[modelID] = base
    if (!spec.effort) continue

    // Effort capability is keyed on the resolved Kiro model ID, not the
    // OpenCode-facing one (e.g. claude-opus-5 vs claude-opus-4-6).
    const kiroModel = resolveKiroModel(modelID)
    if (!supportsEffort(kiroModel)) continue

    const reasoning = {
      reasoning: true,
      interleaved: { field: 'reasoning_content' },
      variants: buildVariants(kiroModel)
    }

    if (spec.effort === 'native') {
      models[modelID] = { ...base, ...reasoning }
      continue
    }

    models[`${modelID}-thinking`] = {
      ...base,
      name: `${spec.name} Thinking (${spec.rate})`,
      ...reasoning
    }
  }

  return models
}
