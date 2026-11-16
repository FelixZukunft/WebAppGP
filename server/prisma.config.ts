// Prisma reads this file for the command line tools (migrate, generate).
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// one .env file at the top of the repo, shared by the server and by Prisma
config({ path: new URL("../.env", import.meta.url).pathname, quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
