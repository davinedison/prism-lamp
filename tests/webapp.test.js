// End-to-end tests: web app server <-> simulated lamp (real firmware compiled for desktop).
// Run: node --test tests/   (needs the simulator built: make -C simulator)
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "prism-web-"));
let lampPort, webPort, lampProc, webProc, base;

const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(url) {
  for (let i = 0; i < 100; i++) { try { await fetch(url); return; } catch (_) { await sleep(50); } }
  throw new Error("not up: " + url);
}
async function j(p, opts = {}) {
  const r = await fetch(base + p, { method: opts.method || "GET", headers: { "Content-Type": "application/json" }, body: opts.body ? JSON.stringify(opts.body) : opts.raw });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch (_) { data = text; }
  return { status: r.status, data, headers: r.headers };
}

before(async () => {
  execFileSync("make", ["-s", "-C", path.join(ROOT, "simulator")]);
  lampPort = await freePort();
  webPort = await freePort();
  fs.writeFileSync(path.join(tmp, "prefs.txt"), "prism.ssid\tHomeNet\nprism.name\tTest Lamp\n");
  lampProc = spawn(SIM, [], { env: { ...process.env, SIM_PORT: String(lampPort), SIM_BIND: "127.0.0.1", SIM_PREFS: path.join(tmp, "prefs.txt"), SIM_SERVO_LOG: path.join(tmp, "servo.csv") }, stdio: "ignore" });
  webProc = spawn(process.execPath, [path.join(ROOT, "webapp", "server.js")], { env: { ...process.env, PORT: String(webPort), DATA_DIR: path.join(tmp, "data"), LAMP_TIMEOUT_MS: "800", DISCOVER_MS: "300", AUTO_ADOPT: "0" }, stdio: "ignore" });
  base = `http://127.0.0.1:${webPort}`;
  await waitFor(`http://127.0.0.1:${lampPort}/api/state`);
  await waitFor(base + "/api/health");
});
after(() => { lampProc && lampProc.kill(); webProc && webProc.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

test("pages and assets are served", async () => {
  for (const p of ["/", "/app", "/css/style.css", "/js/app.js", "/js/slats.js", "/img/lamp_hero.webp"]) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
  }
  const home = await (await fetch(base + "/")).text();
  assert.match(home, /Prism Lamp/);
  assert.equal((await fetch(base + "/nope")).status, 404);
});

test("path traversal is blocked", async () => {
  const r = await fetch(base + "/..%2Fserver.js");
  assert.notEqual(r.status, 200);
  const r2 = await fetch(base + "/%2e%2e/%2e%2e/etc/passwd");
  assert.notEqual(r2.status, 200);
});

test("starts with no lamps", async () => {
  const r = await j("/api/lamps");
  assert.deepEqual(r.data, []);
});

test("rejects internet hosts and junk addresses", async () => {
  for (const host of ["8.8.8.8", "example.com", "http://evil.com/x", "a b", "", "192.168.1.5:99999"]) {
    const r = await j("/api/lamps", { method: "POST", body: { host } });
    assert.equal(r.status, 400, host);
  }
});

test("rejects a LAN address with no lamp", async () => {
  const r = await j("/api/lamps", { method: "POST", body: { host: "127.0.0.1:1" } });
  assert.equal(r.status, 502);
});

let lampId;
test("adds the simulated lamp and reads its state", async () => {
  const r = await j("/api/lamps", { method: "POST", body: { host: `http://127.0.0.1:${lampPort}/` } });
  assert.equal(r.status, 201);
  assert.equal(r.data.name, "Test Lamp");
  assert.equal(r.data.online, true);
  lampId = r.data.id;
  const again = await j("/api/lamps", { method: "POST", body: { host: `127.0.0.1:${lampPort}` } });
  assert.equal(again.status, 200);                 // same lamp, not a duplicate
  assert.equal((await j("/api/lamps")).data.length, 1);
  assert.ok(fs.existsSync(path.join(tmp, "data", "lamps.json")));
});

test("opens the slats through the server and the lamp gets there", async () => {
  const r = await j(`/api/lamps/${lampId}/open`, { method: "POST", body: { open: 70 } });
  assert.equal(r.status, 200);
  assert.equal(r.data.open, 70);
  let s;
  for (let i = 0; i < 80; i++) { s = (await j(`/api/lamps/${lampId}/state`)).data.state; if (!s.moving) break; await sleep(100); }
  assert.equal(s.position, 70);
  const clamp = await j(`/api/lamps/${lampId}/open`, { method: "POST", body: { open: 250 } });
  assert.equal(clamp.data.open, 100);
  const bad = await j(`/api/lamps/${lampId}/open`, { method: "POST", body: { open: "abc" } });
  assert.equal(bad.status, 400);
  const badJson = await j(`/api/lamps/${lampId}/open`, { method: "POST", raw: "{oops" });
  assert.equal(badJson.status, 400);
});

test("stop works", async () => {
  await j(`/api/lamps/${lampId}/open`, { method: "POST", body: { open: 0 } });
  await sleep(600);
  const r = await j(`/api/lamps/${lampId}/stop`, { method: "POST" });
  assert.equal(r.status, 200);
  await sleep(800);
  const s = (await j(`/api/lamps/${lampId}/state`)).data.state;
  assert.equal(s.moving, false);
  assert.ok(s.position > 0 && s.position < 100);
});

test("config round-trip and rename", async () => {
  const r = await j(`/api/lamps/${lampId}/config`, { method: "POST", body: { center_us: 1520, dir: -1, speed: 40, release_when_idle: false, name: "Kamar" } });
  assert.equal(r.status, 200);
  assert.deepEqual([r.data.center_us, r.data.dir, r.data.speed, r.data.release_when_idle, r.data.name], [1520, -1, 40, false, "Kamar"]);
  const list = (await j("/api/lamps")).data;
  assert.equal(list[0].name, "Kamar");
  const p = await j(`/api/lamps/${lampId}`, { method: "PATCH", body: { name: "Ruang Tamu" } });
  assert.equal(p.data.name, "Ruang Tamu");
});

test("servo tuning: move by hand, save closed and open, clear", async () => {
  let r = await j(`/api/lamps/${lampId}/servo`, { method: "POST", body: { us: 1620 } });
  assert.equal(r.status, 200);
  assert.equal(r.data.pulse_us, 1620);
  assert.equal(r.data.manual, true);
  assert.equal((await j(`/api/lamps/${lampId}/servo`, { method: "POST", body: { us: "x" } })).status, 400);
  r = await j(`/api/lamps/${lampId}/servo`, { method: "POST", body: { deg: 90 } });   // like servo.write(90)
  assert.equal(r.data.pulse_us, 1472);
  assert.equal(r.data.angle, 90);
  r = await j(`/api/lamps/${lampId}/config`, { method: "POST", body: { closed_deg: 120 } });
  assert.equal(r.data.closed_us, 1781);
  r = await j(`/api/lamps/${lampId}/config`, { method: "POST", body: { closed_deg: -1 } });
  assert.equal(r.data.closed_us, 0);
  r = await j(`/api/lamps/${lampId}/config`, { method: "POST", body: { closed_us: 1620, open_us: 99999 } });
  assert.equal(r.data.closed_us, 1620);
  assert.equal(r.data.open_us, 2500);
  r = await j(`/api/lamps/${lampId}/config`, { method: "POST", body: { closed_us: 0, open_us: 0 } });
  assert.deepEqual([r.data.closed_us, r.data.open_us], [0, 0]);
  r = await j(`/api/lamps/${lampId}/stop`, { method: "POST" });
  assert.equal(r.data.manual, false);
});

test("offline lamp is reported, not a crash", async () => {
  lampProc.kill("SIGKILL");
  await sleep(200);
  const list = (await j("/api/lamps")).data;
  assert.equal(list[0].online, false);
  const r = await j(`/api/lamps/${lampId}/open`, { method: "POST", body: { open: 10 } });
  assert.equal(r.status, 504);
});

test("discover returns a list even with no lamps around", async () => {
  const r = await j("/api/discover", { method: "POST" });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data));
});

test("removes the lamp", async () => {
  assert.equal((await j(`/api/lamps/${lampId}`, { method: "DELETE" })).status, 200);
  assert.deepEqual((await j("/api/lamps")).data, []);
  assert.equal((await j(`/api/lamps/${lampId}/state`)).status, 404);
});
