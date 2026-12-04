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
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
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
import { SESSION_AUTH } from '../api-docs.js';
import type { Auth } from '../auth/auth.js';
import { ReplyPolishService } from './reply-polish.service.js';
import { TicketRepliesService } from './ticket-replies.service.js';
import { TicketSummaryService } from './ticket-summary.service.js';
import { TicketsService } from './tickets.service.js';

@Controller('tickets')
@ApiCookieAuth(SESSION_AUTH)
@ApiUnauthorizedResponse({ description: 'Not signed in.' })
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
  @ApiOperation({
    summary: 'Summarize a ticket with AI',
    description:
      'A fresh summary of the ticket and its thread (overview, key points, next step), made by Claude Haiku 5.5. Nothing is saved.',
  })
  @ApiOkResponse({ standardSchema: ticketSummarySchema })
  @ApiNotFoundResponse({ description: 'No such ticket.' })
  @ApiBadGatewayResponse({
    description: 'The model failed or answered unusably.',
  })
  @ApiServiceUnavailableResponse({ description: 'AI is not configured.' })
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
  @ApiOperation({
    summary: 'Polish a draft reply with AI',
    description:
      'Rewrites the draft into a polite, professional email signed by the signed-in user. Nothing is saved or sent.',
  })
  @ApiOkResponse({ standardSchema: ticketReplyPolishResponseSchema })
  @ApiBadRequestResponse({ description: 'A blank or too long draft.' })
  @ApiNotFoundResponse({ description: 'No such ticket.' })
  @ApiBadGatewayResponse({
    description: 'The model failed or answered unusably.',
  })
  @ApiServiceUnavailableResponse({ description: 'AI is not configured.' })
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
  @ApiOperation({
    summary: 'List possible assignees',
    description: 'Everyone a ticket can be assigned to: active users, by name.',
  })
  @ApiOkResponse({ standardSchema: ticketAssigneesResponseSchema })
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
  @ApiOperation({
    summary: 'List tickets',
    description:
      'A page of tickets, newest first by default, filtered, searched and sorted by the query parameters.',
  })
  @ApiOkResponse({ standardSchema: ticketListResponseSchema })
  @ApiBadRequestResponse({ description: 'An invalid query parameter.' })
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
  @ApiOperation({
    summary: 'Get a ticket',
    description: 'The ticket with its email thread, oldest first.',
  })
  @ApiOkResponse({ standardSchema: ticketDetailSchema })
  @ApiNotFoundResponse({ description: 'No such ticket.' })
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
  @ApiOperation({
    summary: 'Update a ticket',
    description:
      'Changes the assignee, status and/or category. Status changes follow the allowed transitions: open → resolved → closed, open → closed, resolved → open; closed is final.',
  })
  @ApiOkResponse({
    description: 'The updated ticket.',
    standardSchema: ticketDetailSchema,
  })
  @ApiBadRequestResponse({
    description: "An invalid body, or a user who can't be assigned.",
  })
  @ApiNotFoundResponse({ description: 'No such ticket.' })
  @ApiConflictResponse({ description: "A status change that isn't allowed." })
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
  @ApiOperation({
    summary: 'Reply to a ticket',
    description:
      "Adds the signed-in user's reply to the thread, as `pending` (email sending isn't built yet). Replying to an unassigned ticket assigns it to the replier.",
  })
  @ApiCreatedResponse({
    description: 'The updated ticket.',
    standardSchema: ticketDetailSchema,
  })
  @ApiBadRequestResponse({ description: 'A blank or too long reply.' })
  @ApiNotFoundResponse({ description: 'No such ticket.' })
  @ApiConflictResponse({ description: 'The ticket is closed.' })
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
