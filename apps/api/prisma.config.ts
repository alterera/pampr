import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

config({ path: ".env.local" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations use the session-mode pooler; runtime uses DATABASE_URL via the pg adapter.
  datasource: { url: env("DIRECT_URL") },
});
