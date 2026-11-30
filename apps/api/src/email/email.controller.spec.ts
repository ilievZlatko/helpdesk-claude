import { InboundEmailOutcome } from '@helpdesk/shared';
import { EmailController } from './email.controller.js';
import type { InboundEmailService } from './inbound-email.service.js';
import { postmarkInboundSchema } from './postmark-inbound.schema.js';

describe('EmailController', () => {
  it('stores the normalized email and returns the outcome', async () => {
    const receive = vi.fn().mockResolvedValue({
      outcome: InboundEmailOutcome.Created,
      ticketId: 't_1',
    });
    const controller = new EmailController({
      receive,
    } as unknown as InboundEmailService);

    const body = postmarkInboundSchema.parse({
      MessageID: 'pm-1',
      FromFull: { Email: 'Student@Uni.edu' },
      Subject: 'Help',
    });
    await expect(controller.receive(body)).resolves.toEqual({
      outcome: 'created',
      ticketId: 't_1',
    });
    expect(receive).toHaveBeenCalledWith(
      expect.objectContaining({
        fromEmail: 'student@uni.edu',
        subject: 'Help',
        messageId: '<pm-1@inbound.postmarkapp.com>',
      }),
    );
  });
});
