// Runs once before all tests: brings the TEST database to the current schema.
import { execSync } from "node:child_process";
import { config } from "dotenv";

export default function setup(): void {
  config({ path: new URL("../../.env", import.meta.url).pathname, quiet: true });
  const testDatabase = process.env.TEST_DATABASE_URL;
  if (!testDatabase) throw new Error("TEST_DATABASE_URL is missing in .env");
  execSync("npx prisma migrate deploy", {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, DATABASE_URL: testDatabase },
    stdio: "pipe",
  });
}
