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

const RUN_ID = `access-${Date.now()}`;
const PIN = '123456';
const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');

describe('Access control (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: TestUser;
  let ownJefatura: TestUser;
  let otherJefatura: TestUser;
  let gerencia: TestUser;
  let requestId: string;
  let stepId: string;
  let attachmentId: string;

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

  const get = (path: string, token: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);

  const listedIds = async (user: TestUser) =>
    (await get('/requests?take=100', user.token).expect(200)).body.items.map((r: { id: string }) => r.id);

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    // Only jefatura is department scoped; `ownJefatura` approves for the owner's department.
    owner = await createUser('owner', 'finanzas', `Sales ${RUN_ID}`);
    ownJefatura = await createUser('own-jefatura', 'jefatura', `Sales ${RUN_ID}`);
    otherJefatura = await createUser('other-jefatura', 'jefatura', `Legal ${RUN_ID}`);
    gerencia = await createUser('gerencia', 'gerencia', `Board ${RUN_ID}`);

    const created = await request(app.getHttpServer())
      .post('/requests')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ type: 'expense', data: { amount: 1000, description: 'taxi' } })
      .expect(201);
    requestId = created.body.id;
    stepId = created.body.steps[0].id;

    const upload = await request(app.getHttpServer())
      .post(`/requests/${requestId}/attachments`)
      .set('Authorization', `Bearer ${owner.token}`)
      .attach('file', PDF, { filename: 'receipt.pdf', contentType: 'application/pdf' })
      .expect(201);
    attachmentId = upload.body.id;
  });

  afterAll(async () => {
    await request(app.getHttpServer())
      .delete(`/attachments/${attachmentId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    await app.close();
  });

  describe('request visibility', () => {
    it('shows a request to its owner, its approver and company-wide roles', async () => {
      for (const user of [owner, ownJefatura, gerencia]) {
        expect(await listedIds(user)).toContain(requestId);
        await get(`/requests/${requestId}/attachments`, user.token).expect(200);
        await get(`/attachments/${attachmentId}/download`, user.token).expect(200);
      }
    });

    it('hides it, and its attachments, from a jefatura of another department', async () => {
      expect(await listedIds(otherJefatura)).not.toContain(requestId);
      await get(`/requests/${requestId}/attachments`, otherJefatura.token).expect(404);
      await get(`/attachments/${attachmentId}/download`, otherJefatura.token).expect(404);
    });

    it('counts only visible requests in the stats', async () => {
      const stats = await get('/requests/stats', otherJefatura.token).expect(200);

      expect(stats.body.total).toBe(0);
    });
  });

  describe('signature token', () => {
    it('is never part of an API response', async () => {
      await request(app.getHttpServer())
        .post('/signatures/sign')
        .set('Authorization', `Bearer ${ownJefatura.token}`)
        .send({ stepId, pin: PIN })
        .expect(201);

      for (const path of ['/requests?take=100', '/requests/mine']) {
        const res = await get(path, owner.token).expect(200);
        expect(JSON.stringify(res.body)).not.toContain('signatureToken');
      }
    });

    it('does not work as a session token', async () => {
      const { token } = await prisma.signature.findFirstOrThrow({ where: { stepId } });

      await get('/requests', token).expect(401);
      await get('/requests/mine', token).expect(401);
    });
  });
});
