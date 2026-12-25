#!/usr/bin/env node
// Builds "S3V7N Digital Frames.app" for this folder, so the studio opens with
// a double click. macOS only. Run it again if you move the project folder.
//
//   npm run mac-app                       -> ~/Applications
//   npm run mac-app -- --dest /Applications
//   npm run mac-app -- --port 3100

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

if (process.platform !== "darwin") {
  console.error("The Mac app can only be built on macOS. Use `npm run app` on other systems.");
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    dest: { type: "string", default: path.join(os.homedir(), "Applications") },
    port: { type: "string", default: "3000" },
  },
});
if (!/^\d{2,5}$/.test(values.port)) {
  console.error("--port must be a number, for example 3000.");
  process.exit(1);
}

const here = import.meta.dirname;
const repo = path.resolve(here, "../..");
const appName = "S3V7N Digital Frames";
const app = path.join(values.dest, `${appName}.app`);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "ignore", "inherit"] });
const asString = (s) => s.replaceAll("\\", "\\\\").replaceAll('"', '\\"');

const work = mkdtempSync(path.join(os.tmpdir(), "sdf-app-"));
try {
  const script = readFileSync(path.join(here, "SDF.applescript"), "utf8")
    .replaceAll("__REPO__", asString(repo))
    .replaceAll("__PORT__", values.port);
  const scriptFile = path.join(work, "SDF.applescript");
  writeFileSync(scriptFile, script);

  mkdirSync(values.dest, { recursive: true });
  rmSync(app, { recursive: true, force: true });
  run("osacompile", ["-s", "-o", app, scriptFile]); // -s: stay open, so Quit can stop the studio

  // Icon: AppIcon.png -> .icns, replacing the default script icon.
  const iconset = path.join(work, "AppIcon.iconset");
  mkdirSync(iconset);
  const source = path.join(here, "AppIcon.png");
  for (const size of [16, 32, 128, 256, 512]) {
    run("sips", ["-z", String(size), String(size), source, "--out", path.join(iconset, `icon_${size}x${size}.png`)]);
    run("sips", ["-z", String(size * 2), String(size * 2), source, "--out", path.join(iconset, `icon_${size}x${size}@2x.png`)]);
  }
  const resources = path.join(app, "Contents", "Resources");
  run("iconutil", ["-c", "icns", iconset, "-o", path.join(work, "AppIcon.icns")]);
  copyFileSync(path.join(work, "AppIcon.icns"), path.join(resources, "applet.icns"));
  rmSync(path.join(resources, "Assets.car"), { force: true }); // newer macOS prefers this over applet.icns

  const plist = path.join(app, "Contents", "Info.plist");
  run("plutil", ["-replace", "CFBundleIdentifier", "-string", "digital.s3v7n.frames", plist]);
  run("plutil", ["-replace", "CFBundleName", "-string", appName, plist]);
  // The edits above break osacompile's signature; sign again for this Mac only.
  try {
    run("codesign", ["--force", "--deep", "--sign", "-", app]);
  } catch {
    console.warn("Could not sign the app. It still runs on Intel Macs.");
  }
  run("touch", [app]); // refresh the Finder icon
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (!existsSync(path.join(repo, ".env.local"))) {
  console.log("Tip: copy .env.example to .env.local and add your Claude API key to write new stories.");
}
console.log(`Created ${app}`);
console.log("Open it from Applications or Launchpad, and drag it to the Dock to keep it there.");
console.log("The first launch installs and builds the app, which takes a few minutes.");
