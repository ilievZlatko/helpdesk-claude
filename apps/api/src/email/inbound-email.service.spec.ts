import {
  InboundEmailOutcome,
  TICKET_DESCRIPTION_MAX,
  TICKET_SUBJECT_MAX,
  TicketStatus,
} from '@helpdesk/shared';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { InboundEmail } from './inbound-email.js';
import { InboundEmailService } from './inbound-email.service.js';

const email: InboundEmail = {
  messageId: '<reply@uni.edu>',
  inReplyTo: '<b@helpdesk>',
  references: ['<a@uni.edu>', '<b@helpdesk>'],
  fromEmail: 'student@uni.edu',
  fromName: 'Alan Turing',
  subject: 'Re: Cannot log in',
  textBody: 'Still broken',
  htmlBody: null,
  headers: [{ name: 'Message-ID', value: '<reply@uni.edu>' }],
  attachments: [],
  sentAt: null,
  isAutomated: false,
};

const uniqueViolation = new Prisma.PrismaClientKnownRequestError(
  'Unique constraint failed',
  { code: 'P2002', clientVersion: '7' },
);

describe('InboundEmailService', () => {
  const findUnique = vi.fn();
  const tx = {
    message: { findFirst: vi.fn(), create: vi.fn() },
    ticket: { create: vi.fn(), update: vi.fn() },
  };
  const service = new InboundEmailService({
    message: { findUnique },
    $transaction: (fn: (client: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);

  beforeEach(() => {
    vi.resetAllMocks();
    findUnique.mockResolvedValue(null);
    tx.message.findFirst.mockResolvedValue(null);
    tx.ticket.create.mockResolvedValue({ id: 't_new' });
  });

  it('ignores automated email without storing it', async () => {
    await expect(
      service.receive({ ...email, isAutomated: true }),
    ).resolves.toEqual({
      outcome: InboundEmailOutcome.Ignored,
      ticketId: null,
    });
    expect(findUnique).not.toHaveBeenCalled();
    expect(tx.ticket.create).not.toHaveBeenCalled();
  });

  it('reports an email it already stored as a duplicate', async () => {
    findUnique.mockResolvedValue({ ticketId: 't_1' });
    await expect(service.receive(email)).resolves.toEqual({
      outcome: InboundEmailOutcome.Duplicate,
      ticketId: 't_1',
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { messageId: '<reply@uni.edu>' },
      select: { ticketId: true },
    });
    expect(tx.ticket.create).not.toHaveBeenCalled();
  });

  it('opens a ticket for a new email', async () => {
    const first = { ...email, inReplyTo: null, references: [] };
    await expect(service.receive(first)).resolves.toEqual({
      outcome: InboundEmailOutcome.Created,
      ticketId: 't_new',
    });
    expect(tx.message.findFirst).not.toHaveBeenCalled();
    expect(tx.ticket.create).toHaveBeenCalledWith({
      data: {
        subject: 'Re: Cannot log in',
        description: 'Still broken',
        requesterEmail: 'student@uni.edu',
        requesterName: 'Alan Turing',
        messages: {
          create: expect.objectContaining({
            direction: 'inbound',
            messageId: '<reply@uni.edu>',
            textBody: 'Still broken',
          }),
        },
      },
      select: { id: true },
    });
  });

  it('cuts a long subject and body to fit the ticket, keeping the email whole', async () => {
    const subject = `Help ${'x'.repeat(300)}`;
    const textBody = 'y'.repeat(TICKET_DESCRIPTION_MAX + 10);
    await service.receive({
      ...email,
      inReplyTo: null,
      references: [],
      subject,
      textBody,
    });
    const { data } = tx.ticket.create.mock.calls[0]![0];
    expect(data.subject).toHaveLength(TICKET_SUBJECT_MAX);
    expect(data.subject).toMatch(/^Help x+…$/);
    expect(data.description).toHaveLength(TICKET_DESCRIPTION_MAX);
    expect(data.messages.create).toMatchObject({ subject, textBody });
  });

  it('gives an HTML-only email an empty description', async () => {
    await service.receive({
      ...email,
      inReplyTo: null,
      references: [],
      textBody: null,
      htmlBody: '<p>Hi</p>',
    });
    expect(tx.ticket.create.mock.calls[0]![0].data.description).toBe('');
  });

  it("looks up the thread among the sender's tickets", async () => {
    await service.receive(email);
    expect(tx.message.findFirst).toHaveBeenCalledWith({
      where: {
        messageId: { in: ['<b@helpdesk>', '<a@uni.edu>'] },
        ticket: { requesterEmail: 'student@uni.edu' },
      },
      orderBy: { createdAt: 'desc' },
      select: { ticket: { select: { id: true, status: true } } },
    });
    // No match: a new ticket.
    expect(tx.ticket.create).toHaveBeenCalled();
  });

  it('adds a reply to an open ticket', async () => {
    tx.message.findFirst.mockResolvedValue({
      ticket: { id: 't_1', status: TicketStatus.Open },
    });
    await expect(service.receive(email)).resolves.toEqual({
      outcome: InboundEmailOutcome.Appended,
      ticketId: 't_1',
    });
    expect(tx.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ticketId: 't_1',
        messageId: '<reply@uni.edu>',
      }),
    });
    expect(tx.ticket.update).toHaveBeenCalledWith({
      where: { id: 't_1' },
      data: { updatedAt: expect.any(Date) },
    });
    expect(tx.ticket.create).not.toHaveBeenCalled();
  });

  it('reopens a resolved ticket', async () => {
    tx.message.findFirst.mockResolvedValue({
      ticket: { id: 't_1', status: TicketStatus.Resolved },
    });
    await service.receive(email);
    expect(tx.ticket.update).toHaveBeenCalledWith({
      where: { id: 't_1' },
      data: {
        updatedAt: expect.any(Date),
        status: TicketStatus.Open,
        resolvedAt: null,
      },
    });
  });

  it('opens a new ticket for a reply to a closed one', async () => {
    tx.message.findFirst.mockResolvedValue({
      ticket: { id: 't_1', status: TicketStatus.Closed },
    });
    await expect(service.receive(email)).resolves.toEqual({
      outcome: InboundEmailOutcome.Created,
      ticketId: 't_new',
    });
    expect(tx.message.create).not.toHaveBeenCalled();
  });

  it('reports a duplicate when a concurrent delivery stored it first', async () => {
    tx.ticket.create.mockRejectedValue(uniqueViolation);
    findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ticketId: 't_other' });
    await expect(
      service.receive({ ...email, references: [], inReplyTo: null }),
    ).resolves.toEqual({
      outcome: InboundEmailOutcome.Duplicate,
      ticketId: 't_other',
    });
  });

  it('rethrows other errors', async () => {
    const error = new Error('connection lost');
    tx.ticket.create.mockRejectedValue(error);
    await expect(service.receive(email)).rejects.toBe(error);
  });

  it('rethrows a unique violation it cannot explain', async () => {
    tx.ticket.create.mockRejectedValue(uniqueViolation);
    await expect(service.receive(email)).rejects.toBe(uniqueViolation);
  });
});
