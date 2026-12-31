import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const DEMO_USERS = [
  // "jefatura" es un rol acotado por departamento: cada departamento necesita el suyo,
  // o nadie podría aprobar el primer paso (base) de una solicitud de ese equipo.
  { email: 'jefatura@empresa.com', name: 'Jefatura Operaciones', role: 'jefatura', department: 'Operaciones', rut: '11.111.111-1' },
  { email: 'jefatura.finanzas@empresa.com', name: 'Jefatura Finanzas', role: 'jefatura', department: 'Finanzas', rut: '11.111.111-2' },
  { email: 'jefatura.rrhh@empresa.com', name: 'Jefatura RRHH', role: 'jefatura', department: 'RRHH', rut: '11.111.111-3' },
  // gerencia, finanzas y rrhh son roles a nivel de toda la empresa (no acotados por departamento).
  { email: 'gerencia@empresa.com', name: 'Gerencia General', role: 'gerencia', department: 'Gerencia', rut: '22.222.222-2' },
  { email: 'finanzas@empresa.com', name: 'Finanzas', role: 'finanzas', department: 'Finanzas', rut: '33.333.333-3' },
  { email: 'rrhh@empresa.com', name: 'Recursos Humanos', role: 'rrhh', department: 'RRHH', rut: '44.444.444-4' },
  // A second gerencia user, so requests from gerencia always have someone else to approve them.
  { email: 'subgerencia@empresa.com', name: 'Subgerencia', role: 'gerencia', department: 'Gerencia', rut: '22.222.222-3' },
  // Regular employee: creates requests and approves nothing.
  { email: 'colaborador@empresa.com', name: 'Camila Colaboradora', role: 'colaborador', department: 'Operaciones', rut: '55.555.555-5' },
];

async function main() {
  const pinHash = await bcrypt.hash('123456', 12);

  for (const u of DEMO_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, pinHash },
    });
    console.log(`Usuario creado: ${user.email} (rol: ${user.role}, PIN: 123456)`);
  }

  await prisma.approvalRule.deleteMany({ where: { name: 'Gerencia para Gastos Mayores a 50000' } });
  await prisma.approvalRule.create({
    data: {
      name: 'Gerencia para Gastos Mayores a 50000',
      type: 'expense',
      priority: 1,
      condition: { field: 'amount', operator: '>', value: 50000 },
      actions: { addStep: 'gerencia' },
      isActive: true,
    },
  });

  console.log('Seed exitoso.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
