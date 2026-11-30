import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  StandardSchemaValidationPipe,
  UseGuards,
} from '@nestjs/common';
import {
  inboundEmailResponseSchema,
  type InboundEmailResponse,
} from '@helpdesk/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { fromPostmark } from './inbound-email.js';
import { InboundEmailService } from './inbound-email.service.js';
import { InboundWebhookGuard } from './inbound-webhook.guard.js';
import {
  postmarkInboundSchema,
  type PostmarkInbound,
} from './postmark-inbound.schema.js';

/** Webhooks the email provider (Postmark) calls. */
@Controller('webhooks/email')
@AllowAnonymous()
@UseGuards(InboundWebhookGuard)
export class EmailController {
  constructor(
    @Inject(InboundEmailService) private readonly inbound: InboundEmailService,
  ) {}

  /**
   * An email sent to the support address. Opens a ticket or adds the email to
   * the ticket it replies to. 200 when handled (including duplicates and
   * ignored auto-replies), 401 without the webhook credentials, 400 for a
   * malformed payload. Postmark retries any other response, and the email is
   * stored once however often it arrives.
   */
  @Post('inbound')
  @HttpCode(HttpStatus.OK)
  async receive(
    @Body({
      schema: postmarkInboundSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    body: PostmarkInbound,
  ): Promise<InboundEmailResponse> {
    return inboundEmailResponseSchema.parse(
      await this.inbound.receive(fromPostmark(body)),
    );
  }
}
