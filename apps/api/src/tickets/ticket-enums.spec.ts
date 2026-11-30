import {
  MessageDirection,
  TicketCategory,
  TicketStatus,
} from '@helpdesk/shared';
import {
  MessageDirection as PrismaMessageDirection,
  TicketCategory as PrismaTicketCategory,
  TicketStatus as PrismaTicketStatus,
} from '../generated/prisma/enums.js';

// The shared enums are what the code uses; the Prisma enums are what the
// database stores. They must list the same values.
describe.each([
  ['TicketStatus', TicketStatus, PrismaTicketStatus],
  ['TicketCategory', TicketCategory, PrismaTicketCategory],
  ['MessageDirection', MessageDirection, PrismaMessageDirection],
])('%s', (_, shared, prisma) => {
  it('matches the Prisma enum', () => {
    expect(Object.values(shared).sort()).toEqual(Object.values(prisma).sort());
  });
});
