import * as dotenv from 'dotenv';
dotenv.config();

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

describe('Attachments (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let requesterToken: string;
  let otherUserToken: string;
  let requestId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    const pinHash = await bcrypt.hash('123456', 4);

    await prisma.user.create({
      data: { email: email('requester'), name: 'Requester', department: 'Operaciones', role: 'finanzas', pinHash },
    });
    await prisma.user.create({
      data: { email: email('other'), name: 'Other Employee', department: 'Finanzas', role: 'finanzas', pinHash },
    });

    await prisma.user.create({
      data: { email: email('approver'), name: 'Approver', department: 'Operaciones', role: 'jefatura', pinHash },
    });
    const login = async (userEmail: string) => {
      const res = await request(app.getHttpServer()).post('/auth/login').send({ email: userEmail, pin: '123456' }).expect(200);
      return res.body.accessToken as string;
    };

    requesterToken = await login(email('requester'));
    otherUserToken = await login(email('other'));

    const createRes = await request(app.getHttpServer())
      .post('/requests')
      .set('Authorization', `Bearer ${requesterToken}`)
      .send({ type: 'expense', data: { amount: 10000, description: 'taxi' } })
      .expect(201);
    requestId = createRes.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects an unsupported file type', async () => {
    await request(app.getHttpServer())
      .post(`/requests/${requestId}/attachments`)
      .set('Authorization', `Bearer ${requesterToken}`)
      .attach('file', Buffer.from('not a real exe'), { filename: 'malware.exe', contentType: 'application/x-msdownload' })
      .expect(415);
  });

  it('rejects an upload from a user who is not the requester', async () => {
    await request(app.getHttpServer())
      .post(`/requests/${requestId}/attachments`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .attach('file', Buffer.from('%PDF-1.4 fake'), { filename: 'boleta.pdf', contentType: 'application/pdf' })
      .expect(403);
  });

  it('accepts a valid PDF upload from the requester, lists it, and allows downloading it back byte-for-byte', async () => {
    const fileContent = Buffer.from('%PDF-1.4 fake receipt content');

    const uploadRes = await request(app.getHttpServer())
      .post(`/requests/${requestId}/attachments`)
      .set('Authorization', `Bearer ${requesterToken}`)
      .attach('file', fileContent, { filename: 'boleta.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(uploadRes.body.fileName).toBe('boleta.pdf');
    // El nombre en disco (storageKey) nunca debe ser el nombre original sin sanitizar (evita path traversal / colisiones).
    expect(uploadRes.body.storageKey).not.toBe('boleta.pdf');

    const listRes = await request(app.getHttpServer())
      .get(`/requests/${requestId}/attachments`)
      .set('Authorization', `Bearer ${requesterToken}`)
      .expect(200);
    expect(listRes.body).toHaveLength(1);

    const downloadRes = await request(app.getHttpServer())
      .get(`/attachments/${uploadRes.body.id}/download`)
      .set('Authorization', `Bearer ${requesterToken}`)
      .expect(200);
    expect(downloadRes.body).toEqual(fileContent);
  });

  it('only the uploader can delete their attachment', async () => {
    const uploadRes = await request(app.getHttpServer())
      .post(`/requests/${requestId}/attachments`)
      .set('Authorization', `Bearer ${requesterToken}`)
      .attach('file', Buffer.from('%PDF-1.4 another'), { filename: 'otra.pdf', contentType: 'application/pdf' })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/attachments/${uploadRes.body.id}`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/attachments/${uploadRes.body.id}`)
      .set('Authorization', `Bearer ${requesterToken}`)
      .expect(200);
  });
});
