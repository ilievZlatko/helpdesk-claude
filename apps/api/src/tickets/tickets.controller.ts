import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  ticketAssigneesResponseSchema,
  ticketDetailSchema,
  ticketIdSchema,
  ticketListQuerySchema,
  ticketListResponseSchema,
  type TicketAssigneesResponse,
  type TicketDetail,
  type TicketListQuery,
  type TicketListResponse,
} from '@helpdesk/shared';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Auth } from '../auth/auth.js';
import { TicketsService } from './tickets.service.js';

@Controller('tickets')
export class TicketsController {
  constructor(
    @Inject(TicketsService) private readonly tickets: TicketsService,
  ) {}

  /**
   * Everyone a ticket can be assigned to (active users, by name), for any
   * signed-in user: the assignee filter and, later, the assign control.
   */
  @Get('assignees')
  async assignees(): Promise<TicketAssigneesResponse> {
    return ticketAssigneesResponseSchema.parse({
      assignees: await this.tickets.assignees(),
    });
  }

  /**
   * A page of tickets, newest first by default, for any signed-in user.
   * Filters, sorting and paging come from the query string
   * (`ticketListQuerySchema`); 400 for an invalid value.
   */
  @Get()
  async list(
    @Query({
      schema: ticketListQuerySchema,
      pipes: [StandardSchemaValidationPipe],
    })
    query: TicketListQuery,
    @Session() session: UserSession<Auth>,
  ): Promise<TicketListResponse> {
    return ticketListResponseSchema.parse(
      await this.tickets.list(query, session.user.id),
    );
  }

  /**
   * One ticket with its description and email thread (oldest first), for
   * any signed-in user. 404 if there's no such ticket.
   */
  @Get(':id')
  async findOne(
    @Param('id', {
      schema: ticketIdSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    id: string,
  ): Promise<TicketDetail> {
    const ticket = await this.tickets.findOne(id);
    if (!ticket) throw new NotFoundException('Ticket not found');
    return ticketDetailSchema.parse(ticket);
  }
}
