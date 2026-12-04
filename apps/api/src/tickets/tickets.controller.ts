import {
  Controller,
  Body,
  Get,
  Inject,
  NotFoundException,
  Param,
  HttpCode,
  Patch,
  Post,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  ticketAssigneesResponseSchema,
  ticketDetailSchema,
  ticketIdSchema,
  ticketListQuerySchema,
  ticketListResponseSchema,
  ticketReplyPolishResponseSchema,
  ticketReplyPolishSchema,
  ticketReplySchema,
  ticketSummarySchema,
  ticketUpdateSchema,
  type TicketAssigneesResponse,
  type TicketDetail,
  type TicketListQuery,
  type TicketListResponse,
  type TicketReplyInput,
  type TicketReplyPolishInput,
  type TicketReplyPolishResponse,
  type TicketSummary,
  type TicketUpdateInput,
} from '@helpdesk/shared';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Auth } from '../auth/auth.js';
import { ReplyPolishService } from './reply-polish.service.js';
import { TicketRepliesService } from './ticket-replies.service.js';
import { TicketSummaryService } from './ticket-summary.service.js';
import { TicketsService } from './tickets.service.js';

@Controller('tickets')
export class TicketsController {
  constructor(
    @Inject(TicketsService) private readonly tickets: TicketsService,
    @Inject(TicketRepliesService)
    private readonly replies: TicketRepliesService,
    @Inject(ReplyPolishService)
    private readonly polisher: ReplyPolishService,
    @Inject(TicketSummaryService)
    private readonly summaries: TicketSummaryService,
  ) {}

  /**
   * A fresh AI summary of the ticket and its thread (overview, key points,
   * next step), for any signed-in user; nothing is saved. 404 for an unknown
   * ticket, 502 when the model fails, 503 when AI isn't configured.
   */
  @Post(':id/summary')
  @HttpCode(200)
  async summarize(
    @Param('id', {
      schema: ticketIdSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    id: string,
  ): Promise<TicketSummary> {
    return ticketSummarySchema.parse(await this.summaries.summarize(id));
  }

  /**
   * Rewrites a draft reply to the ticket with AI into a polite, professional
   * email signed by the signed-in user, and returns it; nothing is saved.
   * 400 for a blank or too long draft, 404 for an unknown ticket, 502 when
   * the model fails, 503 when AI isn't configured.
   */
  @Post(':id/replies/polish')
  @HttpCode(200)
  async polishReply(
    @Param('id', {
      schema: ticketIdSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    id: string,
    @Body({
      schema: ticketReplyPolishSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    { body }: TicketReplyPolishInput,
    @Session() session: UserSession<Auth>,
  ): Promise<TicketReplyPolishResponse> {
    return ticketReplyPolishResponseSchema.parse({
      body: await this.polisher.polish(id, body, session.user.name),
    });
  }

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
   * One ticket with its email thread (oldest first), for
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

  /**
   * Changes the ticket's assignee, status and/or category, for any signed-in
   * user (any agent can work on any ticket). Returns the updated ticket; 400
   * for an invalid body or a user who can't be assigned, 404 for an unknown
   * ticket, 409 for a status change that isn't allowed (closed is final).
   */
  @Patch(':id')
  async update(
    @Param('id', {
      schema: ticketIdSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    id: string,
    @Body({
      schema: ticketUpdateSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    body: TicketUpdateInput,
  ): Promise<TicketDetail> {
    return ticketDetailSchema.parse(await this.tickets.update(id, body));
  }

  /**
   * Adds the signed-in user's reply to the ticket's thread and returns the
   * updated ticket (201). The reply waits as `pending` until email sending
   * picks it up. 400 for a blank or too long reply, 404 for an unknown
   * ticket, 409 for a closed one.
   */
  @Post(':id/replies')
  @HttpCode(201)
  async reply(
    @Param('id', {
      schema: ticketIdSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    id: string,
    @Body({
      schema: ticketReplySchema,
      pipes: [StandardSchemaValidationPipe],
    })
    { body }: TicketReplyInput,
    @Session() session: UserSession<Auth>,
  ): Promise<TicketDetail> {
    return ticketDetailSchema.parse(
      await this.replies.reply(id, body, session.user.id),
    );
  }
}
