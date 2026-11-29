import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { PrismaService } from './prisma.service.js';

// No database is involved: the client only connects when a query runs, and
// the methods that would reach Postgres are stubbed per test.
function createService() {
  const get = vi.fn(() => 'postgresql://user:pass@localhost:5432/unused');
  const config = { get } as unknown as ConfigService<Env, true>;
  return { service: new PrismaService(config), get };
}

describe('PrismaService', () => {
  it('reads the connection string from DATABASE_URL', () => {
    const { get } = createService();
    expect(get).toHaveBeenCalledWith('DATABASE_URL', { infer: true });
  });

  it('connects on module init and disconnects on module destroy', async () => {
    const { service } = createService();
    const connect = vi.spyOn(service, '$connect').mockResolvedValue();
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleInit();
    expect(connect).toHaveBeenCalledOnce();

    await service.onModuleDestroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  describe('isHealthy', () => {
    it('is true when the database answers', async () => {
      const { service } = createService();
      vi.spyOn(service, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);
      await expect(service.isHealthy()).resolves.toBe(true);
    });

    it('is false when the query fails', async () => {
      const { service } = createService();
      vi.spyOn(service, '$queryRaw').mockRejectedValue(new Error('down'));
      await expect(service.isHealthy()).resolves.toBe(false);
    });
  });
});
