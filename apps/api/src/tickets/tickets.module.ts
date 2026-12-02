import { Module } from '@nestjs/common';
import { TicketRepliesService } from './ticket-replies.service.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, TicketRepliesService],
})
export class TicketsModule {}
