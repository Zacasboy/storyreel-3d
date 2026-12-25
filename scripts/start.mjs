#!/usr/bin/env node
// Starts the studio in production mode and opens it in the browser.
// Used by the Mac app (scripts/mac/) and by `npm run app`.
//
// On each launch it installs packages if package-lock.json changed, rebuilds
// if any source file is newer than the last build (so a `git pull` is picked
// up on the next launch), then runs `next start`. While that happens, a small
// page on the same port shows what it is doing, and the real app replaces it
// once it answers.
//
//   options: --port 3000   (or SDF_PORT)
//            --no-open     do not open the browser

import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { parseArgs } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
const { values } = parseArgs({
  options: {
    port: { type: "string", default: process.env.SDF_PORT ?? "3000" },
    "no-open": { type: "boolean", default: false },
  },
});
const port = Number(values.port);
const url = `http://localhost:${port}`;
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const log = (message) => console.log(`[${new Date().toLocaleTimeString()}] ${message}`);

const [major] = process.versions.node.split(".").map(Number);
if (major < 22) {
  console.error(`Node ${process.versions.node} is too old. Install Node 22 or later from https://nodejs.org`);
  process.exit(3);
}

function openBrowser() {
  if (values["no-open"]) return;
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

/** True when this studio already answers on the port. */
async function studioIsRunning() {
  try {
    const res = await fetch(`${url}/api/stories`, { signal: AbortSignal.timeout(1500) });
    return res.ok && !res.headers.get("x-sdf-loading");
  } catch {
    return false;
  }
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, stdio: "inherit", env: process.env });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)} ${args[0]} exited with code ${code}`))));
  });
}

function newestMtime(target) {
  if (!existsSync(target)) return 0;
  const stat = statSync(target);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = 0;
  for (const entry of readdirSync(target)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    newest = Math.max(newest, newestMtime(path.join(target, entry)));
  }
  return newest;
}

function needsInstall() {
  const installed = path.join(root, "node_modules", ".package-lock.json");
  if (!existsSync(installed)) return true;
  return statSync(path.join(root, "package-lock.json")).mtimeMs > statSync(installed).mtimeMs;
}

function needsBuild() {
  const buildId = path.join(root, ".next", "BUILD_ID");
  if (!existsSync(buildId)) return true;
  const inputs = ["src", "remotion", "public", "next.config.ts", "package-lock.json", "tsconfig.json", "postcss.config.mjs"];
  const newest = Math.max(...inputs.map((p) => newestMtime(path.join(root, p))));
  return newest > statSync(buildId).mtimeMs;
}

// ---- Loading page, served on the app's port until the studio is up ----

const state = { phase: "Starting", detail: "", failed: false };

const loadingPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>S3V7N Digital Frames</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #272b55; color: #f7f4ff; font: 17px/1.5 system-ui, sans-serif; }
  main { max-width: 34rem; padding: 2rem; }
  h1 { font-size: 2.4rem; margin: 0 0 .2rem; }
  h1 small { display: block; font-size: .95rem; font-weight: 400; color: #b5b3d6; }
  p { margin: 1.5rem 0 0; }
  .bar { height: 6px; margin-top: 1rem; border-radius: 3px; background: #333872; overflow: hidden; }
  .bar i { display: block; height: 100%; width: 35%; background: #f59a4a; animation: slide 1.4s ease-in-out infinite alternate; }
  .failed .bar { display: none; }
  pre { white-space: pre-wrap; color: #ff7a7a; font-size: .85rem; }
  @keyframes slide { from { margin-left: 0 } to { margin-left: 65% } }
  @media (prefers-reduced-motion: reduce) { .bar i { animation: none; width: 100%; } }
</style></head>
<body><main id="m">
  <h1>SDF<small>S3V7N Digital Frames</small></h1>
  <p id="phase">Starting</p><div class="bar"><i></i></div><pre id="detail"></pre>
</main>
<script>
  async function tick() {
    try {
      const res = await fetch("/__sdf/status", { cache: "no-store" });
      if (!res.headers.get("x-sdf-loading")) return location.reload();
      const s = await res.json();
      document.getElementById("phase").textContent = s.phase;
      document.getElementById("detail").textContent = s.detail;
      document.getElementById("m").className = s.failed ? "failed" : "";
    } catch {}
    setTimeout(tick, 1500);
  }
  tick();
</script></body></html>`;

function startLoadingServer() {
  const server = http.createServer((req, res) => {
    res.setHeader("x-sdf-loading", "1");
    res.setHeader("cache-control", "no-store");
    if (req.url === "/__sdf/status") {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify(state));
    }
    res.statusCode = req.url === "/" ? 200 : 503;
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.end(loadingPage);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => resolve(server));
  });
}

// ---- Main ----

if (await studioIsRunning()) {
  log(`The studio is already running at ${url}`);
  openBrowser();
  process.exit(0);
}

let loading;
try {
  loading = await startLoadingServer();
} catch (error) {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} is used by another program. Close it, or set SDF_PORT to another port.`);
    process.exit(4);
  }
  throw error;
}
openBrowser();

try {
  if (needsInstall()) {
    state.phase = "Installing packages (a few minutes the first time)";
    log(state.phase);
    await run(npm, ["install", "--no-audit", "--no-fund"]);
  }
  if (needsBuild()) {
    state.phase = "Building the app (a few minutes after each update)";
    log(state.phase);
    await run(process.execPath, [nextBin, "build"]);
  }
} catch (error) {
  state.failed = true;
  state.phase = "The app could not start.";
  state.detail =
    process.platform === "darwin"
      ? `${error.message}\nThe full log is in ~/Library/Logs/S3V7N Digital Frames.log`
      : error.message;
  log(`${state.phase} ${error.message}`);
  // Keep the page up so the browser shows the error, then stop.
  setTimeout(() => process.exit(1), 60_000);
  await new Promise(() => {});
}

state.phase = "Opening the studio";
log(`Starting the studio at ${url}`);
await new Promise((resolve) => loading.close(resolve));
loading.closeAllConnections?.();

const server = spawn(process.execPath, [nextBin, "start", "--port", String(port)], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => server.kill("SIGTERM"));
}
server.on("exit", (code) => {
  log(`The studio stopped${code ? ` (code ${code})` : ""}.`);
  process.exit(code ?? 0);
});
