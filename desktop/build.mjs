// Builds the "download and run" Prism Lamp apps into ../release/:
//   Windows/Prism Lamp.exe, Mac (Apple chip)/Prism Lamp, Mac (Intel)/Prism Lamp, Linux (x64 | ARM)/prism-lamp
// plus the firmware files and the user manual, and one .zip per system for publishing.
//
// Each app is a Node.js single executable application (SEA): an official Node.js binary with the
// web app (server, pages, firmware for the setup page) packed inside. No install needed.
//
// Run on a Mac (the Mac apps need codesign):   node desktop/build.mjs
// Options:  --only=win,mac-arm64   build only some systems
//
// Needs internet the first time: it downloads the matching Node.js binaries from nodejs.org
// (checked against nodejs.org's SHA-256 list) and postject from npm. Downloads are cached in desktop/.cache/.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const WEB = path.join(ROOT, "webapp");
const OUT = path.join(ROOT, "release");
const CACHE = path.join(HERE, ".cache");
const WORK = path.join(CACHE, "work");
const NODE_VER = process.version; // the blob must be made by the same Node.js version as the binaries
const POSTJECT = "postject@1.0.0-alpha.6";
const FUSE = "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2";

const TARGETS = {
  "win":         { dist: `node-${NODE_VER}-win-x64.zip`,      bin: "node.exe",  folder: "Windows",          name: "Prism Lamp.exe" },
  "mac-arm64":   { dist: `node-${NODE_VER}-darwin-arm64.tar.gz`, bin: "bin/node", folder: "Mac (Apple chip)", name: "Prism Lamp", mac: true },
  "mac-x64":     { dist: `node-${NODE_VER}-darwin-x64.tar.gz`,   bin: "bin/node", folder: "Mac (Intel)",      name: "Prism Lamp", mac: true },
  "linux-x64":   { dist: `node-${NODE_VER}-linux-x64.tar.xz`,    bin: "bin/node", folder: "Linux (x64)",      name: "prism-lamp" },
  "linux-arm64": { dist: `node-${NODE_VER}-linux-arm64.tar.xz`,  bin: "bin/node", folder: "Linux (ARM, Raspberry Pi)", name: "prism-lamp" },
};

const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const targets = Object.keys(TARGETS).filter((k) => !only.length || only.includes(k));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", ...opts });

// ---------------------------------------------------------------- 1. collect the web app
function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.name === ".DS_Store") return [];
    return d.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join("/")];
  });
}
const files = ["server.js", ...walk(path.join(WEB, "lib")).map((f) => `lib/${f}`), ...walk(path.join(WEB, "public")).map((f) => `public/${f}`)];
const hash = crypto.createHash("sha256");
for (const f of files) { hash.update(f); hash.update(fs.readFileSync(path.join(WEB, f))); }
const build = hash.digest("hex").slice(0, 12);
const manifest = JSON.parse(fs.readFileSync(path.join(WEB, "public/flash/manifest.json"), "utf8"));
const coreH = fs.readFileSync(path.join(ROOT, "firmware/prism_lamp/lamp_core.h"), "utf8");
const fwSource = (coreH.match(/FW_VERSION = "([^"]+)"/) || [])[1];
if (fwSource !== manifest.version) {
  console.warn(`\n!! The setup page has firmware ${manifest.version} but the source is ${fwSource}. Run desktop/update_firmware.sh first.\n`);
}
console.log(`Web app: ${files.length} files, build ${build}; firmware ${manifest.version}; Node.js ${NODE_VER}`);

fs.mkdirSync(WORK, { recursive: true });
fs.writeFileSync(path.join(WORK, "index.json"), JSON.stringify({ build, files }));
const assets = { "index.json": path.join(WORK, "index.json") };
for (const f of files) assets[`app/${f}`] = path.join(WEB, f);
const blob = path.join(WORK, "sea-prep.blob");
fs.writeFileSync(path.join(WORK, "sea-config.json"), JSON.stringify({
  main: path.join(HERE, "launcher.js"), output: blob, disableExperimentalSEAWarning: true,
  useSnapshot: false, useCodeCache: false, assets,
}, null, 2));
run(process.execPath, ["--experimental-sea-config", path.join(WORK, "sea-config.json")]);

// ---------------------------------------------------------------- 2. get the Node.js binaries
async function download(url, dest) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}
const sumsFile = path.join(CACHE, `SHASUMS256-${NODE_VER}.txt`);
if (!fs.existsSync(sumsFile)) await download(`https://nodejs.org/dist/${NODE_VER}/SHASUMS256.txt`, sumsFile);
const sums = Object.fromEntries(fs.readFileSync(sumsFile, "utf8").trim().split("\n").map((l) => l.split(/\s+/).reverse()));

