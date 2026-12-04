import { Logger } from '@nestjs/common';
import type { AiModelDefinition, AiUsageEvent } from '@nestjs/ai';
import { aiOptions, FAST_MODEL, logAiUsage } from './ai-options.js';

describe('aiOptions', () => {
  it('registers Claude Haiku 5.5 as the fast model, with its pricing', () => {
    const options = aiOptions('sk-test');
    const fast = options.models?.[FAST_MODEL] as AiModelDefinition;

    expect(fast.model).toMatchObject({ modelId: 'claude-haiku-5-5' });
    expect(fast.pricing).toMatchObject({ input: 0.1, output: 0.5 });
    expect(options.onUsage).toBe(logAiUsage);
  });

  it('still builds without an API key', () => {
    expect(aiOptions(undefined).models).toHaveProperty(FAST_MODEL);
  });
});

describe('logAiUsage', () => {
  const event = {
    label: 'polish-reply',
    model: { provider: 'anthropic', modelId: 'claude-haiku-5-5' },
    usage: { inputTokens: 120, outputTokens: 80 },
  } as AiUsageEvent;

  it('logs the tokens and the cost', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});

    logAiUsage({ ...event, cost: 0.000052 });
    logAiUsage({ ...event, label: undefined });

    expect(log).toHaveBeenNthCalledWith(
      1,
      'polish-reply on claude-haiku-5-5: 120 in / 80 out tokens, $0.000052',
    );
    expect(log).toHaveBeenNthCalledWith(
      2,
      'call on claude-haiku-5-5: 120 in / 80 out tokens',
    );
    log.mockRestore();
  });
});
