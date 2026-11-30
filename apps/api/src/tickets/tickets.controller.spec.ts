import { ticketListQuerySchema } from '@helpdesk/shared';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Auth } from '../auth/auth.js';
import { TicketsController } from './tickets.controller.js';
import type { TicketsService } from './tickets.service.js';

describe('TicketsController', () => {
  it("lists tickets for the signed-in user's query", async () => {
    const page = { tickets: [], total: 0, page: 1, pageSize: 20 };
    const list = vi.fn().mockResolvedValue(page);
    const controller = new TicketsController({
      list,
    } as unknown as TicketsService);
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
    const controller = new TicketsController({
      assignees,
    } as unknown as TicketsService);
    await expect(controller.assignees()).resolves.toEqual({
      assignees: [{ id: 'u_1', name: 'Maya' }],
    });
  });
});
