import {
  MessageDirection,
  TicketCategory,
  TicketStatus,
  messageDirectionSchema,
  ticketCategorySchema,
  ticketStatusSchema,
} from '../ticket.js';

describe('ticket enums', () => {
  it('lists the ticket statuses', () => {
    expect(Object.values(TicketStatus)).toEqual(['open', 'resolved', 'closed']);
    expect(ticketStatusSchema.safeParse('pending').success).toBe(false);
  });

  it('lists the ticket categories', () => {
    expect(Object.values(TicketCategory)).toEqual([
      'general_question',
      'technical_question',
      'refund_request',
    ]);
    expect(ticketCategorySchema.safeParse('billing').success).toBe(false);
  });

  it('lists the message directions', () => {
    expect(messageDirectionSchema.options).toEqual(
      Object.values(MessageDirection),
    );
  });
});
