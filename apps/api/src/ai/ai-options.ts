import { createAnthropic } from '@ai-sdk/anthropic';
import type { AiModuleOptions, AiUsageEvent } from '@nestjs/ai';
import { Logger } from '@nestjs/common';

/**
 * The model for quick, light tasks (polishing replies, summarizing and
 * classifying tickets):
 * Claude Haiku 5.5, the cheapest current Claude model, which does them well.
 */
export const FAST_MODEL = 'fast';

/** Claude Haiku 5.5's prices, in US dollars per million tokens. */
const HAIKU_PRICING = { input: 0.1, output: 0.5, cachedInput: 0.01 };

const logger = new Logger('Ai');

/** Logs each model call's tokens and cost (for cost tracking). */
export function logAiUsage(event: AiUsageEvent): void {
  logger.log(
    `${event.label ?? 'call'} on ${event.model.modelId}: ` +
      `${event.usage.inputTokens} in / ${event.usage.outputTokens} out tokens` +
      (event.cost === undefined ? '' : `, $${event.cost.toFixed(6)}`),
  );
}

/**
 * `AiModule`'s options. Without an API key the models still exist (so the
 * app starts), and features check `ANTHROPIC_API_KEY` before calling them.
 */
export function aiOptions(apiKey: string | undefined): AiModuleOptions {
  const anthropic = createAnthropic({ apiKey: apiKey ?? 'unset' });
  return {
    models: {
      [FAST_MODEL]: {
        model: anthropic('claude-haiku-5-5'),
        pricing: HAIKU_PRICING,
      },
    },
    defaults: { timeout: '30s', retry: { attempts: 2 } },
    onUsage: logAiUsage,
  };
}
