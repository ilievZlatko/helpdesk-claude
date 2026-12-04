import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { healthResponseSchema, type HealthResponse } from '@helpdesk/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '../prisma/prisma.service.js';

@AllowAnonymous()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary: 'Check health',
    description:
      'Whether the API is up and can reach the database. No sign-in needed.',
  })
  @ApiOkResponse({ standardSchema: healthResponseSchema })
  @ApiServiceUnavailableResponse({
    description: 'The database is unavailable.',
  })
  async check(): Promise<HealthResponse> {
    if (!(await this.prisma.isHealthy())) {
      throw new ServiceUnavailableException('Database is unavailable');
    }
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
