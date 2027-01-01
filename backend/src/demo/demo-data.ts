import type { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';

export const DEMO_PIN = '123456';

export const DEMO_USERS = [
  // "jefatura" es un rol acotado por departamento: cada departamento necesita el suyo,
  // o nadie podría aprobar el primer paso (base) de una solicitud de ese equipo.
  { email: 'jefatura@empresa.com', name: 'Jefatura Operaciones', role: 'jefatura', department: 'Operaciones', rut: '11.111.111-1' },
  { email: 'jefatura.finanzas@empresa.com', name: 'Jefatura Finanzas', role: 'jefatura', department: 'Finanzas', rut: '11.111.111-2' },
  { email: 'jefatura.rrhh@empresa.com', name: 'Jefatura RRHH', role: 'jefatura', department: 'RRHH', rut: '11.111.111-3' },
  // gerencia, finanzas y rrhh son roles a nivel de toda la empresa (no acotados por departamento).
  { email: 'gerencia@empresa.com', name: 'Gerencia General', role: 'gerencia', department: 'Gerencia', rut: '22.222.222-2' },
  // A second gerencia user, so requests from gerencia always have someone else to approve them.
  { email: 'subgerencia@empresa.com', name: 'Subgerencia', role: 'gerencia', department: 'Gerencia', rut: '22.222.222-3' },
  { email: 'finanzas@empresa.com', name: 'Finanzas', role: 'finanzas', department: 'Finanzas', rut: '33.333.333-3' },
  { email: 'rrhh@empresa.com', name: 'Recursos Humanos', role: 'rrhh', department: 'RRHH', rut: '44.444.444-4' },
  // Regular employee: creates requests and approves nothing.
  { email: 'colaborador@empresa.com', name: 'Camila Colaboradora', role: 'colaborador', department: 'Operaciones', rut: '55.555.555-5' },
];

const DEMO_RULE = {
  name: 'Gerencia para Gastos Mayores a 50000',
  type: 'expense',
  priority: 1,
  condition: { field: 'amount', operator: '>', value: 50000 },
  actions: { addStep: 'gerencia' },
  isActive: true,
};

/** Adds the demo users and rule; existing users are left as they are. */
export async function seedDemoData(prisma: Prisma.TransactionClient) {
  const pinHash = await bcrypt.hash(DEMO_PIN, 12);

  for (const user of DEMO_USERS) {
    await prisma.user.upsert({ where: { email: user.email }, update: {}, create: { ...user, pinHash } });
  }

  await prisma.approvalRule.deleteMany({ where: { name: DEMO_RULE.name } });
  await prisma.approvalRule.create({ data: DEMO_RULE });
}

/**
 * For seeding on startup: a database that already has accounts is left untouched, so a restart
 * never adds public-PIN users to real data or undoes an administrator's changes to the rules.
 */
export async function seedEmptyDatabase(prisma: Prisma.TransactionClient) {
  if ((await prisma.user.count()) > 0) return false;
  await seedDemoData(prisma);
  return true;
}
