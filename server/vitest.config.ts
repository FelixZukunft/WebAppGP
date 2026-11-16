import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "./test/global-setup.ts",
    // the API tests share one test database, so the files run one after the other
    fileParallelism: false,
    env: { NODE_ENV: "test" },
  },
});
