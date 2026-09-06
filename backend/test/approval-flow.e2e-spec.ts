import * as dotenv from 'dotenv';
dotenv.config();

// Aísla el e2e de la base de datos de desarrollo: si DATABASE_URL ya apunta a la
// base "approvals" (uso local normal), la redirige a "approvals_test" antes de que
// ConfigModule/PrismaService lean process.env durante app.compile().
if (process.env.DATABASE_URL?.includes('/approvals?')) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace('/approvals?', '/approvals_test?');
}

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const RUN_ID = Date.now();
const email = (local: string) => `${local}.${RUN_ID}@e2e.test`;

describe('Approval flow (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  // Tokens obtenidos una sola vez: /auth/login está limitado por IP (5/min) y supertest
  // siempre pega desde la misma IP local, así que hacer login en cada `it` agotaría el límite.
  let requesterToken: string;
  let jefaturaOpToken: string;
  let jefaturaFinToken: string;
  let gerenciaToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    const pinHash = await bcrypt.hash('123456', 4);

    await prisma.user.create({
      data: { email: email('requester'), name: 'Requester Operaciones', department: 'Operaciones', role: 'finanzas', pinHash },
    });
    await prisma.user.create({
      data: { email: email('jefatura-op'), name: 'Jefatura Operaciones', department: 'Operaciones', role: 'jefatura', pinHash },
    });
    await prisma.user.create({
      data: { email: email('jefatura-fin'), name: 'Jefatura Finanzas', department: 'Finanzas', role: 'jefatura', pinHash },
    });
    await prisma.user.create({
      data: { email: email('gerencia'), name: 'Gerencia', department: 'Gerencia', role: 'gerencia', pinHash },
    });

    await prisma.approvalRule.create({
      data: {
        name: `Gerencia sobre 50000 (${RUN_ID})`,
        type: 'expense',
        priority: 1,
        condition: { field: 'amount', operator: '>', value: 50000 },
        actions: { addStep: 'gerencia' },
        isActive: true,
      },
    });

    const login = async (userEmail: string) => {
      const res = await request(app.getHttpServer()).post('/auth/login').send({ email: userEmail, pin: '123456' }).expect(200);
      return res.body.accessToken as string;
    };

    requesterToken = await login(email('requester'));
    jefaturaOpToken = await login(email('jefatura-op'));
    jefaturaFinToken = await login(email('jefatura-fin'));
    gerenciaToken = await login(email('gerencia'));
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests to protected routes without a token', async () => {
    await request(app.getHttpServer()).get('/requests').expect(401);
  });

  it('rejects login with the wrong pin', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: email('requester'), pin: '000000' })
      .expect(401);
  });

  it('the ValidationPipe strips/rejects unexpected fields (e.g. a spoofed requesterId)', async () => {
    const res = await request(app.getHttpServer())
      .post('/requests')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({ type: 'expense', data: { amount: 100000, description: 'viaje' }, requesterId: 'someone-else' })
      .expect(400);

    expect(res.body.message.join(' ')).toContain('requesterId');
  });

  it('runs the full approval chain end to end: create -> rule engine -> notify -> approve step 1 -> approve step 2 -> request approved', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/requests')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({ type: 'expense', data: { amount: 100000, description: 'viaje' } })
      .expect(201);

    expect(createRes.body.steps).toHaveLength(2);
    expect(createRes.body.steps[0]).toMatchObject({ approverRole: 'jefatura', status: 'pending' });
    expect(createRes.body.steps[1]).toMatchObject({ approverRole: 'gerencia', status: 'waiting' });
    const [step1, step2] = createRes.body.steps;

    // El requester está en Operaciones: la jefatura de Finanzas no debe poder aprobar (scoping por depto).
    await request(app.getHttpServer())
      .post('/signatures/sign')
      .set('Authorization', `Bearer ${jefaturaFinToken}`)
      .send({ stepId: step1.id, pin: '123456' })
      .expect(403);

    // La jefatura de su propio departamento puede aprobar el paso 1.
    await request(app.getHttpServer())
      .post('/signatures/sign')
      .set('Authorization', `Bearer ${jefaturaOpToken}`)
      .send({ stepId: step1.id, pin: '123456' })
      .expect(201);

    // Gerencia (rol de toda la empresa) fue notificada y puede aprobar el paso 2.
    const notifications = await request(app.getHttpServer())
      .get('/notifications/mine')
      .set('Authorization', `Bearer ${gerenciaToken}`)
      .expect(200);
    expect(notifications.body.some((n: any) => n.requestId === createRes.body.id)).toBe(true);

    await request(app.getHttpServer())
      .post('/signatures/sign')
      .set('Authorization', `Bearer ${gerenciaToken}`)
      .send({ stepId: step2.id, pin: '123456' })
      .expect(201);

    const finalList = await request(app.getHttpServer())
      .get('/requests/mine')
      .set('Authorization', `Bearer ${requesterToken}`)
      .expect(200);
    const finalRequest = finalList.body.items.find((r: any) => r.id === createRes.body.id);
    expect(finalRequest.status).toBe('approved');

    const requesterNotifications = await request(app.getHttpServer())
      .get('/notifications/mine')
      .set('Authorization', `Bearer ${requesterToken}`)
      .expect(200);
    expect(requesterNotifications.body.some((n: any) => n.type === 'request_approved')).toBe(true);
  });

  it('rejecting a step skips the remaining steps and notifies the requester', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/requests')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({ type: 'expense', data: { amount: 200000, description: 'otro viaje' } })
      .expect(201);

    const step1 = createRes.body.steps[0];

    await request(app.getHttpServer())
      .post('/signatures/reject')
      .set('Authorization', `Bearer ${jefaturaOpToken}`)
      .send({ stepId: step1.id, pin: '123456', reason: 'No corresponde' })
      .expect(201);

    const list = await request(app.getHttpServer())
      .get('/requests/mine')
      .set('Authorization', `Bearer ${requesterToken}`)
      .expect(200);
    const rejected = list.body.items.find((r: any) => r.id === createRes.body.id);
    expect(rejected.status).toBe('rejected');
    expect(rejected.steps[1].status).toBe('skipped');
  });

  it('enforces role-based access on rule management (only gerencia/rrhh)', async () => {
    await request(app.getHttpServer())
      .post('/rules')
      .set('Authorization', `Bearer ${jefaturaOpToken}`)
      .send({
        name: 'Intento no autorizado',
        type: 'expense',
        priority: 1,
        condition: { field: 'amount', operator: '>', value: 1 },
        actions: { addStep: 'gerencia' },
      })
      .expect(403);
  });

  it('exposes request stats independent of list pagination', async () => {
    const stats = await request(app.getHttpServer())
      .get('/requests/stats')
      .set('Authorization', `Bearer ${gerenciaToken}`)
      .expect(200);

    expect(stats.body.total).toBeGreaterThanOrEqual(2);
    expect(typeof stats.body.byStatus).toBe('object');
  });
});
