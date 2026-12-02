import {
  MessageDeliveryStatus,
  MessageDirection,
  MessageSenderType,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@helpdesk/shared';
import {
  MessageDeliveryStatus as PrismaMessageDeliveryStatus,
  MessageDirection as PrismaMessageDirection,
  MessageSenderType as PrismaMessageSenderType,
  TicketCategory as PrismaTicketCategory,
  TicketPriority as PrismaTicketPriority,
  TicketStatus as PrismaTicketStatus,
} from '../generated/prisma/enums.js';

// The shared enums are what the code uses; the Prisma enums are what the
// database stores. They must list the same values.
describe.each([
  ['TicketStatus', TicketStatus, PrismaTicketStatus],
  ['TicketCategory', TicketCategory, PrismaTicketCategory],
  ['TicketPriority', TicketPriority, PrismaTicketPriority],
  ['MessageDirection', MessageDirection, PrismaMessageDirection],
  ['MessageSenderType', MessageSenderType, PrismaMessageSenderType],
  ['MessageDeliveryStatus', MessageDeliveryStatus, PrismaMessageDeliveryStatus],
])('%s', (_, shared, prisma) => {
  // Same order too: Postgres sorts enums in declaration order (priority
  // sorting relies on it).
  it('matches the Prisma enum, in order', () => {
    expect(Object.values(shared)).toEqual(Object.values(prisma));
  });
});
