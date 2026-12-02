// Prism Lamp desktop app: the control page in one double-click program.
// Packed into "Prism Lamp.exe" (and the Mac/Linux versions) by desktop/build.mjs as a Node.js
// single executable application. On start it unpacks the web app, starts it, and opens the browser.
// For development it also runs as `node desktop/launcher.js`.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { createRequire } = require("node:module");
const { execFile } = require("node:child_process");

let sea = null;
try { sea = require("node:sea"); if (!sea.isSea()) sea = null; } catch (_) { sea = null; }

process.title = "Prism Lamp";
const PORT = Number(process.env.PORT || 8080);

function userDir() {
  const home = os.homedir();
  if (process.platform === "win32") return path.join(process.env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "Prism Lamp");
  if (process.platform === "darwin") return path.join(home, "Library", "Application Support", "Prism Lamp");
  return path.join(process.env.XDG_DATA_HOME || path.join(home, ".local", "share"), "prism-lamp");
}

// Unpack the web app from the program file into the user's app-data folder (once per build).
function unpack() {
  const index = JSON.parse(sea.getAsset("index.json", "utf8")); // {build, files: [...]}
  const dir = path.join(userDir(), `app-${index.build}`);
  if (fs.existsSync(path.join(dir, ".complete"))) return dir;
  for (const rel of index.files) {
    const out = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(sea.getRawAsset(`app/${rel}`)));
  }
  fs.writeFileSync(path.join(dir, ".complete"), index.build);
  // tidy up older builds
  for (const d of fs.readdirSync(userDir())) {
    if (d.startsWith("app-") && d !== `app-${index.build}`) fs.rmSync(path.join(userDir(), d), { recursive: true, force: true });
  }
  return dir;
}

function openBrowser(url) {
  if (process.env.NO_BROWSER === "1") return;
  const done = () => {};
  if (process.platform === "win32") execFile("cmd", ["/c", "start", "", url], done);
  else if (process.platform === "darwin") execFile("open", [url], done);
  else execFile("xdg-open", [url], done);
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) out.push(a.address);
  }
  return out;
}

// Is a Prism Lamp app already running on this port? (double-clicking twice just opens the browser)
function alreadyRunning() {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port: PORT, path: "/api/lamps", timeout: 1000 }, (res) => {
      let body = "";
      res.on("data", (c) => { body += c; });
      res.on("end", () => { try { resolve(Array.isArray(JSON.parse(body))); } catch (_) { resolve(false); } });
    });
    req.on("timeout", () => { req.destroy(); resolve(false); });
    req.on("error", () => resolve(false));
  });
}

function fail(msg) {
  console.error("\n  " + msg + "\n\n  This window closes in 60 seconds.");
  setTimeout(() => process.exit(1), 60000);
}

async function main() {
  const local = `http://localhost:${PORT}`;
  if (await alreadyRunning()) {
    console.log(`\n  Prism Lamp is already running. Opening ${local}/app ...`);
    openBrowser(`${local}/app`);
    setTimeout(() => process.exit(0), 3000);
    return;
  }

  let appDir;
  try { appDir = sea ? unpack() : path.join(__dirname, "..", "webapp"); }
  catch (e) { return fail(`Could not unpack the app: ${e.message}`); }
  if (!process.env.DATA_DIR) process.env.DATA_DIR = sea ? path.join(userDir(), "data") : path.join(appDir, "data");

  const web = createRequire(path.join(appDir, "server.js"))("./server.js");
  web.server.on("error", (e) => {
    if (e.code === "EADDRINUSE") fail(`Another program is already using port ${PORT}. Close it and start Prism Lamp again.`);
    else fail(`The control page could not start: ${e.message}`);
  });
  web.start((port) => {
    const phone = lanAddresses().map((ip) => `http://${ip}:${port}/app`);
    console.log([
      "",
      "  =====================================================",
      "   Prism Lamp is running.",
      "  =====================================================",
      "",
      `   Control page (this computer):  http://localhost:${port}/app`,
      ...(phone.length ? [`   From your phone, on the same Wi-Fi:  ${phone.join("  or  ")}`] : []),
      `   Set up or update a lamp:       http://localhost:${port}/flash`,
      "",
      "   Keep this window open while you use the lamps.",
      "   Close it to stop Prism Lamp.",
      "",
      `   Your lamps list is saved in: ${process.env.DATA_DIR}`,
      "",
    ].join("\n"));
    openBrowser(`http://localhost:${port}/app`);
  });
}

process.on("uncaughtException", (e) => fail(`Something went wrong: ${e && e.stack ? e.stack : e}`));
main();
