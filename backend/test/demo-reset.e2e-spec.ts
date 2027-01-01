import * as dotenv from 'dotenv';
dotenv.config();

// Keep e2e data out of the development database.
if (process.env.DATABASE_URL?.includes('/approvals?')) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace('/approvals?', '/approvals_test?');
}

import { PrismaClient } from '@prisma/client';
import { DEMO_USERS } from '../src/demo/demo-data.js';
import { DemoResetProcessor } from '../src/demo/demo-reset.processor.js';

// The real uploads folder of a developer must never be touched by this test.
vi.mock('node:fs/promises', () => ({
  mkdir: vi.fn(),
  readdir: vi.fn().mockResolvedValue([]),
  rm: vi.fn(),
  unlink: vi.fn(),
}));

describe('Demo reset (e2e)', () => {
  const prisma = new PrismaClient();
  const processor = new DemoResetProcessor(prisma as never, {} as never);
  let isTestDatabase = false;

  beforeAll(async () => {
    const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    // The reset deletes every row, so this suite refuses to run anywhere but a test database.
    if (!name.endsWith('_test')) throw new Error(`Refusing to wipe the database "${name}"`);
    isTestDatabase = true;
    vi.stubEnv('DEMO_MODE', 'true');
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    // Leave no demo accounts behind: other suites must not depend on them.
    if (isTestDatabase) {
      await prisma.approvalRule.deleteMany();
      await prisma.user.deleteMany();
    }
    await prisma.$disconnect();
  });

  it('replaces whatever visitors left with the demo accounts and rule', async () => {
    const visitor = await prisma.user.create({
      data: { email: `visitor.${Date.now()}@e2e.test`, name: 'Visitor', department: 'x', role: 'gerencia', pinHash: 'x' },
    });
    await prisma.request.create({ data: { requesterId: visitor.id, type: 'expense', status: 'draft', data: {} } });
    await prisma.notification.create({ data: { userId: visitor.id, type: 't', message: 'm' } });

    await processor.process();

    const emails = (await prisma.user.findMany()).map((user) => user.email).sort();
    expect(emails).toEqual(DEMO_USERS.map((user) => user.email).sort());
    expect(await prisma.request.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
    expect(await prisma.approvalRule.count()).toBe(1);
  });
});
