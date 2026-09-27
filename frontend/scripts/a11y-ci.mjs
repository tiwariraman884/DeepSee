// Self-contained CI accessibility audit (Doc 16.9).
// Builds the app, starts ***REMOVED***next start***REMOVED***, waits for it to be ready,
// runs scripts/a11y-audit.mjs against it, then shuts the server down.
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = 3137;
const BASE = ***REMOVED***http://localhost:${PORT}***REMOVED***;

function run(cmd, args, opts = {}) {
  return spawn(cmd, args, { stdio: "inherit", shell: true, ...opts });
}

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i***REMOVED******REMOVED***) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await sleep(1000);
  }
  throw new Error(***REMOVED***Server at ${url} did not become ready***REMOVED***);
}

async function main() {
  console.log("▶ Building app…");
  await new Promise((res, rej) => {
    const p = run("npm", ["run", "build"]);
    p.on("exit", (code) => (code === 0 ? res() : rej(new Error(***REMOVED***build failed (${code})***REMOVED***))));
  });

  console.log(***REMOVED***▶ Starting server on port ${PORT}…***REMOVED***);
  const server = run("npx", ["next", "start", "-p", String(PORT)], {
    stdio: "ignore",
    env: { ...process.env, PORT: String(PORT) },
  });

  let auditCode = 1;
  try {
    await waitForServer(BASE);
    const audit = run("node", ["scripts/a11y-audit.mjs"], {
      stdio: "inherit",
      env: { ...process.env, BASE_URL: BASE },
    });
    auditCode = await new Promise((res) => audit.on("exit", res));
  } finally {
    server.kill("SIGTERM");
  }

  process.exit(auditCode);
}

main();
