import { Inject, Injectable } from '@nestjs/common';
import {
  AssigneeFilter,
  TicketSortField,
  UNCLASSIFIED,
  type TicketAssignee,
  type TicketListItem,
  type TicketListQuery,
  type TicketListResponse,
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
}
