import type { Queue } from 'pg-boss';

/** Classifies a new ticket with AI (`TicketClassificationService`). */
export const CLASSIFY_TICKET_QUEUE = 'classify-ticket';

/** What each queue's jobs carry. */
export interface QueuePayloads {
  [CLASSIFY_TICKET_QUEUE]: { ticketId: string };
}

export type QueueName = keyof QueuePayloads;

/**
 * Every queue and its retry policy. `JobsService` creates (and updates) them
 * on start, so a queue exists before anything is sent to it.
 */
export const QUEUES: Record<QueueName, Omit<Queue, 'name'>> = {
  [CLASSIFY_TICKET_QUEUE]: {
    // The model call already retries itself (src/ai/ai-options.ts); these
    // retries cover outages that outlast it: 30s, 1m, 2m later.
    retryLimit: 3,
    retryDelay: 30,
    retryBackoff: true,
    // Longer than one run can take (two 30s model attempts and a query).
    expireInSeconds: 120,
  },
};
