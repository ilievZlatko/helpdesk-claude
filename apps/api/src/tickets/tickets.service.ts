import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import {
  AssigneeFilter,
  canChangeStatus,
  TicketSortField,
  TicketStatus,
  UNCLASSIFIED,
  messageAttachmentSchema,
  type TicketAssignee,
  type TicketDetail,
  type TicketListItem,
  type TicketListQuery,
  type TicketListResponse,
  type TicketUpdateInput,
} from '@helpdesk/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const listItemSelect = {
  id: true,
  subject: true,
  status: true,
  priority: true,
  category: true,
  requesterEmail: true,
  requesterName: true,
  createdAt: true,
  updatedAt: true,
  assignee: { select: { id: true, name: true } },
  _count: { select: { messages: true } },
} satisfies Prisma.TicketSelect;

type ListItemRow = Prisma.TicketGetPayload<{ select: typeof listItemSelect }>;

function toListItem({
  _count,
  createdAt,
  updatedAt,
  ...ticket
}: ListItemRow): TicketListItem {
  return {
    ...ticket,
    messageCount: _count.messages,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export const detailSelect = {
  ...listItemSelect,
  resolvedAt: true,
  closedAt: true,
  messages: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      direction: true,
      senderType: true,
      fromEmail: true,
      fromName: true,
      subject: true,
      textBody: true,
      attachments: true,
      deliveryStatus: true,
      sentAt: true,
      createdAt: true,
      author: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.TicketSelect;

type DetailRow = Prisma.TicketGetPayload<{ select: typeof detailSelect }>;

const attachmentsSchema = z.array(messageAttachmentSchema);

/**
 * The stored attachment metadata; anything that isn't the expected shape
 * (e.g. rows from before it was stored) counts as none.
 */
function toAttachments(value: Prisma.JsonValue | null) {
  const parsed = attachmentsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** A ticket row with its thread as `TicketDetail`. */
export function toDetail({
  messages,
  resolvedAt,
  closedAt,
  ...ticket
}: DetailRow): TicketDetail {
  return {
    ...toListItem(ticket),
    resolvedAt: resolvedAt?.toISOString() ?? null,
    closedAt: closedAt?.toISOString() ?? null,
    messages: messages.map(
      ({ attachments, sentAt, createdAt, ...message }) => ({
        ...message,
        attachments: toAttachments(attachments),
        // The Date header when the email had one, else when it arrived.
        sentAt: (sentAt ?? createdAt).toISOString(),
      }),
    ),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The Prisma filter for a list query. `userId` resolves `assignee=me`, and
 * `now` anchors `createdWithin`.
 */
export function ticketListWhere(
  query: TicketListQuery,
  userId: string,
  now = new Date(),
): Prisma.TicketWhereInput {
  const { status, priority, category, assignee, createdWithin, search } = query;
  const where: Prisma.TicketWhereInput = {};
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (category) where.category = category === UNCLASSIFIED ? null : category;
  if (assignee) {
    where.assigneeId =
      assignee === AssigneeFilter.Me
        ? userId
        : assignee === AssigneeFilter.Unassigned
          ? null
          : assignee;
  }
  if (createdWithin) {
    where.createdAt = { gte: new Date(now.getTime() - createdWithin * DAY_MS) };
  }
  if (search) {
    const contains = { contains: search, mode: 'insensitive' } as const;
    where.OR = [
      { subject: contains },
      { requesterEmail: contains },
      { requesterName: contains },
    ];
  }
  return where;
}

/** How each sort field orders tickets. */
function sortOrder(
  sort: TicketListQuery['sort'],
  order: TicketListQuery['order'],
): Prisma.TicketOrderByWithRelationInput {
  switch (sort) {
    // Groups in the enum's declaration order (Postgres sorts enums that
    // way), with unclassified tickets last either way.
    case TicketSortField.Category:
      return { category: { sort: order, nulls: 'last' } };
    case TicketSortField.Assignee:
      return { assignee: { name: order } };
    default:
      return { [sort]: order };
  }
}

/**
 * The order for a list query: the chosen column, then newest first, then id,
 * so pages never overlap or skip tickets that tie.
 */
export function ticketListOrderBy({
  sort,
  order,
}: TicketListQuery): Prisma.TicketOrderByWithRelationInput[] {
  const orderBy = [sortOrder(sort, order)];
  if (sort !== TicketSortField.CreatedAt) orderBy.push({ createdAt: 'desc' });
  orderBy.push({ id: 'desc' });
  return orderBy;
}

/**
 * Users who can work on tickets: not deleted, and not deactivated (a ban
 * whose expiry has passed doesn't count).
 */
export function activeUserWhere(now: Date): Prisma.UserWhereInput {
  return {
    deletedAt: null,
    OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }],
  };
}

@Injectable()
export class TicketsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Everyone a ticket can be assigned to: users who aren't deleted or
   * deactivated (a ban that has expired doesn't count), sorted by name.
   */
  async assignees(now = new Date()): Promise<TicketAssignee[]> {
    return this.prisma.user.findMany({
      where: activeUserWhere(now),
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  /** One page of tickets matching the query, and how many match in all. */
  async list(
    query: TicketListQuery,
    userId: string,
  ): Promise<TicketListResponse> {
    const where = ticketListWhere(query, userId);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.ticket.count({ where }),
      this.prisma.ticket.findMany({
        where,
        orderBy: ticketListOrderBy(query),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: listItemSelect,
      }),
    ]);
    return {
      tickets: rows.map(toListItem),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** One ticket with its thread (oldest first), or null if there's none. */
  async findOne(id: string): Promise<TicketDetail | null> {
    const row = await this.prisma.ticket.findUnique({
      where: { id },
      select: detailSelect,
    });
    return row && toDetail(row);
  }

  /**
   * Changes a ticket's assignee, status and/or category and returns it with
   * its thread. A status change must follow `TICKET_STATUS_TRANSITIONS` and
   * stamps the ticket: resolving sets `resolvedAt`, reopening clears it, and
   * closing sets `closedAt`. Setting the status it already has changes
   * nothing.
   *
   * Throws `NotFoundException` for an unknown ticket, `BadRequestException`
   * for an assignee who doesn't exist or is deleted or deactivated, and
   * `ConflictException` for a status change that isn't allowed.
   */
  async update(
    id: string,
    { assigneeId, status, category }: TicketUpdateInput,
    now = new Date(),
  ): Promise<TicketDetail> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.ticket.findUnique({
        where: { id },
        select: { status: true },
      });
      if (!current) throw new NotFoundException('Ticket not found');

      const data: Prisma.TicketUncheckedUpdateInput = {};
      if (assigneeId !== undefined) {
        if (assigneeId) {
          const assignee = await tx.user.findFirst({
            where: { id: assigneeId, ...activeUserWhere(now) },
            select: { id: true },
          });
          if (!assignee) {
            throw new BadRequestException(
              'This user cannot be assigned tickets.',
            );
          }
        }
        data.assigneeId = assigneeId;
      }
      if (category) data.category = category;
      if (status && status !== current.status) {
        if (!canChangeStatus(current.status, status)) {
          throw new ConflictException(
            `A ${current.status} ticket cannot be changed to ${status}.`,
          );
        }
        data.status = status;
        if (status === TicketStatus.Resolved) data.resolvedAt = now;
        if (status === TicketStatus.Open) data.resolvedAt = null;
        if (status === TicketStatus.Closed) data.closedAt = now;
      }

      return toDetail(
        await tx.ticket.update({ where: { id }, data, select: detailSelect }),
      );
    });
  }
}
