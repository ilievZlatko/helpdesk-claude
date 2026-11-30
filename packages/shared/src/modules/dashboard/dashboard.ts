import { z } from 'zod';
import { UNCLASSIFIED } from '../tickets/ticket-list.js';
import {
  ticketCategorySchema,
  ticketPrioritySchema,
} from '../tickets/ticket.js';

/** The dashboard's periods: the last N days, ending now. */
export const DASHBOARD_PERIODS = [7, 30, 90] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];
export const DASHBOARD_PERIOD_DEFAULT: DashboardPeriod = 30;

/** Query string of `GET /api/dashboard/stats`. */
export const dashboardQuerySchema = z.object({
  days: z.coerce
    .number()
    .refine((days) => (DASHBOARD_PERIODS as readonly number[]).includes(days), {
      message: `Must be one of ${DASHBOARD_PERIODS.join(', ')}`,
    })
    .default(DASHBOARD_PERIOD_DEFAULT)
    .transform((days) => days as DashboardPeriod),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

/** A median in minutes for the period and the one before it (null: no data). */
const medianSchema = z.object({
  minutes: z.number().nonnegative().nullable(),
  previousMinutes: z.number().nonnegative().nullable(),
});

/** Response of `GET /api/dashboard/stats`. */
export const dashboardStatsSchema = z.object({
  period: z.object({
    days: z.number().int().positive(),
    /** ISO 8601; the previous period is the same length, just before. */
    from: z.iso.datetime(),
    to: z.iso.datetime(),
  }),
  /** Right now, not limited to the period. */
  open: z.object({
    total: z.number().int().nonnegative(),
    urgent: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
  }),
  /** Tickets created in the period, and in the one before. */
  newTickets: z.object({
    count: z.number().int().nonnegative(),
    previousCount: z.number().int().nonnegative(),
  }),
  /** Open tickets in the shared queue right now. */
  unassigned: z.object({
    count: z.number().int().nonnegative(),
    /** When the oldest of them arrived. */
    oldestCreatedAt: z.iso.datetime().nullable(),
  }),
  /** From a ticket's arrival to the first agent reply (tickets created in the period). */
  firstResponse: medianSchema,
  /** From arrival to resolution (tickets resolved in the period). */
  resolution: medianSchema,
  /** One entry per UTC day in the period, oldest first. */
  volume: z.array(
    z.object({
      /** YYYY-MM-DD (UTC). */
      date: z.iso.date(),
      created: z.number().int().nonnegative(),
      resolved: z.number().int().nonnegative(),
    }),
  ),
  /** Open tickets by priority, lowest to highest (every priority listed). */
  backlogByPriority: z.array(
    z.object({
      priority: ticketPrioritySchema,
      count: z.number().int().nonnegative(),
    }),
  ),
  /** Tickets created in the period by category (every category listed). */
  categories: z.array(
    z.object({
      category: z.union([ticketCategorySchema, z.literal(UNCLASSIFIED)]),
      count: z.number().int().nonnegative(),
    }),
  ),
  /** Per active user: open tickets assigned now, tickets resolved in the period. */
  agents: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string(),
      open: z.number().int().nonnegative(),
      resolved: z.number().int().nonnegative(),
    }),
  ),
  /** Open urgent/high tickets nobody has answered yet, oldest first (max 5). */
  needsAttention: z.array(
    z.object({
      id: z.string().min(1),
      subject: z.string(),
      priority: ticketPrioritySchema,
      requesterName: z.string().nullable(),
      requesterEmail: z.string(),
      createdAt: z.iso.datetime(),
      assignee: z.object({ id: z.string(), name: z.string() }).nullable(),
    }),
  ),
});

export type DashboardStats = z.infer<typeof dashboardStatsSchema>;
