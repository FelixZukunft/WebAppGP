// npm run db:seed  ->  fills the interests and the starter rooms
import { prisma } from "../src/db";
import { seedBaseData } from "../src/seedData";

await seedBaseData(prisma);
console.log(`Seeded ${await prisma.interest.count()} interests and ${await prisma.room.count()} rooms.`);
await prisma.$disconnect();
