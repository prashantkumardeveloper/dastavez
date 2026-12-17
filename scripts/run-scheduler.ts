try {
  process.loadEnvFile?.();
} catch {
  // .env optional in production
}
import { runExpiryAndEmergencyScheduler } from "../src/lib/scheduler/expiry";
import { prisma } from "../src/lib/db";

async function main() {
  const summary = await runExpiryAndEmergencyScheduler();
  console.log("[Dastavez Scheduler Run]", JSON.stringify(summary, null, 2));
}

main()
  .catch((err) => {
    console.error("[Dastavez Scheduler Error]", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
