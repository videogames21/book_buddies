// Starts an in-memory MongoDB replica set and the Next.js production server against it, for
// Playwright. The tests read the database URI from tests/e2e/.mongo-uri to seed
// invented test accounts and sessions. Email goes to Mailpit, which must be running
// (locally: docker run -p 1025:1025 -p 8025:8025 axllent/mailpit:v1.33.1).
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const port = process.env.E2E_PORT ?? "3100";
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
const uri = replSet.getUri();
writeFileSync(fileURLToPath(new URL("./.mongo-uri", import.meta.url)), uri);

const nextBin = fileURLToPath(
  new URL("../../node_modules/next/dist/bin/next", import.meta.url),
);
const server = spawn(
  process.execPath,
  [nextBin, "start", "--hostname", "127.0.0.1", "--port", port],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PRIVACY_NOTICE_URL: `http://localhost:${port}/privacy-notice`,
      MONGODB_URI: uri,
      MONGODB_DB: "bookbuddies_e2e",
      AUTH_SECRET: randomBytes(32).toString("hex"),
      AUTH_TRUST_HOST: "true",
      ALLOW_ADMIN_PARENT_SIGNIN: "1", // TEMPORARY (OI-61)
      PARENT_SUGGESTIONS_ENABLED: "1", // UC-PAR-suggest-book release gate; invented data only
      // Not the default of 30, so the child spec can tell the setting is used.
      CHILD_KEEPALIVE_SECONDS: "45",
      CHILD_DEVICE_SECRET: randomBytes(32).toString("hex"),
      CHILD_SESSION_TIME_ZONE: "America/Chicago",
      APP_URL: `http://localhost:${port}`,
      // Mailpit, which CI runs as a service and tests/e2e/mailpit.ts reads back.
      SMTP_URL: process.env.E2E_SMTP_URL ?? "smtp://127.0.0.1:1025",
      MAIL_FROM: "BookBuddies <no-reply@bookbuddies.test>",
    },
  },
);

function stopServer() {
  // On Windows, kill() stops only the `next` launcher and leaves the server it started
  // holding the port, so stop the whole process tree.
  if (process.platform === "win32" && server.pid) {
    spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    server.kill();
  }
}

async function shutdown() {
  stopServer();
  await replSet.stop();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
server.on("exit", async () => {
  await replSet.stop();
  process.exit(0);
});
