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
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { AppModule } from '../src/app.module.js';
import { UPLOADS_DIR } from '../src/attachments/attachments.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const RUN_ID = `hardening-${Date.now()}`;

describe('Hardening (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  async function createUser(local: string, role: string) {
    const department = `${local} ${RUN_ID}`;
    const user = await prisma.user.create({
      data: { email: `${local}.${RUN_ID}@e2e.test`, name: local, department, role, pinHash: await bcrypt.hash('123456', 4) },
    });
    const token = await app.get(JwtService).signAsync({ sub: user.id, role, department });
    return { id: user.id, token };
  }

  const server = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    // Parallel requests need a server that is already listening.
    await app.listen(0);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects a session whose account no longer exists', async () => {
    const token = await app.get(JwtService).signAsync({ sub: randomUUID(), role: 'gerencia', department: 'x' });

    await server().get('/requests').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('keeps no file from an upload to a request the user cannot see', async () => {
    await createUser('gerencia', 'gerencia');
    const owner = await createUser('owner', 'colaborador');
    const stranger = await createUser('stranger', 'colaborador');
    const created = await server()
      .post('/requests')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ type: 'expense', data: { amount: 1 } })
      .expect(201);
    const before = await readdir(UPLOADS_DIR);

    await server()
      .post(`/requests/${created.body.id}/attachments`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .attach('file', Buffer.from('%PDF-1.4\n'), { filename: 'x.pdf', contentType: 'application/pdf' })
      .expect(404);

    expect(await readdir(UPLOADS_DIR)).toEqual(before);
  });

  it('checks at most 5 PINs when many wrong ones arrive at once', async () => {
    const user = await createUser('guessed', 'jefatura');
    const attempts = Array.from({ length: 30 }, () =>
      server()
        .post('/signatures/sign')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ stepId: randomUUID(), pin: '000000' }),
    );

    const answers = (await Promise.all(attempts)).map((res) => res.body.message as string);

    expect(answers.filter((m) => m === 'PIN incorrecto').length).toBeLessThanOrEqual(4);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.pinLockedUntil?.getTime()).toBeGreaterThan(Date.now());
  });
});
