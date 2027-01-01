import * as dotenv from 'dotenv';
dotenv.config();

// Keep e2e data out of the development database.
if (process.env.DATABASE_URL?.includes('/approvals?')) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace('/approvals?', '/approvals_test?');
}

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const RUN_ID = `rules-${Date.now()}`;
const DEPARTMENT = `Ops ${RUN_ID}`;
const PIN = '123456';

describe('Approval rules (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let employee: TestUser;
  let jefatura: TestUser;
  let gerencia: TestUser;
  let daysRuleId: number;
  let amountRuleId: string;

  interface TestUser {
    id: string;
    token: string;
  }

  async function createUser(local: string, role: string, department: string): Promise<TestUser> {
    const user = await prisma.user.create({
      data: { email: `${local}.${RUN_ID}@e2e.test`, name: local, department, role, pinHash: await bcrypt.hash(PIN, 4) },
    });
    const token = await app.get(JwtService).signAsync({ sub: user.id, role, department });
    return { id: user.id, token };
  }

  const as = (user: TestUser) => ({
    get: (path: string) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${user.token}`),
    post: (path: string, body: object) =>
      request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${user.token}`).send(body),
  });

  const createExpense = async (user: TestUser, amount = 1000) =>
    (await as(user).post('/requests', { type: 'expense', data: { amount, description: 'taxi' } }).expect(201)).body;

  const escalate = async (requestId: string, stepId: string) => {
    await prisma.approvalStep.update({ where: { id: stepId }, data: { status: 'escalated' } });
    await prisma.request.update({ where: { id: requestId }, data: { status: 'escalated' } });
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    employee = await createUser('employee', 'finanzas', DEPARTMENT);
    jefatura = await createUser('jefatura', 'jefatura', DEPARTMENT);
    gerencia = await createUser('gerencia', 'gerencia', `Board ${RUN_ID}`);

    const rule = await prisma.approvalRule.create({
      data: {
        name: `HR over 4 days ${RUN_ID}`,
        type: 'vacation',
        priority: 1,
        condition: { field: 'days', operator: '>', value: 4 },
        actions: { addStep: 'rrhh' },
      },
    });
    daysRuleId = rule.id;
    const amounts = await prisma.approvalRule.create({
      data: {
        name: `Board over 50000 ${RUN_ID}`,
        type: 'expense',
        priority: 1,
        condition: { field: 'amount', operator: '>', value: 50000 },
        actions: { addStep: 'gerencia' },
      },
    });
    amountRuleId = amounts.id;
    await createUser('rrhh', 'rrhh', `HR ${RUN_ID}`);
  });

  afterAll(async () => {
    await prisma.approvalRule.deleteMany({ where: { id: { in: [daysRuleId, amountRuleId] } } });
    await app.close();
  });

  describe('vacations', () => {
    it('counts business days from the dates and applies rules on them', async () => {
      // Monday 2027-01-04 to Tuesday 2027-01-12 spans one weekend: 7 business days.
      const res = await as(employee)
        .post('/requests', { type: 'vacation', data: { startDate: '2027-01-04', endDate: '2027-01-12', days: 1 } })
        .expect(201);

      expect(res.body.data).toMatchObject({ days: 7, startDate: '2027-01-04', endDate: '2027-01-12' });
      expect(res.body.steps.map((s: { approverRole: string }) => s.approverRole)).toEqual(['jefatura', 'rrhh']);
    });

    it.each([
      ['no dates', { description: 'holidays' }],
      ['an end date before the start date', { startDate: '2027-01-12', endDate: '2027-01-04' }],
      ['a date that does not exist', { startDate: '2027-02-30', endDate: '2027-03-02' }],
      ['only weekend days', { startDate: '2027-01-09', endDate: '2027-01-10' }],
    ])('rejects a vacation with %s', async (_label, data) => {
      await as(employee).post('/requests', { type: 'vacation', data }).expect(400);
    });
  });

  describe('escalated steps', () => {
    it('lets gerencia approve them and returns the request to pending', async () => {
      const created = await createExpense(employee, 100_000);
      const [first] = created.steps;
      await escalate(created.id, first.id);

      await as(gerencia).post('/signatures/sign', { stepId: first.id, pin: PIN }).expect(201);

      const stored = await prisma.request.findUnique({ where: { id: created.id } });
      expect(stored?.status).toBe('pending');
    });

    it('lets gerencia reject them', async () => {
      const created = await createExpense(employee);
      await escalate(created.id, created.steps[0].id);

      await as(gerencia)
        .post('/signatures/reject', { stepId: created.steps[0].id, pin: PIN, reason: 'Too late' })
        .expect(201);

      const stored = await prisma.request.findUnique({ where: { id: created.id } });
      expect(stored?.status).toBe('rejected');
    });

    it('still lets the original approver resolve them', async () => {
      const created = await createExpense(employee);
      await escalate(created.id, created.steps[0].id);

      await as(jefatura).post('/signatures/sign', { stepId: created.steps[0].id, pin: PIN }).expect(201);
    });
  });

  describe('self-approval', () => {
    it('sends the step to gerencia when the requester is the only eligible approver', async () => {
      const created = await createExpense(jefatura);

      expect(created.steps.map((s: { approverRole: string }) => s.approverRole)).toEqual(['gerencia']);
    });

    it('never lets a requester sign their own request', async () => {
      const created = await createExpense(jefatura);
      // Force the old shape of the data: a step the requester would otherwise be eligible for.
      await prisma.approvalStep.update({ where: { id: created.steps[0].id }, data: { approverRole: 'jefatura' } });

      await as(jefatura).post('/signatures/sign', { stepId: created.steps[0].id, pin: PIN }).expect(403);
    });
  });

  describe('concurrent signatures', () => {
    it('records a single signature when the same step is signed twice at once', async () => {
      const created = await createExpense(employee);
      const stepId = created.steps[0].id;

      const results = await Promise.all(
        [1, 2].map(() => as(jefatura).post('/signatures/sign', { stepId, pin: PIN })),
      );

      expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
      expect(await prisma.signature.count({ where: { stepId } })).toBe(1);
    });
  });
});
