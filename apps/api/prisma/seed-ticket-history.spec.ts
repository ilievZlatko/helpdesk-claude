import { TicketStatus } from '@helpdesk/shared';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  HISTORY_DAYS,
  HISTORY_TICKET_COUNT,
  historyMessageId,
  historyTicketInput,
  random,
  seedTicketHistory,
} from './seed-ticket-history.js';
import { SEED_USERS } from './seed-users.js';

const now = new Date('2026-11-30T12:00:00.000Z');
const agentIds = new Map(SEED_USERS.map((u, i) => [u.email, `agent_${i}`]));
const all = Array.from({ length: HISTORY_TICKET_COUNT }, (_, i) =>
  historyTicketInput(i, agentIds, now),
);
const time = (d: unknown) => (d as Date).getTime();

describe('random', () => {
  it('repeats for the same seed', () => {
    const a = random(7);
    const b = random(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('historyTicketInput', () => {
  it('is deterministic', () => {
    expect(historyTicketInput(3, agentIds, now)).toEqual(all[3]);
  });

  it('spreads tickets over the history, never in the future', () => {
    for (const t of all) {
      const created = time(t.createdAt);
      expect(created).toBeLessThan(now.getTime());
      expect(created).toBeGreaterThan(
        now.getTime() - (HISTORY_DAYS + 1) * 86_400_000,
      );
    }
  });

  it('marks the student as customer and the sent replies as agent', () => {
    for (const t of all) {
      const messages = t.messages!.create as Record<string, unknown>[];
      expect(messages[0]).toMatchObject({ senderType: 'customer' });
      expect(messages[0]).not.toHaveProperty('deliveryStatus');
      for (const reply of messages.slice(1)) {
        expect(reply).toMatchObject({
          senderType: 'agent',
          deliveryStatus: 'sent',
        });
      }
    }
  });

  it('keeps the timeline in order', () => {
    for (const t of all) {
      const messages = t.messages!.create as { createdAt: Date }[];
      expect(time(messages[0]!.createdAt)).toBe(time(t.createdAt));
      if (messages[1]) {
        expect(time(messages[1].createdAt)).toBeGreaterThan(time(t.createdAt));
      }
      if (t.resolvedAt) {
        expect(time(t.resolvedAt)).toBeGreaterThanOrEqual(
          time(messages[1]!.createdAt),
        );
        expect(time(t.resolvedAt)).toBeLessThan(now.getTime());
      }
      if (t.closedAt) {
        expect(t.status).toBe(TicketStatus.Closed);
        expect(time(t.closedAt)).toBeGreaterThanOrEqual(time(t.resolvedAt));
      }
      if (t.status !== TicketStatus.Open) expect(t.resolvedAt).toBeDefined();
    }
  });

  it('looks like a real helpdesk: mostly done, every status present', () => {
    const count = (status: string) =>
      all.filter((t) => t.status === status).length;
    expect(count(TicketStatus.Open)).toBeGreaterThan(0);
    expect(count(TicketStatus.Closed)).toBeGreaterThan(
      count(TicketStatus.Open),
    );
    expect(count(TicketStatus.Resolved)).toBeGreaterThan(0);
    expect(new Set(all.map((t) => t.priority)).size).toBe(4);
  });

  it('uses reserved example domains only', () => {
    for (const t of all) {
      expect(t.requesterEmail).toMatch(/@example\.(com|org|net)$/);
    }
  });

  it('fails when a seeded agent is missing', () => {
    expect(() => historyTicketInput(0, new Map(), now)).toThrow(/missing/);
  });
});

describe('seedTicketHistory', () => {
  const findUsers = vi.fn();
  const findMessages = vi.fn();
  const create = vi.fn();
  const prisma = {
    user: { findMany: findUsers },
    message: { findMany: findMessages },
    ticket: { create },
  } as unknown as PrismaClient;

  beforeEach(() => {
    vi.resetAllMocks();
    findUsers.mockResolvedValue(
      [...agentIds].map(([email, id]) => ({ email, id })),
    );
  });

  it('creates every ticket on an empty database', async () => {
    findMessages.mockResolvedValue([]);
    await expect(seedTicketHistory(prisma, now)).resolves.toEqual({
      created: HISTORY_TICKET_COUNT,
      existing: 0,
    });
  });

  it('skips the ones that exist', async () => {
    findMessages.mockResolvedValue([{ messageId: historyMessageId(0, now) }]);
    await expect(seedTicketHistory(prisma, now)).resolves.toEqual({
      created: HISTORY_TICKET_COUNT - 1,
      existing: 1,
    });
  });
});
