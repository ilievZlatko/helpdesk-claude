import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MessageDeliveryStatus,
  MessageDirection,
  MessageSenderType,
  TicketStatus,
  type TicketDetail,
} from '@helpdesk/shared';
import { DEV_SUPPORT_EMAIL, type Env } from '../config/env.js';
import { textToHtml } from '../email/text-to-html.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { detailSelect, toDetail } from './tickets.service.js';

/** The subject of a reply: the thread's subject, with one "Re: " in front. */
export function replySubject(subject: string): string {
  return /^re:/i.test(subject.trim())
    ? subject.trim()
    : `Re: ${subject.trim()}`;
}

/** A display name as an email header phrase, quoted when it needs to be. */
function mailbox(email: string, name: string | null): string {
  if (!name) return email;
  const phrase = /^[\w !#$%&'*+\-/=?^`{|}~]+$/.test(name)
    ? name
    : `"${name.replace(/["\\]/g, '\\$&')}"`;
  return `${phrase} <${email}>`;
}

/**
 * Agents' replies to tickets. A reply is stored as an outbound message,
 * threaded like a real email reply, and waits as `pending` until sending
 * email exists (plan 4.9) picks it up.
 */
@Injectable()
export class TicketRepliesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Adds `authorId`'s reply to the ticket and returns the ticket with its
   * thread. The reply answers the thread's latest message (In-Reply-To,
   * References), so the student's answer threads back to this ticket. An
   * unassigned ticket is assigned to the agent who replied.
   *
   * Throws `NotFoundException` for an unknown ticket and `ConflictException`
   * for a closed one (closed is final).
   */
  async reply(
    id: string,
    body: string,
    authorId: string,
    now = new Date(),
  ): Promise<TicketDetail> {
    const from =
      this.config.get('SUPPORT_EMAIL', { infer: true }) ?? DEV_SUPPORT_EMAIL;
    const fromName = this.config.get('SUPPORT_NAME', { infer: true });

    return this.prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id },
        select: {
          subject: true,
          status: true,
          assigneeId: true,
          requesterEmail: true,
          requesterName: true,
        },
      });
      if (!ticket) throw new NotFoundException('Ticket not found');
      if (ticket.status === TicketStatus.Closed) {
        throw new ConflictException('A closed ticket cannot get replies.');
      }

      const thread = { where: { ticketId: id } } as const;
      const [first, last] = await Promise.all([
        tx.message.findFirst({
          ...thread,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { subject: true },
        }),
        tx.message.findFirst({
          ...thread,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { messageId: true, references: true },
        }),
      ]);

      // The full subject (the ticket's may be shortened) and the chain of
      // Message-IDs the reply answers (RFC 5322: the parent's References,
      // then the parent).
      const subject = replySubject(first?.subject ?? ticket.subject);
      const inReplyTo = last?.messageId ?? null;
      const references = inReplyTo
        ? [...(last?.references ?? []), inReplyTo]
        : [];
      const messageId = `<${randomUUID()}@${from.split('@')[1]}>`;

      await tx.message.create({
        data: {
          ticketId: id,
          direction: MessageDirection.Outbound,
          senderType: MessageSenderType.Agent,
          messageId,
          inReplyTo,
          references,
          fromEmail: from,
          fromName,
          subject,
          textBody: body,
          htmlBody: textToHtml(body),
          headers: [
            { name: 'From', value: mailbox(from, fromName) },
            {
              name: 'To',
              value: mailbox(ticket.requesterEmail, ticket.requesterName),
            },
            { name: 'Subject', value: subject },
            { name: 'Message-ID', value: messageId },
            ...(inReplyTo
              ? [
                  { name: 'In-Reply-To', value: inReplyTo },
                  { name: 'References', value: references.join(' ') },
                ]
              : []),
          ] satisfies Prisma.InputJsonValue,
          attachments: [],
          authorId,
          deliveryStatus: MessageDeliveryStatus.Pending,
          createdAt: now,
        },
      });

      return toDetail(
        await tx.ticket.update({
          where: { id },
          data: {
            updatedAt: now,
            ...(!ticket.assigneeId && { assigneeId: authorId }),
          },
          select: detailSelect,
        }),
      );
    });
  }
}
