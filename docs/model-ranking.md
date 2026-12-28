# Model ranking

Best to worst for coding and agentic work, among the models this plugin advertises.
Last reviewed: 2026-12-28, against `kiro-cli chat --list-models` (CLI 3.14.0).

The ranking is an editorial judgment built from public benchmarks, not a measurement
the plugin makes. Scores come from different harnesses and effort settings, so treat
gaps of a few points as ties. Where no comparable score exists, the row says so.

| # | Model | Credits | Why |
| --- | --- | --- | --- |
| 1 | `claude-opus-5-5` | 2.0x | Beats GPT-5.6 Sol on 19 of 20 shared Vals AI benchmarks and Grok 4.7 on 23 of 25. Terminal-Bench 4.0: 66.4% vs Sol's 37.3%. Cheaper than Opus 5. |
| 2 | `gpt-6.2-astra` | 7.2x/14.4x | Enterprise only in Kiro (Active since 2026-12-14), no independent scores for 6.2 yet. Its predecessor GPT-6 Astra scored 57.9% on Terminal-Bench 4.0 (OpenAI) vs Opus 5.5's 66.4%, and led Opus 5.5 on Terminal-Bench-Science (62.9% vs 47.1%, Vals AI). Far ahead of GPT-5.6 Sol, but 3.6x the cost of Opus 5.5. |
| 3 | `gpt-5.6-sol` | 4.4x/8.8x | 96.2% SWE-bench Verified, 85.8% Terminal-Bench 2.1 (Vals AI). More than twice the cost of Opus 5.5. |
| 4 | `claude-sonnet-5-6` | 1.3x | Experimental in Kiro (since 2026-12-24), same price as Sonnet 5.5. Anthropic reports 52.1% on FrontierCode 2.0 (Sonnet 5.5: 42.2%, Opus 5.5: 47.3%) and 67.9% on Terminal-Bench 4.1 (Sonnet 5.5: 68.8%, Opus 5.5: 69.2%); vendor figures only so far. Broader biology and cryptography safeguards than 5.5. |
| 5 | `claude-opus-5` | 2.2x | Highest SWE-bench score TensorFeed tracks (97%), but Opus 5.5 replaces it at a lower price. |
| 6 | `claude-sonnet-5-5` | 1.3x | Sonnet 5.6 now matches its price with higher reported coding scores. Reported at 70.6% on Terminal-Bench 4.0, above Opus 5.5 (shattered.io); few other independent scores yet. |
| 7 | `gpt-5.6-terra` | 2.2x/4.4x | 95.4% SWE-bench (TensorFeed), 87.4% Terminal-Bench 2.1 (OpenAI). Same price as Opus 5 with lower scores. |
| 8 | `amazon-ergo` | 1.2x | Open-weight preview, text only. 42.9% on Terminal-Bench 4.0 (Vals AI, #2 open-weight) and Vals Index 56.2%, about level with Terra and Grok 4.7 at under half their price. Amazon's own 74.2% DeepSWE is not on Datacurve's public board. |
| 9 | `grok-4.7` | 2.7x/5.4x | Active in Kiro since 2026-12-14. Vals Index 55.0, below Sol (63.7) and just under Terra (56.5); coding average 43.5% vs Opus 5.5's 67.6%. Expensive for what it delivers. |
| 10 | `gpt-6-luna` | 0.2x/0.4x | Enterprise only (Active since 2026-12-14). Level with GPT-5.6 Luna on Terminal-Bench 4.0 (16.4% vs 17.3%, aicharts.io) and ahead on DeepSWE (66.6% vs 62.2%, OpenAI), at a third of the credits. The best cheap option. |
| 11 | `gpt-5.6-luna` | 0.6x/1.2x | 93% SWE-bench (TensorFeed). GPT 6 Luna matches it for a third of the credits. |
| 12 | `claude-opus-4-8` | 2.2x | 88.6% SWE-bench (TensorFeed). Superseded and pricier than Opus 5.5. |
| 13 | `claude-opus-4-7` | 2.2x | 87.6% SWE-bench (TensorFeed). Superseded and pricier than Opus 5.5. |
| 14 | `claude-sonnet-5` | 1.3x | 85.2% SWE-bench (vendor-reported). Sonnet 5.5 replaces it at the same price. |
| 15 | `claude-haiku-5-5` | 0.06x/0.3x | No coding benchmark found. Kiro positions it for high-volume, quick-response work; good for sub-agents and simple tasks. |
| 16 | `auto` | 1.0x | Kiro routes each request to a model by task, so quality varies with the routed model. |
| 17 | `claude-opus-4-6` | 2.2x | 80.8% SWE-bench (TensorFeed). Previous generation. |
| 18 | `claude-sonnet-4-6` | 1.3x | Previous generation; no current comparable score. |
| 19 | `claude-opus-4-5` | 2.2x | Obsolete; 200K window. |
| 20 | `claude-sonnet-4-5` | 1.3x | Obsolete; 200K window. |
| 21 | `claude-haiku-4-5` | 0.4x | Obsolete; Haiku 5.5 is cheaper. |
| 22 | `glm-5` | 0.5x | Older than the GLM-5.3 versions in current leaderboards. Trivial or bulk tasks only. |
| 23 | `qwen3-coder-next` | 0.05x | Experimental in Kiro; no current comparable score. Trivial or bulk tasks only. |
| 24 | `deepseek-3.2` | 0.25x | Experimental in Kiro; older than the DeepSeek V4 versions in current leaderboards. |
| 25 | `minimax-m2.5` | 0.25x | No current comparable score. Trivial or bulk tasks only. |
| 26 | `minimax-m2.1` | 0.15x | Experimental in Kiro; superseded by M2.5. |

Credits with two values bill short/long context tiers (see the README's model notes).

## Sources

- Vals AI comparisons, Opus 5.5 vs GPT-5.6 Sol, vs Grok 4.7, and vs GPT-6 Astra: https://www.vals.ai/comparisons/anthropic_claude-opus-5-5-vs-openai_gpt-5.6-sol, https://www.vals.ai/comparisons/anthropic_claude-opus-5-5-vs-grok_grok-4.7, https://www.vals.ai/comparisons/anthropic_claude-opus-5-5-vs-openai_gpt-6-astra
- Vals AI, GPT-5.6 Sol: https://www.vals.ai/models/openai_gpt-5.6-sol
- Vals AI, Ergo 1.0: https://www.vals.ai/models/amazon_ergo-1.0
- Ergo's unverified DeepSWE claim: https://www.maborak.com/blog/amazon-ergo
- TensorFeed SWE-bench leaderboard (2026-11-09): https://tensorfeed.ai/benchmarks/swe_bench
- OpenAI, GPT-5.6 launch tables: https://openai.com/index/gpt-5-6
- GPT-6 Luna vs GPT-5.6 Luna: https://aicharts.io/compare/gpt-6-luna-vs-gpt-5-6-luna, https://roo3.co/en/ai-benchmark/gpt-5-6-luna
- GPT-6 Astra Terminal-Bench 4.0 figure from OpenAI's launch post, as quoted in https://alphacorp.ai/blog/claude-opus-5-5-vs-gpt-6-astra-benchmarks-pricing-and-which-is-better
- Sonnet 5.5 Terminal-Bench 4.0 figure: https://shattered.io/claude-opus-5-5-vs-gpt-6-astra-terminal-bench-2026/
- Claude 5.6 launch benchmarks (Anthropic figures), as tabulated in https://9to5amazon.com/claude-opus-5-6-sonnet-5-6-amazon-bedrock-price-model-id-how-to-use
- Kiro model changelog: https://kiro.dev/changelog/models

## Updating this ranking

`src/__tests__/model-ranking.test.ts` fails whenever this table and the model registry
disagree, so any change to the advertised models must update this file in the same
commit:

1. Run `kiro-cli chat --list-models --format json` and update `src/constants.ts`,
   `src/plugin/model-registry.ts`, and `src/plugin/model-context.ts`.
2. Add, remove, or re-rank the affected rows here, citing a source for every score.
3. Update the "Last reviewed" date and CLI version above.
4. Run `bun test`.
