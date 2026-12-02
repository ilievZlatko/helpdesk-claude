// Dev/test ticket history for `pnpm db:seed`: ~180 older tickets spread over
// the past 90 days, so the dashboard's charts and medians have realistic data
// (weekday and working-hour patterns, faster replies for urgent tickets, most
// older tickets resolved or closed). Generated from a fixed random seed, so
// every run produces the same tickets; re-seeding adds only missing ones.
//
// Like seed-tickets.ts, student addresses use the reserved example domains.
import {
  MessageDeliveryStatus,
  MessageDirection,
  MessageSenderType,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@helpdesk/shared';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { SUPPORT_ADDRESS } from './seed-tickets.js';
import { SEED_USERS } from './seed-users.js';

export const HISTORY_TICKET_COUNT = 180;
/** The history covers this many days, ending a day before the seed runs. */
export const HISTORY_DAYS = 90;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** A small deterministic PRNG (mulberry32): same seed, same tickets. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Template = {
  subject: string;
  category: TicketCategory;
  text: string;
  reply: string;
};

const TEMPLATES: readonly Template[] = [
  {
    subject: "Can't access my course after payment",
    category: TicketCategory.TechnicalQuestion,
    text: 'I paid for the course but it still asks me to enroll. Can you check my account?',
    reply:
      "Your enrollment didn't sync after the payment. I've added you to the course, so it should open now.",
  },
  {
    subject: 'Video keeps buffering',
    category: TicketCategory.TechnicalQuestion,
    text: 'The lesson videos stop to buffer every few seconds. Other sites work fine.',
    reply:
      'We had a problem with one of our video servers in your region. It is fixed now; please try again.',
  },
  {
    subject: 'Password reset link expired',
    category: TicketCategory.TechnicalQuestion,
    text: 'The reset link says it has expired, even though I just requested it.',
    reply:
      "Reset links expire after 30 minutes. I've sent you a fresh one; use it from the same browser.",
  },
  {
    subject: 'Quiz did not save my answers',
    category: TicketCategory.TechnicalQuestion,
    text: 'I finished the quiz but my score shows 0 and the answers are blank.',
    reply:
      "The quiz didn't submit because the connection dropped. I've reset your attempt so you can take it again.",
  },
  {
    subject: 'App crashes on startup',
    category: TicketCategory.TechnicalQuestion,
    text: 'The mobile app closes as soon as I open it, since the last update.',
    reply:
      'This is fixed in version 5.8.3, which is rolling out today. Updating the app should solve it.',
  },
  {
    subject: 'Refund for duplicate charge',
    category: TicketCategory.RefundRequest,
    text: 'I was charged twice this month for my subscription. Please refund one of them.',
    reply:
      "You're right, the second charge was a mistake. I've refunded it; it takes 5-10 business days to appear.",
  },
  {
    subject: 'Refund request - course not for me',
    category: TicketCategory.RefundRequest,
    text: 'I bought a course last week and it is not what I expected. Can I get my money back?',
    reply: "You're within the 14-day window, so I've issued a full refund.",
  },
  {
    subject: 'Charged after cancelling',
    category: TicketCategory.RefundRequest,
    text: 'I cancelled my plan but was still charged today.',
    reply:
      "Your cancellation was recorded, so this charge shouldn't have happened. I've refunded it.",
  },
  {
    subject: 'Certificate name correction',
    category: TicketCategory.GeneralQuestion,
    text: 'My name is misspelled on my certificate. Can you reissue it?',
    reply:
      "I've corrected your name and reissued the certificate. You can download it from My Learning.",
  },
  {
    subject: 'Invoice for my employer',
    category: TicketCategory.GeneralQuestion,
    text: 'My company needs an invoice with their name and VAT number.',
    reply:
      "I've attached an invoice with your company's details. You can also add them under Billing.",
  },
  {
    subject: 'Student discount',
    category: TicketCategory.GeneralQuestion,
    text: 'Do you have a discount for university students?',
    reply:
      'Yes: 40% off the annual plan with a student email or ID. Reply with your ID and I will apply it.',
  },
  {
    subject: 'Change my account email',
    category: TicketCategory.GeneralQuestion,
    text: 'How do I change the email address on my account?',
    reply:
      'Go to Account, then Email. If you no longer have access to the old address, reply and I will help.',
  },
  {
    subject: 'Deadline extension',
    category: TicketCategory.GeneralQuestion,
    text: 'I was ill last week. Could I get a few more days for the final project?',
    reply:
      'Sorry to hear that. I have asked your instructor, who approved a one-week extension.',
  },
  {
    subject: 'Team plan for my company',
    category: TicketCategory.GeneralQuestion,
    text: 'We want to enroll our team of 10. Do you offer team plans?',
    reply:
      'We do: one invoice and an admin view of progress. I have sent you the pricing for 10 seats.',
  },
];

const FIRST_NAMES = [
  'Olivia',
  'Liam',
  'Emma',
  'Noah',
  'Ava',
  'Elijah',
  'Sophia',
  'Lucas',
  'Mia',
  'Mateo',
  'Amelia',
  'Leo',
  'Isla',
  'Arjun',
  'Yara',
  'Kenji',
  'Fatima',
  'Diego',
  'Chloe',
  'Tomas',
  'Nora',
  'Samir',
  'Ingrid',
  'Kofi',
];
const LAST_NAMES = [
  'Smith',
  'Garcia',
  'Müller',
  'Rossi',
  'Kowalski',
  'Nguyen',
  'Okafor',
  'Andersen',
  'Silva',
  'Haddad',
  'Tanaka',
  'Novak',
  'Dubois',
  'Patel',
  'Johansson',
  'Moreau',
  'Ibrahim',
  'Costa',
  'Fischer',
  'Kim',
];
const DOMAINS = ['example.com', 'example.org', 'example.net'];

const PRIORITIES: readonly [TicketPriority, number][] = [
  [TicketPriority.Low, 0.2],
  [TicketPriority.Normal, 0.5],
  [TicketPriority.High, 0.24],
  [TicketPriority.Urgent, 0.06],
];

/** Typical hours to the first reply, by priority (urgent fastest). */
const REPLY_HOURS: Record<TicketPriority, [number, number]> = {
  [TicketPriority.Urgent]: [0.2, 3],
  [TicketPriority.High]: [0.5, 8],
  [TicketPriority.Normal]: [1, 20],
  [TicketPriority.Low]: [2, 36],
};

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]!;
}

