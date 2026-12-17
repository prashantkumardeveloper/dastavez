import { defineConfig } from "prisma/config";

try {
  process.loadEnvFile?.();
} catch {
  // .env may not exist in CI or production environments
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/dastavez",
  },
});
