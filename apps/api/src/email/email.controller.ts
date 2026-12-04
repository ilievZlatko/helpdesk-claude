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
  ApiBadRequestResponse,
  ApiBasicAuth,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  inboundEmailResponseSchema,
  type InboundEmailResponse,
} from '@helpdesk/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { WEBHOOK_AUTH } from '../api-docs.js';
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
@ApiBasicAuth(WEBHOOK_AUTH)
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
  @ApiOperation({
    summary: 'Receive an email (Postmark webhook)',
    description:
      "Postmark's inbound webhook. Opens a ticket, or adds a reply to the ticket it answers. A new ticket is queued for AI classification. Safe to redeliver: each email is stored once.",
  })
  @ApiOkResponse({
    description:
      'Handled: created, appended, duplicate, or ignored (auto-replies).',
    standardSchema: inboundEmailResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'A malformed payload.' })
  @ApiUnauthorizedResponse({ description: 'Missing or wrong credentials.' })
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
