import { rm } from 'node:fs/promises';
import { DemoResetProcessor } from './demo-reset.processor.js';

// The real uploads folder of a developer must never be touched by this test.
vi.mock('node:fs/promises', () => ({
  mkdir: vi.fn(),
  readdir: vi.fn().mockResolvedValue(['receipt.pdf', 'lost+found']),
  rm: vi.fn().mockRejectedValue(new Error('EACCES')),
  unlink: vi.fn(),
}));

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

  it('wipes and reseeds in one transaction, even if a file cannot be removed', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    const tx = {
      $executeRaw: vi.fn(),
      user: { upsert: vi.fn() },
      approvalRule: { deleteMany: vi.fn(), create: vi.fn() },
    };
    prisma.$transaction.mockImplementation((work) => work(tx));

    await expect(processor.process()).resolves.toBeUndefined();

    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.user.upsert).toHaveBeenCalled();
    expect(rm).toHaveBeenCalledTimes(2);
  });
});
