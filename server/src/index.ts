import { env } from "./env";
import { app } from "./app";
import { prisma } from "./lib/prisma";

const server = app.listen(env.PORT, () => {
  console.log(`MediStock API running on http://localhost:${env.PORT}`);
});

// Close DB connections cleanly on Ctrl+C or when a host stops the container.
async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
