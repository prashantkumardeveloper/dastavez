import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/with-local-pg.mjs <command> [args...]");
  process.exit(1);
}

const dataDir = resolve(process.cwd(), ".local-pgdata");
mkdirSync(dataDir, { recursive: true });

const port = Number(process.env.PG_PORT || 5432);
const host = process.env.PG_HOST || "127.0.0.1";

const db = await PGlite.create({ dataDir });
const server = new PGLiteSocketServer({
  db,
  port,
  host,
  maxConnections: 32,
});

await server.start();
console.log(`[Dastavez Local PostgreSQL] Ready on ${host}:${port}`);

const child = spawn(args[0], args.slice(1), {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    DATABASE_URL: process.env.DATABASE_URL || `postgresql://postgres:postgres@${host}:${port}/dastavez`,
  },
});

const cleanup = async (code = 0) => {
  await server.stop().catch(() => {});
  await db.close().catch(() => {});
  process.exit(code);
};

child.on("exit", (code) => {
  void cleanup(code ?? 0);
});

process.on("SIGINT", () => {
  child.kill("SIGINT");
});

process.on("SIGTERM", () => {
  child.kill("SIGTERM");
});
