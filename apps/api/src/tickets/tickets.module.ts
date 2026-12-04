import { Module } from '@nestjs/common';
import { ReplyPolishService } from './reply-polish.service.js';
import { TicketClassificationService } from './ticket-classification.service.js';
import { TicketRepliesService } from './ticket-replies.service.js';
import { TicketSummaryService } from './ticket-summary.service.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  controllers: [TicketsController],
  providers: [
    TicketsService,
    TicketRepliesService,
    ReplyPolishService,
    TicketSummaryService,
    TicketClassificationService,
  ],
})
export class TicketsModule {}
