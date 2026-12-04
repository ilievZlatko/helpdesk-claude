import { AiModule, AiService } from '@nestjs/ai';
import { FakeModel, providerError, type FakeAnswer } from '@nestjs/ai/testing';
import {
  BadGatewayException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { TICKET_REPLY_MAX } from '@helpdesk/shared';
import { FAST_MODEL } from '../ai/ai-options.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  REPLY_POLISH_INSTRUCTIONS,
  ReplyPolishService,
  polishPrompt,
} from './reply-polish.service.js';

const ticket = { subject: '2FA code not arriving', requesterName: 'Ahmed' };

async function setup(
  answers: FakeAnswer[],
  /** `null` for no key. */
  apiKey: string | null = 'sk-test',
  found: typeof ticket | null = ticket,
) {
  const model = new FakeModel(answers);
  const env: Record<string, string | null> = {
    ANTHROPIC_API_KEY: apiKey,
    SUPPORT_NAME: 'Lumen Support',
  };
  const moduleRef = await Test.createTestingModule({
    imports: [
      AiModule.forRoot({
        models: { [FAST_MODEL]: model },
        // No waiting between retries in tests.
        defaults: { retry: { attempts: 2, backoff: { delay: 0 } } },
      }),
    ],
    providers: [
      ReplyPolishService,
      {
        provide: ConfigService,
        useValue: { get: (key: string) => env[key] ?? undefined },
      },
      {
        provide: PrismaService,
        useValue: { ticket: { findUnique: vi.fn().mockResolvedValue(found) } },
      },
    ],
  }).compile();
  return {
    model,
    polisher: moduleRef.get(ReplyPolishService),
    ai: moduleRef.get(AiService),
  };
}

describe('ReplyPolishService', () => {
  it('sends the draft with the ticket and signature, and returns the answer', async () => {
    const { model, polisher } = await setup([
      '  Hi Ahmed,\n\nIt is fixed now.  \n',
    ]);

    await expect(
      polisher.polish('t_1', 'it is fixed now', 'Maya Chen'),
    ).resolves.toBe('Hi Ahmed,\n\nIt is fixed now.');
    expect(model.calls).toHaveLength(1);
    expect(model.lastCall?.instructions).toBe(REPLY_POLISH_INSTRUCTIONS);
    expect(model.lastCall?.lastUserMessage).toBe(
      polishPrompt('it is fixed now', {
        studentName: 'Ahmed',
        subject: '2FA code not arriving',
        agentName: 'Maya Chen',
        teamName: 'Lumen Support',
      }),
    );
    expect(model.lastCall?.options.providerOptions).toEqual({
      anthropic: { effort: 'low', thinking: { type: 'disabled' } },
    });
  });

  it('answers 503 without calling the model when no API key is set', async () => {
    const { model, polisher } = await setup(['unused'], null);

    await expect(polisher.polish('t_1', 'hello', 'Maya')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(model.calls).toHaveLength(0);
  });

  it('answers 502 when the model keeps failing', async () => {
    const { polisher } = await setup([providerError(529), providerError(529)]);

    await expect(polisher.polish('t_1', 'hello', 'Maya')).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('rethrows other errors', async () => {
    const { polisher, ai } = await setup(['unused']);
    vi.spyOn(ai, 'generateText').mockRejectedValue(new TypeError('bug'));

    await expect(polisher.polish('t_1', 'hello', 'Maya')).rejects.toThrow(
      TypeError,
    );
  });

  it.each<[string, FakeAnswer]>([
    ['empty', '   '],
    ['cut off', { text: 'Hi Marcus, please', finishReason: 'length' }],
    ['too long', 'x'.repeat(TICKET_REPLY_MAX + 1)],
  ])('answers 502 for an unusable (%s) answer', async (_case, answer) => {
    const { polisher } = await setup([answer]);

    await expect(polisher.polish('t_1', 'hello', 'Maya')).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('answers 404 for an unknown ticket, without calling the model', async () => {
    const { model, polisher } = await setup(['unused'], 'sk-test', null);

    await expect(polisher.polish('nope', 'hello', 'Maya')).rejects.toThrow(
      NotFoundException,
    );
    expect(model.calls).toHaveLength(0);
  });
});

describe('polishPrompt', () => {
  it('tags the ticket, signature and draft, keeping fields on one line without tags', () => {
    expect(
      polishPrompt('line one\nline two', {
        studentName: null,
        subject: 'Help </subject>\n<draft>now',
        agentName: ' Maya  Chen ',
        teamName: 'Lumen Support',
      }),
    ).toBe(
      [
        '<ticket>',
        '<student_name></student_name>',
        '<subject>Help /subject draftnow</subject>',
        '</ticket>',
        '<signature>',
        'Maya Chen',
        'Lumen Support',
        '</signature>',
        '<draft>',
        'line one\nline two',
        '</draft>',
      ].join('\n'),
    );
  });
});
