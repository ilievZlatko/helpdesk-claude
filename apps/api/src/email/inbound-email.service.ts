import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  InboundEmailOutcome,
  MessageDirection,
  MessageSenderType,
  TICKET_SUBJECT_MAX,
  TicketStatus,
  truncateText,
  type InboundEmailResponse,
} from '@helpdesk/shared';
import { Prisma } from '../generated/prisma/client.js';
import { JobsService } from '../jobs/jobs.service.js';
import { CLASSIFY_TICKET_QUEUE } from '../jobs/queues.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { InboundEmail } from './inbound-email.js';

/** Prisma's unique-constraint error. */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/**
 * Turns inbound support email into tickets: a new email opens a ticket, and a
 * reply is added to the ticket it answers.
 */
@Injectable()
export class InboundEmailService {
  private readonly logger = new Logger(InboundEmailService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}

  /**
   * Stores an inbound email and reports what happened. Safe to call again
   * with the same email (webhooks are redelivered): it is stored once.
   *
   * - Automated email (out-of-office, bounces, bulk) is ignored.
   * - A reply (In-Reply-To / References naming a stored message) from the
   *   ticket's requester is added to that ticket; a resolved ticket reopens.
   * - Anything else opens a new ticket, including replies to a closed ticket
   *   (closed is final) and replies from someone other than the requester
   *   (so a forged References header can't add to another student's ticket).
   *
   * A new ticket is queued for AI classification, which runs in the
   * background: the webhook doesn't wait for it.
   */
  async receive(email: InboundEmail): Promise<InboundEmailResponse> {
    if (email.isAutomated) {
      this.logger.log(`Ignored automated email ${email.messageId}`);
      return { outcome: InboundEmailOutcome.Ignored, ticketId: null };
    }

    const duplicate = await this.findStored(email.messageId);
    if (duplicate) return duplicate;

    let result: InboundEmailResponse;
    try {
      result = await this.store(email);
    } catch (error) {
      // The same email delivered twice at once: the other request stored it.
      if (isUniqueViolation(error)) {
        const stored = await this.findStored(email.messageId);
        if (stored) return stored;
      }
      throw error;
    }

    if (result.outcome === InboundEmailOutcome.Created && result.ticketId) {
      await this.enqueueClassification(result.ticketId);
    }
    return result;
  }

  /**
   * Queues the new ticket for classification. The ticket is already saved,
   * so a failure here only leaves it unclassified (agents can still set the
   * category); it doesn't fail the webhook, whose redelivery would be a
   * duplicate anyway.
   */
  private async enqueueClassification(ticketId: string): Promise<void> {
    try {
      await this.jobs.send(CLASSIFY_TICKET_QUEUE, { ticketId });
    } catch (error) {
      this.logger.error(
        `Could not queue ticket ${ticketId} for classification: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async findStored(
    messageId: string,
  ): Promise<InboundEmailResponse | null> {
    const message = await this.prisma.message.findUnique({
      where: { messageId },
      select: { ticketId: true },
    });
    return message
      ? { outcome: InboundEmailOutcome.Duplicate, ticketId: message.ticketId }
      : null;
  }

  private store(email: InboundEmail): Promise<InboundEmailResponse> {
    const message = {
      direction: MessageDirection.Inbound,
      senderType: MessageSenderType.Customer,
      messageId: email.messageId,
      inReplyTo: email.inReplyTo,
      references: email.references,
      fromEmail: email.fromEmail,
      fromName: email.fromName,
      subject: email.subject,
      textBody: email.textBody,
      htmlBody: email.htmlBody,
      headers: email.headers as unknown as Prisma.InputJsonValue,
      attachments: email.attachments as unknown as Prisma.InputJsonValue,
      sentAt: email.sentAt,
    } satisfies Prisma.MessageCreateWithoutTicketInput;

    return this.prisma.$transaction(async (tx) => {
      const ticket = await this.findThreadTicket(tx, email);

      if (ticket && ticket.status !== TicketStatus.Closed) {
        await tx.message.create({ data: { ...message, ticketId: ticket.id } });
        await tx.ticket.update({
          where: { id: ticket.id },
          data: {
            updatedAt: new Date(),
            ...(ticket.status === TicketStatus.Resolved && {
              status: TicketStatus.Open,
              resolvedAt: null,
            }),
          },
        });
        return { outcome: InboundEmailOutcome.Appended, ticketId: ticket.id };
      }

      const created = await tx.ticket.create({
        data: {
          // The email keeps the full subject; the ticket's is cut to fit.
          subject: truncateText(email.subject, TICKET_SUBJECT_MAX),
          requesterEmail: email.fromEmail,
          requesterName: email.fromName,
          messages: { create: message },
        },
        select: { id: true },
      });
      return { outcome: InboundEmailOutcome.Created, ticketId: created.id };
    });
  }

  /**
   * The ticket this email replies to, if any: the most recent stored message
   * among In-Reply-To and References, when the sender is that ticket's
   * requester.
   */
  private async findThreadTicket(
    tx: Prisma.TransactionClient,
    email: InboundEmail,
  ): Promise<{ id: string; status: TicketStatus } | null> {
    const ids = [
      ...new Set([
        ...(email.inReplyTo ? [email.inReplyTo] : []),
        ...email.references,
      ]),
    ];
    if (ids.length === 0) return null;

    const parent = await tx.message.findFirst({
      where: {
        messageId: { in: ids },
        ticket: { requesterEmail: email.fromEmail },
      },
      orderBy: { createdAt: 'desc' },
      select: { ticket: { select: { id: true, status: true } } },
    });
    return parent?.ticket ?? null;
  }
}
