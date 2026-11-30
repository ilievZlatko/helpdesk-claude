import { Inject, Injectable } from '@nestjs/common';
import {
  MessageDirection,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UNCLASSIFIED,
  UserRole,
  type DashboardPeriod,
  type DashboardStats,
} from '@helpdesk/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { activeUserWhere } from '../tickets/tickets.service.js';
import {
  dashboardWindow,
  windowDates,
  type DashboardWindow,
} from './dashboard-period.js';

/** Timestamps are stored as UTC `timestamp` (no zone): compare as such. */
const ts = (date: Date) => date.toISOString();

type DayCount = { date: string; count: number };
type Medians = { current: number | null; previous: number | null };

/** Rounds a median in minutes; Postgres returns null when there is no data. */
function minutes(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

/**
 * The statistics behind the home page dashboard. Period figures cover the
 * last N UTC days (today included) and compare with the N days before;
 * "open" figures are the state right now.
 */
@Injectable()
export class DashboardService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async stats(
    days: DashboardPeriod,
    now = new Date(),
  ): Promise<DashboardStats> {
    const window = dashboardWindow(days, now);
    const [
      backlog,
      newTickets,
      previousNewTickets,
      unassigned,
      oldestUnassigned,
      firstResponse,
      resolution,
      created,
      resolved,
      categories,
      agents,
      needsAttention,
    ] = await Promise.all([
      this.prisma.ticket.groupBy({
        by: ['priority'],
        where: { status: TicketStatus.Open },
        _count: { _all: true },
      }),
      this.countCreated(window.from, window.to),
      this.countCreated(window.previousFrom, window.from),
      this.prisma.ticket.count({
        where: { status: TicketStatus.Open, assigneeId: null },
      }),
      this.prisma.ticket.findFirst({
        where: { status: TicketStatus.Open, assigneeId: null },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      this.firstResponseMedians(window),
      this.resolutionMedians(window),
      this.countByDay('createdAt', window),
      this.countByDay('resolvedAt', window),
      this.prisma.ticket.groupBy({
        by: ['category'],
        where: { createdAt: { gte: window.from, lt: window.to } },
        _count: { _all: true },
      }),
      this.agentWorkload(window, now),
      this.prisma.ticket.findMany({
        where: {
          status: TicketStatus.Open,
          priority: { in: [TicketPriority.Urgent, TicketPriority.High] },
          messages: { none: { direction: MessageDirection.Outbound } },
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        take: 5,
        select: {
          id: true,
          subject: true,
          priority: true,
          requesterName: true,
          requesterEmail: true,
          createdAt: true,
          assignee: { select: { id: true, name: true } },
        },
      }),
    ]);

    const openBy = (priority: TicketPriority) =>
      backlog.find((row) => row.priority === priority)?._count._all ?? 0;
    const createdBy = new Map(created.map((row) => [row.date, row.count]));
    const resolvedBy = new Map(resolved.map((row) => [row.date, row.count]));

    return {
      period: {
        days,
        from: window.from.toISOString(),
        to: window.to.toISOString(),
      },
      open: {
        total: backlog.reduce((sum, row) => sum + row._count._all, 0),
        urgent: openBy(TicketPriority.Urgent),
        high: openBy(TicketPriority.High),
      },
      newTickets: { count: newTickets, previousCount: previousNewTickets },
      unassigned: {
        count: unassigned,
        oldestCreatedAt: oldestUnassigned?.createdAt.toISOString() ?? null,
      },
      firstResponse: {
        minutes: firstResponse.current,
        previousMinutes: firstResponse.previous,
      },
      resolution: {
        minutes: resolution.current,
        previousMinutes: resolution.previous,
      },
      volume: windowDates(window).map((date) => ({
        date,
        created: createdBy.get(date) ?? 0,
        resolved: resolvedBy.get(date) ?? 0,
      })),
      backlogByPriority: Object.values(TicketPriority).map((priority) => ({
        priority,
        count: openBy(priority),
      })),
      categories: (
        [...Object.values(TicketCategory), UNCLASSIFIED] as const
      ).map((category) => ({
        category,
        count:
          categories.find((row) => (row.category ?? UNCLASSIFIED) === category)
            ?._count._all ?? 0,
      })),
      agents,
      needsAttention: needsAttention.map(({ createdAt, ...ticket }) => ({
        ...ticket,
        createdAt: createdAt.toISOString(),
      })),
    };
  }

  private countCreated(from: Date, to: Date): Promise<number> {
    return this.prisma.ticket.count({
      where: { createdAt: { gte: from, lt: to } },
    });
  }

  /** Tickets per UTC day of the window, by when they were created/resolved. */
  private async countByDay(
    column: 'createdAt' | 'resolvedAt',
    { from, to }: DashboardWindow,
  ): Promise<DayCount[]> {
    // The column name can't be a bind parameter; it is one of two literals.
    return column === 'createdAt'
      ? this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS date,
                 count(*)::int AS count
          FROM ticket
          WHERE "createdAt" >= ${ts(from)}::timestamp
            AND "createdAt" < ${ts(to)}::timestamp
          GROUP BY 1`
      : this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(date_trunc('day', "resolvedAt"), 'YYYY-MM-DD') AS date,
                 count(*)::int AS count
          FROM ticket
          WHERE "resolvedAt" >= ${ts(from)}::timestamp
            AND "resolvedAt" < ${ts(to)}::timestamp
          GROUP BY 1`;
  }

  /**
   * Median minutes from arrival to the first agent reply, for tickets created
   * in the period and in the previous one (unanswered tickets left out).
   */
  private async firstResponseMedians({
    from,
    to,
    previousFrom,
  }: DashboardWindow): Promise<Medians> {
    const [row] = await this.prisma.$queryRaw<Medians[]>`
      SELECT
        percentile_cont(0.5) WITHIN GROUP (ORDER BY waited)
          FILTER (WHERE created >= ${ts(from)}::timestamp) AS current,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY waited)
          FILTER (WHERE created < ${ts(from)}::timestamp) AS previous
      FROM (
        SELECT t."createdAt" AS created,
               extract(epoch FROM (min(m."createdAt") - t."createdAt")) / 60 AS waited
        FROM ticket t
        JOIN message m ON m."ticketId" = t.id AND m.direction = 'outbound'
        WHERE t."createdAt" >= ${ts(previousFrom)}::timestamp
          AND t."createdAt" < ${ts(to)}::timestamp
        GROUP BY t.id
      ) replied`;
    return { current: minutes(row!.current), previous: minutes(row!.previous) };
  }

  /** Median minutes from arrival to resolution, by when tickets were resolved. */
  private async resolutionMedians({
    from,
    to,
    previousFrom,
  }: DashboardWindow): Promise<Medians> {
    const [row] = await this.prisma.$queryRaw<Medians[]>`
      SELECT
        percentile_cont(0.5) WITHIN GROUP (ORDER BY took)
          FILTER (WHERE resolved >= ${ts(from)}::timestamp) AS current,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY took)
          FILTER (WHERE resolved < ${ts(from)}::timestamp) AS previous
      FROM (
        SELECT "resolvedAt" AS resolved,
               extract(epoch FROM ("resolvedAt" - "createdAt")) / 60 AS took
        FROM ticket
        WHERE "resolvedAt" >= ${ts(previousFrom)}::timestamp
          AND "resolvedAt" < ${ts(to)}::timestamp
      ) done`;
    return { current: minutes(row!.current), previous: minutes(row!.previous) };
  }

  /**
   * Open tickets assigned to each active user now, and how many they
   * resolved in the period. Every agent is listed; admins only when they
   * have tickets. Busiest first.
   */
  private async agentWorkload(window: DashboardWindow, now: Date) {
    const [users, open, resolved] = await Promise.all([
      this.prisma.user.findMany({
        where: activeUserWhere(now),
        select: { id: true, name: true, role: true },
      }),
      this.prisma.ticket.groupBy({
        by: ['assigneeId'],
        where: { status: TicketStatus.Open, assigneeId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.ticket.groupBy({
        by: ['assigneeId'],
        where: {
          assigneeId: { not: null },
          resolvedAt: { gte: window.from, lt: window.to },
        },
        _count: { _all: true },
      }),
    ]);
    const count = (rows: typeof open, id: string) =>
      rows.find((row) => row.assigneeId === id)?._count._all ?? 0;
    return users
      .map(({ id, name, role }) => ({
        id,
        name,
        role,
        open: count(open, id),
        resolved: count(resolved, id),
      }))
      .filter(
        (user) =>
          user.role === UserRole.Agent || user.open > 0 || user.resolved > 0,
      )
      .sort(
        (a, b) =>
          b.open - a.open ||
          b.resolved - a.resolved ||
          a.name.localeCompare(b.name),
      )
      .map(({ role: _role, ...user }) => user);
  }
}
