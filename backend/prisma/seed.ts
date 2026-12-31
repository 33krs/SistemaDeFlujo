import { PrismaClient } from '@prisma/client';
import { DEMO_PIN, DEMO_USERS, seedDemoData } from '../src/demo/demo-data.js';

const prisma = new PrismaClient();

async function main() {
  await seedDemoData(prisma);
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
