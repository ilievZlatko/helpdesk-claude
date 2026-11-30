import {
  Controller,
  Get,
  Inject,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  dashboardQuerySchema,
  dashboardStatsSchema,
  type DashboardQuery,
  type DashboardStats,
} from '@helpdesk/shared';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboard: DashboardService,
  ) {}

  /**
   * The home page statistics for the last 7, 30 or 90 days (`?days=`,
   * default 30), for any signed-in user. 400 for another period.
   */
  @Get('stats')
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
