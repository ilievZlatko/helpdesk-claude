import {
  Controller,
  Get,
  Inject,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  dashboardQuerySchema,
  dashboardStatsSchema,
  type DashboardQuery,
  type DashboardStats,
} from '@helpdesk/shared';
import { SESSION_AUTH } from '../api-docs.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
@ApiCookieAuth(SESSION_AUTH)
@ApiUnauthorizedResponse({ description: 'Not signed in.' })
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboard: DashboardService,
  ) {}

  /**
   * The home page statistics for the last 7, 30 or 90 days (`?days=`,
   * default 30), for any signed-in user. 400 for another period.
   */
  @Get('stats')
  @ApiOperation({
    summary: 'Get dashboard statistics',
    description:
      'Open backlog, new tickets, response and resolution times, and daily volume for the last 7, 30 or 90 days, compared with the period before.',
  })
  @ApiOkResponse({ standardSchema: dashboardStatsSchema })
  @ApiBadRequestResponse({ description: 'A period other than 7, 30 or 90.' })
  async stats(
    @Query({
      schema: dashboardQuerySchema,
      pipes: [StandardSchemaValidationPipe],
    })
    { days }: DashboardQuery,
  ): Promise<DashboardStats> {
    return dashboardStatsSchema.parse(await this.dashboard.stats(days));
  }
}
