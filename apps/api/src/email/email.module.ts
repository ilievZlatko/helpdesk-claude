import {
  Module,
  RequestMethod,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { EmailController } from './email.controller.js';
import { inboundEmailJsonParser } from './inbound-body-parser.js';
import { InboundEmailService } from './inbound-email.service.js';
import { InboundWebhookGuard } from './inbound-webhook.guard.js';

@Module({
  controllers: [EmailController],
  providers: [InboundEmailService, InboundWebhookGuard],
})
export class EmailModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // The app-wide JSON parser skips this route (see app.module.ts), so
    // emails with attachments aren't cut off by its 100 KB limit.
    consumer.apply(inboundEmailJsonParser).forRoutes({
      path: 'webhooks/email/inbound',
      method: RequestMethod.POST,
    });
  }
}
