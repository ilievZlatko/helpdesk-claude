import { NotFoundException } from '@nestjs/common';
import {
  ticketDetailSchema,
  ticketListQuerySchema,
  type TicketDetail,
} from '@helpdesk/shared';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Auth } from '../auth/auth.js';
import { TicketsController } from './tickets.controller.js';
import type { ReplyPolishService } from './reply-polish.service.js';
import type { TicketRepliesService } from './ticket-replies.service.js';
import type { TicketSummaryService } from './ticket-summary.service.js';
import type { TicketsService } from './tickets.service.js';

/** For the tests that don't reply. */
const noReplies = {} as TicketRepliesService;
/** For the tests that don't polish. */
const noPolish = {} as ReplyPolishService;
/** For the tests that don't summarize. */
const noSummaries = {} as TicketSummaryService;

describe('TicketsController', () => {
  it("lists tickets for the signed-in user's query", async () => {
    const page = { tickets: [], total: 0, page: 1, pageSize: 20 };
    const list = vi.fn().mockResolvedValue(page);
    const controller = new TicketsController(
      {
        list,
      } as unknown as TicketsService,
      noReplies,
      noPolish,
      noSummaries,
    );
    const query = ticketListQuerySchema.parse({ assignee: 'me' });

    await expect(
      controller.list(query, {
        user: { id: 'u_me' },
      } as UserSession<Auth>),
    ).resolves.toEqual(page);
    expect(list).toHaveBeenCalledWith(query, 'u_me');
  });

  it('lists the assignees', async () => {
    const assignees = vi.fn().mockResolvedValue([{ id: 'u_1', name: 'Maya' }]);
    const controller = new TicketsController(
      {
        assignees,
      } as unknown as TicketsService,
      noReplies,
      noPolish,
      noSummaries,
    );
    await expect(controller.assignees()).resolves.toEqual({
      assignees: [{ id: 'u_1', name: 'Maya' }],
    });
  });

  it('returns one ticket', async () => {
    const ticket: TicketDetail = {
      id: 't_1',
      subject: 'Cannot log in',
      status: 'open',
      priority: 'normal',
      category: null,
      requesterEmail: 'student@example.com',
      requesterName: null,
      assignee: null,
      messageCount: 0,
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T10:00:00.000Z',
      resolvedAt: null,
      closedAt: null,
      messages: [],
    };
    const findOne = vi.fn().mockResolvedValue(ticket);
    const controller = new TicketsController(
      {
        findOne,
      } as unknown as TicketsService,
      noReplies,
      noPolish,
      noSummaries,
    );
    await expect(controller.findOne('t_1')).resolves.toEqual(ticket);
    expect(findOne).toHaveBeenCalledWith('t_1');
  });

  it('answers 404 for an unknown ticket', async () => {
    const controller = new TicketsController(
      {
        findOne: vi.fn().mockResolvedValue(null),
      } as unknown as TicketsService,
      noReplies,
      noPolish,
      noSummaries,
    );
    await expect(controller.findOne('nope')).rejects.toThrow(NotFoundException);
  });

  it('assigns a ticket', async () => {
    const ticket = {
      id: 't_1',
      subject: 'Cannot log in',
      status: 'open',
      priority: 'normal',
      category: null,
      requesterEmail: 'student@example.com',
      requesterName: null,
      assignee: { id: 'u_1', name: 'Maya' },
      messageCount: 0,
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T10:00:00.000Z',
      resolvedAt: null,
      closedAt: null,
      messages: [],
    };
    const update = vi.fn().mockResolvedValue(ticket);
    const controller = new TicketsController(
      {
        update,
      } as unknown as TicketsService,
      noReplies,
      noPolish,
      noSummaries,
    );
    await expect(
      controller.update('t_1', { assigneeId: 'u_1' }),
    ).resolves.toEqual(ticket);
    expect(update).toHaveBeenCalledWith('t_1', { assigneeId: 'u_1' });
  });

  it("adds the signed-in user's reply", async () => {
    const ticket = { id: 't_1' } as unknown as TicketDetail;
    const reply = vi.fn().mockResolvedValue(ticket);
    const controller = new TicketsController(
      {} as TicketsService,
      { reply } as unknown as TicketRepliesService,
      noPolish,
      noSummaries,
    );
    // The response is checked against the schema: pass one through as is.
    const parse = vi
      .spyOn(ticketDetailSchema, 'parse')
      .mockImplementation((value) => value as TicketDetail);

    await expect(
      controller.reply('t_1', { body: 'Thanks!' }, {
        user: { id: 'u_me' },
      } as UserSession<Auth>),
    ).resolves.toBe(ticket);
    expect(reply).toHaveBeenCalledWith('t_1', 'Thanks!', 'u_me');
    parse.mockRestore();
  });

  it('returns the polished draft', async () => {
    const polish = vi.fn().mockResolvedValue('Hello, thanks for writing.');
    const controller = new TicketsController(
      {} as TicketsService,
      noReplies,
      { polish } as unknown as ReplyPolishService,
      noSummaries,
    );

    await expect(
      controller.polishReply('t_1', { body: 'hello thx for writing' }, {
        user: { id: 'u_me', name: 'Maya Chen' },
      } as UserSession<Auth>),
    ).resolves.toEqual({ body: 'Hello, thanks for writing.' });
    expect(polish).toHaveBeenCalledWith(
      't_1',
      'hello thx for writing',
      'Maya Chen',
    );
  });

  it("returns the ticket's summary", async () => {
    const summary = {
      summary: 'Ahmed is locked out.',
      keyPoints: [],
      nextStep: null,
      generatedAt: '2026-12-04T10:00:00.000Z',
    };
    const summarize = vi.fn().mockResolvedValue(summary);
    const controller = new TicketsController(
      {} as TicketsService,
      noReplies,
      noPolish,
      { summarize } as unknown as TicketSummaryService,
    );

    await expect(controller.summarize('t_1')).resolves.toEqual(summary);
    expect(summarize).toHaveBeenCalledWith('t_1');
  });
});
