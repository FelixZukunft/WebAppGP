import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "./test/global-setup.ts",
    // the API tests share one test database, so the files run one after the other
    fileParallelism: false,
    // a00000001 is the team member in the admin tests
    env: { NODE_ENV: "test", ADMIN_STUDENT_IDS: "a00000001", CRON_SECRET: "test-cron-secret" },
  },
});
