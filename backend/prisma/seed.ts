import { PrismaClient } from '@prisma/client';
import { DEMO_PIN, DEMO_USERS, seedDemoData, seedEmptyDatabase } from '../src/demo/demo-data.js';

const prisma = new PrismaClient();

async function main() {
  // The container passes --if-empty, so restarting it never changes existing data.
  if (process.argv.includes('--if-empty')) {
    const seeded = await prisma.$transaction((tx) => seedEmptyDatabase(tx), { timeout: 30_000 });
    if (!seeded) {
      console.log('La base de datos ya tiene usuarios: no se agregan datos de demostración.');
      return;
    }
  } else {
    await seedDemoData(prisma);
  }
  for (const user of DEMO_USERS) {
    console.log(`Usuario demo: ${user.email} (rol: ${user.role}, PIN: ${DEMO_PIN})`);
  }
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
