// Auto-adopt: the web app finds a lamp that just joined the Wi-Fi and adds it by itself.
// Discovery is faked with MDNS_FAKE (the simulator has no real mDNS); everything else is the real server + firmware.
// Run: node --test tests/adopt.test.js   (needs the simulator built: make -C simulator)
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");

const ROOT = path.join(__dirname, "..");
const SIM = path.join(ROOT, "simulator", "lamp_sim");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "prism-adopt-"));
let lampPort, deadPort, webPort, lampProc, webProc, base, lampId;

const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(url) {
  for (let i = 0; i < 100; i++) { try { await fetch(url); return; } catch (_) { await sleep(50); } }
  throw new Error("not up: " + url);
}
async function j(p, opts = {}) {
  const r = await fetch(base + p, { method: opts.method || "GET", headers: { "Content-Type": "application/json" }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  return { status: r.status, data: await r.json() };
}

before(async () => {
  execFileSync("make", ["-s", "-C", path.join(ROOT, "simulator")]);
  lampPort = await freePort();
  deadPort = await freePort();   // nothing listens here: a "device" that is not a lamp
  webPort = await freePort();
  fs.writeFileSync(path.join(tmp, "prefs.txt"), "prism.ssid\tHomeNet\nprism.name\tBedroom\n");
  lampProc = spawn(SIM, [], { env: { ...process.env, SIM_PORT: String(lampPort), SIM_BIND: "127.0.0.1", SIM_PREFS: path.join(tmp, "prefs.txt") }, stdio: "ignore" });
  await waitFor(`http://127.0.0.1:${lampPort}/api/state`);
  webProc = spawn(process.execPath, [path.join(ROOT, "webapp", "server.js")], {
    env: { ...process.env, PORT: String(webPort), DATA_DIR: path.join(tmp, "data"), LAMP_TIMEOUT_MS: "800",
           ADOPT_EVERY_MS: "3000", MDNS_FAKE: `127.0.0.1:${deadPort},127.0.0.1:${lampPort}` },
    stdio: "ignore" });
  base = `http://127.0.0.1:${webPort}`;
  await waitFor(base + "/api/health");
});
after(() => { lampProc && lampProc.kill(); webProc && webProc.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

test("a new lamp is added by itself, with its own name", async () => {
  let list = [];
  for (let i = 0; i < 40 && !list.length; i++) { await sleep(100); list = (await j("/api/lamps")).data; }
  assert.equal(list.length, 1, "lamp was not adopted");
  assert.equal(list[0].host, `127.0.0.1:${lampPort}`);
  assert.equal(list[0].name, "Bedroom");
  assert.equal(list[0].auto, true);
  assert.equal(list[0].online, true);
  assert.match(list[0].id, /^lamp-/);
  lampId = list[0].id;
});

test("a device that is not a lamp is skipped, and looking again adds nothing twice", async () => {
  const r = await j("/api/adopt", { method: "POST" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.added, []);
  assert.equal((await j("/api/lamps")).data.length, 1);
});

test("the adopted lamp can be controlled", async () => {
  const r = await j(`/api/lamps/${lampId}/open`, { method: "POST", body: { open: 40 } });
  assert.equal(r.status, 200);
  assert.equal(r.data.open, 40);
});

test("a removed lamp is not auto-added again", async () => {
  assert.equal((await j(`/api/lamps/${lampId}`, { method: "DELETE" })).status, 200);
  assert.deepEqual((await j("/api/adopt", { method: "POST" })).data.added, []);
  await sleep(3500);   // one timer round too
  assert.deepEqual((await j("/api/lamps")).data, []);
  const ignored = JSON.parse(fs.readFileSync(path.join(tmp, "data", "ignored.json"), "utf8"));
  assert.deepEqual(ignored, [lampId]);
});

test("adding it by hand still works, and a new address updates the same lamp", async () => {
  let r = await j("/api/lamps", { method: "POST", body: { host: `127.0.0.1:${lampPort}` } });
  assert.equal(r.status, 201);
  assert.equal(r.data.id, lampId);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, "data", "ignored.json"), "utf8")), []);
  r = await j("/api/lamps", { method: "POST", body: { host: `localhost:${lampPort}` } });   // "moved" to another address
  assert.equal(r.status, 200);
  const list = (await j("/api/lamps")).data;
  assert.equal(list.length, 1);
  assert.equal(list[0].host, `localhost:${lampPort}`);
});
