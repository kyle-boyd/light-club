import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // One shared test database: run files one at a time.
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:5433/lightclub_test",
      APP_URL: "https://lightclub.test",
      INVITATION_COOLDOWN_DAYS: "14",
      CIRCLE_MIN_MEMBERS: "2",
      CIRCLE_MAX_MEMBERS: "6",
      EMAIL_TRANSPORT: "json",
      CONTACT_EMAIL: "hello@lightclub.test",
    },
  },
});