async function nodeBinary(t) {
  const archive = path.join(CACHE, t.dist);
  if (!fs.existsSync(archive)) { console.log(`Downloading ${t.dist} ...`); await download(`https://nodejs.org/dist/${NODE_VER}/${t.dist}`, archive); }
  const got = crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
  if (got !== sums[t.dist]) { fs.rmSync(archive); throw new Error(`${t.dist}: checksum mismatch, deleted. Run again.`); }
  const dir = path.join(CACHE, t.dist.replace(/\.(zip|tar\.gz|tar\.xz)$/, ""));
  if (!fs.existsSync(dir)) {
    if (t.dist.endsWith(".zip")) run("unzip", ["-q", archive, "-d", CACHE]);
    else run("tar", ["-xf", archive, "-C", CACHE]);
  }
  return path.join(dir, t.bin);
}

// ---------------------------------------------------------------- 3. make each app
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const key of targets) {
  const t = TARGETS[key];
  const dir = path.join(OUT, t.folder);
  fs.mkdirSync(dir, { recursive: true });
  const exe = path.join(dir, t.name);
  fs.copyFileSync(await nodeBinary(t), exe);
  fs.chmodSync(exe, 0o755);
  if (t.mac) run("codesign", ["--remove-signature", exe]);
  const args = [exe, "NODE_SEA_BLOB", blob, "--sentinel-fuse", FUSE];
  if (t.mac) args.push("--macho-segment-name", "NODE_SEA");
  run("npx", ["--yes", POSTJECT, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  if (t.mac) run("codesign", ["--sign", "-", exe]);
  console.log(`Built ${path.relative(ROOT, exe)} (${(fs.statSync(exe).size / 1e6).toFixed(0)} MB)`);
}

// ---------------------------------------------------------------- 4. firmware, manual, read-me, zips
const fwOut = path.join(OUT, "Firmware (advanced)");
fs.mkdirSync(fwOut, { recursive: true });
for (const f of fs.readdirSync(path.join(WEB, "public/flash/firmware"))) fs.copyFileSync(path.join(WEB, "public/flash/firmware", f), path.join(fwOut, f));
fs.writeFileSync(path.join(fwOut, "README.txt"), [
  `Prism Lamp firmware ${manifest.version} for ESP32 (ESP32 Dev Module, 4 MB flash).`,
  "",
  "You don't need these files for a normal setup: the Prism Lamp app flashes the lamp for you",
  "(open the app, then 'Set up a new lamp').",
  "",
  "To flash them by hand with esptool:",
  "  esptool --chip esp32 --port PORT --baud 921600 write_flash --flash-mode dio --flash-freq 80m --flash-size 4MB \\",
  "    0x1000 bootloader.bin 0x8000 partitions.bin 0xe000 boot_app0.bin 0x10000 prism_lamp.bin",
  "",
].join("\n"));
const manual = path.join(ROOT, "docs/Prism_Lamp_User_Manual.pdf");
if (fs.existsSync(manual)) fs.copyFileSync(manual, path.join(OUT, "Prism Lamp User Manual.pdf"));
fs.copyFileSync(path.join(HERE, "START_HERE.txt"), path.join(OUT, "START HERE.txt"));

const zips = path.join(OUT, "zips");
fs.mkdirSync(zips);
const zipName = { "win": "Windows", "mac-arm64": "Mac-Apple-chip", "mac-x64": "Mac-Intel", "linux-x64": "Linux-x64", "linux-arm64": "Linux-ARM" };
for (const key of targets) {
  const t = TARGETS[key];
  const stage = path.join(WORK, "zip", `Prism Lamp ${manifest.version}`);
  fs.rmSync(path.join(WORK, "zip"), { recursive: true, force: true });
  fs.mkdirSync(stage, { recursive: true });
  for (const f of [t.name]) fs.copyFileSync(path.join(OUT, t.folder, f), path.join(stage, f));
  fs.chmodSync(path.join(stage, t.name), 0o755);
  for (const f of ["START HERE.txt", "Prism Lamp User Manual.pdf"]) if (fs.existsSync(path.join(OUT, f))) fs.copyFileSync(path.join(OUT, f), path.join(stage, f));
  const zip = path.join(zips, `Prism-Lamp-${manifest.version}-${zipName[key]}.zip`);
  if (process.platform === "darwin") run("ditto", ["-c", "-k", "--keepParent", stage, zip]);
  else run("zip", ["-qr", zip, path.basename(stage)], { cwd: path.dirname(stage) });
  console.log(`Zipped ${path.relative(ROOT, zip)} (${(fs.statSync(zip).size / 1e6).toFixed(0)} MB)`);
}
console.log(`\nDone: ${path.relative(process.cwd(), OUT) || OUT}`);
