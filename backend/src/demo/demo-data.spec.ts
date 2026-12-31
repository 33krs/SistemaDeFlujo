import { seedEmptyDatabase } from './demo-data.js';

describe('seedEmptyDatabase', () => {
  const client = (users: number) => ({
    user: { count: vi.fn().mockResolvedValue(users), upsert: vi.fn() },
    approvalRule: { deleteMany: vi.fn(), create: vi.fn() },
  });

  it('adds the demo accounts and rule to an empty database', async () => {
    const prisma = client(0);

    await expect(seedEmptyDatabase(prisma as never)).resolves.toBe(true);

    expect(prisma.user.upsert).toHaveBeenCalled();
    expect(prisma.approvalRule.create).toHaveBeenCalled();
  });

  it('touches nothing once the database has accounts', async () => {
    const prisma = client(3);

    await expect(seedEmptyDatabase(prisma as never)).resolves.toBe(false);

    expect(prisma.user.upsert).not.toHaveBeenCalled();
    expect(prisma.approvalRule.deleteMany).not.toHaveBeenCalled();
    expect(prisma.approvalRule.create).not.toHaveBeenCalled();
  });
});
