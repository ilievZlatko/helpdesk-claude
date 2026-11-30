import {
  InboundEmailOutcome,
  inboundEmailResponseSchema,
} from '../inbound-email.js';

describe('inboundEmailResponseSchema', () => {
  it('accepts a created ticket', () => {
    expect(
      inboundEmailResponseSchema.parse({
        outcome: InboundEmailOutcome.Created,
        ticketId: 't_1',
      }),
    ).toEqual({ outcome: 'created', ticketId: 't_1' });
  });

  it('accepts an ignored email without a ticket', () => {
    expect(
      inboundEmailResponseSchema.safeParse({
        outcome: InboundEmailOutcome.Ignored,
        ticketId: null,
      }).success,
    ).toBe(true);
  });

  it('rejects an unknown outcome', () => {
    expect(
      inboundEmailResponseSchema.safeParse({
        outcome: 'queued',
        ticketId: null,
      }).success,
    ).toBe(false);
  });
});
