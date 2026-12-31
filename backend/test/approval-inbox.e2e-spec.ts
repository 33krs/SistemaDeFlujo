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

const RUN_ID = `inbox-${Date.now()}`;
const PIN = '123456';

describe('Approval inbox (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let employee: TestUser;
  let colleague: TestUser;
  let jefatura: TestUser;
  let otherJefatura: TestUser;
  let gerencia: TestUser;
  let requestId: string;
  let stepId: string;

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

  const get = (path: string, user: TestUser) =>
    request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${user.token}`);
  const post = (path: string, user: TestUser, body: object) =>
    request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${user.token}`).send(body);

  /** The request as the user sees it in their inbox, if it is there. */
  const inInbox = async (user: TestUser) => {
    const res = await get('/requests/pending?take=100', user).expect(200);
    return res.body.items.find((r: { id: string }) => r.id === requestId);
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const department = `Sales ${RUN_ID}`;
    employee = await createUser('employee', 'colaborador', department);
    colleague = await createUser('colleague', 'colaborador', department);
    jefatura = await createUser('jefatura', 'jefatura', department);
    otherJefatura = await createUser('other', 'jefatura', `Legal ${RUN_ID}`);
    gerencia = await createUser('gerencia', 'gerencia', `Board ${RUN_ID}`);

    const created = await post('/requests', employee, { type: 'expense', data: { amount: 1000 } }).expect(201);
    requestId = created.body.id;
    stepId = created.body.steps[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps an employee’s requests private from their colleagues', async () => {
    const res = await get('/requests?take=100', colleague).expect(200);

    expect(res.body.total).toBe(0);
  });

  it('does not allow a rule to make employees approvers', async () => {
    await post('/rules', gerencia, {
      name: 'x',
      type: 'expense',
      priority: 1,
      condition: { field: 'amount', operator: '>', value: 1 },
      actions: { addStep: 'colaborador' },
    }).expect(400);
  });

  it('lists the request only for whoever can sign it now', async () => {
    expect((await inInbox(jefatura))?.steps[0].canSign).toBe(true);
    for (const user of [employee, colleague, otherJefatura, gerencia]) {
      expect(await inInbox(user)).toBeUndefined();
    }
  });

  it('marks in every listing whether the viewer can sign a step', async () => {
    const res = await get('/requests?take=100', gerencia).expect(200);
    const seen = res.body.items.find((r: { id: string }) => r.id === requestId);

    expect(seen.steps[0].canSign).toBe(false);
  });

  it('offers an escalated step to gerencia too', async () => {
    await prisma.approvalStep.update({ where: { id: stepId }, data: { status: 'escalated' } });

    expect((await inInbox(gerencia))?.steps[0].canSign).toBe(true);
    expect((await inInbox(jefatura))?.steps[0].canSign).toBe(true);

    await prisma.approvalStep.update({ where: { id: stepId }, data: { status: 'pending' } });
  });

  it('answers a wrong PIN without ending the session', async () => {
    await post('/signatures/sign', jefatura, { stepId, pin: '000000' }).expect(403);
  });

  it('empties the inbox once signed', async () => {
    await post('/signatures/sign', jefatura, { stepId, pin: PIN }).expect(201);

    expect(await inInbox(jefatura)).toBeUndefined();
  });
});
