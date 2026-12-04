import { Module } from '@nestjs/common';
import { ReplyPolishService } from './reply-polish.service.js';
import { TicketRepliesService } from './ticket-replies.service.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, TicketRepliesService, ReplyPolishService],
})
export class TicketsModule {}