function weighted<T>(rand: () => number, items: readonly [T, number][]): T {
  let r = rand();
  for (const [item, weight] of items) {
    if ((r -= weight) < 0) return item;
  }
  return items.at(-1)![0];
}

/**
 * When a ticket arrived: a day within the history (weekends half as busy) at
 * a working hour (mostly 8:00-20:00 UTC, some late evenings).
 */
function arrival(rand: () => number, now: Date): Date {
  for (;;) {
    const daysAgo = 1 + Math.floor(rand() * HISTORY_DAYS);
    const day = new Date(now.getTime() - daysAgo * DAY);
    const weekday = day.getUTCDay();
    if ((weekday === 0 || weekday === 6) && rand() < 0.5) continue;
    const hour = rand() < 0.85 ? 8 + rand() * 12 : 20 + rand() * 4;
    day.setUTCHours(0, 0, 0, 0);
    return new Date(day.getTime() + hour * HOUR);
  }
}

function between(rand: () => number, [min, max]: [number, number]): number {
  // Skewed towards the fast end, like real response times.
  return min + (max - min) * rand() ** 2;
}

/** One generated ticket, as a Prisma create input. Deterministic for `index`. */
export function historyTicketInput(
  index: number,
  agentIds: ReadonlyMap<string, string>,
  now: Date,
): Prisma.TicketCreateInput {
  const rand = random(1000 + index);
  const template = pick(rand, TEMPLATES);
  const first = pick(rand, FIRST_NAMES);
  const last = pick(rand, LAST_NAMES);
  const requesterName = `${first} ${last}`;
  const requesterEmail = `${first}.${last}${index}@${pick(rand, DOMAINS)}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  const priority = weighted(rand, PRIORITIES);
  const agent = pick(rand, SEED_USERS);
  const agentId = agentIds.get(agent.email);
  if (!agentId) throw new Error(`Seed agent ${agent.email} is missing`);

  const createdAt = arrival(rand, now);
  const repliedAt = new Date(
    createdAt.getTime() + between(rand, REPLY_HOURS[priority]) * HOUR,
  );
  const ageDays = (now.getTime() - createdAt.getTime()) / DAY;
  // Older tickets are mostly done; a few recent ones are still open.
  const status =
    repliedAt >= now
      ? TicketStatus.Open
      : weighted<TicketStatus>(rand, [
          [TicketStatus.Closed, ageDays > 7 ? 0.62 : 0.1],
          [TicketStatus.Resolved, ageDays > 7 ? 0.33 : 0.6],
          [TicketStatus.Open, ageDays > 7 ? 0.05 : 0.3],
        ]);
  const replied = repliedAt < now;
  const resolvedAt =
    status === TicketStatus.Open
      ? null
      : new Date(
          Math.min(
            repliedAt.getTime() + between(rand, [0, 30]) * HOUR,
            now.getTime() - HOUR,
          ),
        );
  const closedAt =
    status === TicketStatus.Closed && resolvedAt
      ? new Date(
          Math.min(
            resolvedAt.getTime() + (2 + rand() * 3) * DAY,
            now.getTime() - HOUR,
          ),
        )
      : null;

  const ids = [1, 2].map(
    (n) =>
      `<seed-history-${index}-${n}@${n === 1 ? `mail.${requesterEmail.split('@')[1]}` : 'lumen-academy.example.com'}>`,
  );
  const messages: Prisma.MessageCreateWithoutTicketInput[] = [
    {
      direction: MessageDirection.Inbound,
      senderType: MessageSenderType.Customer,
      messageId: ids[0]!,
      references: [],
      fromEmail: requesterEmail,
      fromName: requesterName,
      subject: template.subject,
      textBody: `Hi,\n\n${template.text}\n\nThanks,\n${first}`,
      sentAt: createdAt,
      createdAt,
    },
  ];
  if (replied) {
    messages.push({
      direction: MessageDirection.Outbound,
      senderType: MessageSenderType.Agent,
      deliveryStatus: MessageDeliveryStatus.Sent,
      messageId: ids[1]!,
      inReplyTo: ids[0]!,
      references: [ids[0]!],
      fromEmail: SUPPORT_ADDRESS,
      fromName: 'Lumen Academy Support',
      subject: `Re: ${template.subject}`,
      textBody: `Hi ${first},\n\n${template.reply}\n\nBest,\n${agent.name.split(' ')[0]}\nLumen Academy Support`,
      sentAt: repliedAt,
      createdAt: repliedAt,
      author: { connect: { id: agentId } },
    });
  }

  return {
    subject: template.subject,
    status,
    priority,
    category: template.category,
    requesterEmail,
    requesterName,
    ...(replied && { assignee: { connect: { id: agentId } } }),
    ...(resolvedAt && { resolvedAt }),
    ...(closedAt && { closedAt }),
    createdAt,
    updatedAt: closedAt ?? resolvedAt ?? (replied ? repliedAt : createdAt),
    messages: { create: messages },
  };
}

/** The first message's id of history ticket `index` (to skip existing ones). */
export function historyMessageId(index: number, now: Date): string {
  const input = historyTicketInput(
    index,
    new Map(SEED_USERS.map((u) => [u.email, 'x'])),
    now,
  );
  return (input.messages!.create as { messageId: string }[])[0]!.messageId;
}

/**
 * Creates the history tickets that don't exist yet. Needs the seeded agents.
 * Returns how many were created.
 */
export async function seedTicketHistory(
  prisma: PrismaClient,
  now = new Date(),
): Promise<{ created: number; existing: number }> {
  const agents = await prisma.user.findMany({
    where: { email: { in: SEED_USERS.map((u) => u.email) } },
    select: { id: true, email: true },
  });
  const agentIds = new Map(agents.map((a) => [a.email, a.id]));
  const indexes = Array.from({ length: HISTORY_TICKET_COUNT }, (_, i) => i);
  const found = await prisma.message.findMany({
    where: {
      messageId: { in: indexes.map((i) => historyMessageId(i, now)) },
    },
    select: { messageId: true },
  });
  const existing = new Set(found.map((m) => m.messageId));

  let created = 0;
  for (const index of indexes) {
    if (existing.has(historyMessageId(index, now))) continue;
    await prisma.ticket.create({
      data: historyTicketInput(index, agentIds, now),
    });
    created++;
  }
  return { created, existing: existing.size };
}
