import { DemoResetProcessor } from './demo-reset.processor.js';

describe('DemoResetProcessor', () => {
  const queue = { upsertJobScheduler: vi.fn(), removeJobScheduler: vi.fn() };
  const prisma = { $transaction: vi.fn() };
  const processor = new DemoResetProcessor(prisma as never, queue as never);

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('never deletes anything outside demo mode', async () => {
    vi.stubEnv('DEMO_MODE', '');

    await processor.process();

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('removes a leftover schedule outside demo mode', async () => {
    vi.stubEnv('DEMO_MODE', '');

    await processor.onModuleInit();

    expect(queue.removeJobScheduler).toHaveBeenCalled();
    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
  });

  it('schedules the nightly reset in demo mode', async () => {
    vi.stubEnv('DEMO_MODE', 'true');

    await processor.onModuleInit();

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(expect.any(String), { pattern: '0 4 * * *' }, { name: 'reset' });
  });
});
