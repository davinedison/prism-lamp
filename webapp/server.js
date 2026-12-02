// Prism Lamp web app: landing page + control panel + a small API that talks to the lamps on the LAN.
// Zero npm dependencies (Node 20+). Run: node server.js   (PORT, DATA_DIR, LAMPS, ALLOW_ANY_HOST, AUTO_ADOPT, ADOPT_EVERY_MS)
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const net = require("node:net");
const { discover } = require("./lib/mdns");

const PORT = Number(process.env.PORT || 8080);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const PUBLIC = path.join(__dirname, "public");
const LAMP_TIMEOUT_MS = Number(process.env.LAMP_TIMEOUT_MS || 2500);
const ALLOW_ANY_HOST = process.env.ALLOW_ANY_HOST === "1";
const STORE = path.join(DATA_DIR, "lamps.json");
const IGNORED_STORE = path.join(DATA_DIR, "ignored.json");   // lamps the user removed: never auto-added again
// Auto-adopt: look for new lamps on the network (mDNS) every ADOPT_EVERY_MS and add them by themselves.
const AUTO_ADOPT = process.env.AUTO_ADOPT !== "0";
const ADOPT_EVERY_MS = Math.max(3000, Number(process.env.ADOPT_EVERY_MS || 15000));
// MDNS_FAKE=host1,host2 makes discovery return those hosts (tests only; the simulator has no real mDNS).
const findLamps = process.env.MDNS_FAKE
  ? async () => process.env.MDNS_FAKE.split(",").map((h) => h.trim()).filter(Boolean).map((host) => ({ host, name: host }))
  : () => discover(Number(process.env.DISCOVER_MS || 2000));

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".bin": "application/octet-stream", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2",
};

// ------------------------------------------------------------------ lamp registry (JSON file)
let lamps = []; // [{id, name, host, auto?}]
let ignored = new Set(); // lamp ids ("lamp-a1b2c3")

function loadLamps() {
  try { lamps = JSON.parse(fs.readFileSync(STORE, "utf8")); } catch (_) { lamps = []; }
  try { ignored = new Set(JSON.parse(fs.readFileSync(IGNORED_STORE, "utf8"))); } catch (_) { ignored = new Set(); }
  for (const h of (process.env.LAMPS || "").split(",").map((s) => s.trim()).filter(Boolean)) {
    if (!lamps.some((l) => l.host === h) && validHost(h)) lamps.push({ id: idFor(h), name: h, host: h, fromEnv: true });
  }
}

async function saveLamps() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  const tmp = STORE + ".tmp";
  await fsp.writeFile(tmp, JSON.stringify(lamps.filter((l) => !l.fromEnv), null, 2));
  await fsp.rename(tmp, STORE);
  const tmp2 = IGNORED_STORE + ".tmp";
  await fsp.writeFile(tmp2, JSON.stringify([...ignored]));
  await fsp.rename(tmp2, IGNORED_STORE);
}

// Ask a host whether it is a Prism lamp and add it (or update the address of a lamp we already know:
// a DHCP lease can move it). Returns {lamp, created} or {error, code}.
async function adoptHost(host, name, auto = false) {
  const r = await lampFetch(host, "/api/state");
  if (!r.ok || !r.data || typeof r.data.open !== "number") return { code: 502, error: `No Prism lamp answered at ${host}` };
  const id = idFor(r.data.id ? `lamp-${r.data.id}` : host);
  if (auto && ignored.has(id)) return { code: 409, error: "removed by the user" };
  if (!auto) ignored.delete(id);
  const existing = lamps.find((l) => l.id === id || l.host === host);
  const nm = String(name || r.data.name || host).slice(0, 40);
  if (existing) Object.assign(existing, { host, name: name ? nm : existing.name, fromEnv: false });
  else lamps.push(auto ? { id, name: nm, host, auto: true, addedAt: Date.now() } : { id, name: nm, host });
  await saveLamps();
  return { lamp: lamps.find((l) => l.id === id || l.host === host), created: !existing };
}

let adopting = false;
async function adoptTick() {
  if (adopting) return [];
  adopting = true;
  const added = [];
  try {
    const found = (await findLamps()).filter((f) => validHost(f.host));
    for (const f of found) {
      if (lamps.some((l) => l.host === f.host)) continue;
      const res = await adoptHost(f.host, null, true);
      if (res.lamp) {
        added.push(res.lamp);
        console.log(`${res.created ? "Adopted new lamp" : "Lamp moved to"} ${res.lamp.name} at ${f.host}`);
      }
    }
  } catch (e) { console.error("auto-adopt:", e.message); }
  finally { adopting = false; }
  return added;
}

function idFor(host) {
  return host.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Lamps live on the home network. By default only LAN addresses / .local names are allowed, so this
// server can't be used to reach arbitrary internet hosts. ALLOW_ANY_HOST=1 turns that off.
function validHost(h) {
  if (typeof h !== "string" || h.length > 100) return false;
  const m = /^([a-zA-Z0-9.-]+)(?::(\d{1,5}))?$/.exec(h.trim());
  if (!m) return false;
  const [, name, port] = m;
  if (port && (Number(port) < 1 || Number(port) > 65535)) return false;
  if (ALLOW_ANY_HOST) return true;
  if (net.isIPv4(name)) {
    const [a, b] = name.split(".").map(Number);
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return name.endsWith(".local") || !name.includes(".") || name === "host.docker.internal";
}

async function lampFetch(host, apiPath, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), LAMP_TIMEOUT_MS);
  try {
    const r = await fetch(`http://${host}${apiPath}`, {
      method: opts.method || "GET",
      headers: opts.body ? { "Content-Type": "application/json" } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch (_) { data = { error: "lamp sent something that is not JSON" }; }
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 504, data: { error: e.name === "AbortError" ? "lamp did not answer" : "lamp unreachable" } };
  } finally {
    clearTimeout(t);
  }
}

async function withState(l) {
  const r = await lampFetch(l.host, "/api/state");
  const name = l.name === l.host && r.ok && r.data.name ? r.data.name : l.name;   // env lamps: use the lamp's own name
  return { id: l.id, name, host: l.host, auto: !!l.auto, addedAt: l.addedAt || null, online: r.ok, state: r.ok ? r.data : null, error: r.ok ? null : r.data.error };
}

// ------------------------------------------------------------------ http helpers
function send(res, code, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  res.end(body);
}

function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("body too large"), { code: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (_) { reject(Object.assign(new Error("invalid JSON"), { code: 400 })); }
    });
    req.on("error", reject);
  });
}

async function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath);
  if (rel === "/") rel = "/index.html";
  if (rel === "/app" || rel === "/app/") rel = "/app.html";
  if (rel === "/flash" || rel === "/flash/") rel = "/flash.html";
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: "forbidden" });
  try {
    const st = await fsp.stat(file);
    if (!st.isFile()) throw new Error("not a file");
    const ext = path.extname(file).toLowerCase();
    const isMedia = [".webp", ".png", ".jpg", ".svg", ".ico", ".woff2"].includes(ext);
    const lastMod = st.mtime.toUTCString();
    // html/css/js are revalidated every load (cheap 304), so an update shows up right away
    if (req.headers["if-modified-since"] === lastMod) { res.writeHead(304); return res.end(); }
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": st.size,
      "Cache-Control": isMedia ? "public, max-age=604800" : "no-cache",
      "Last-Modified": lastMod,
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  } catch (_) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    res.end('<!doctype html><meta charset=utf-8><title>Not found</title><p style="font-family:sans-serif">Not found. <a href="/">Home</a></p>');
  }
}

// ------------------------------------------------------------------ API routes
async function api(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const m = req.method;

  if (parts[1] === "health") return send(res, 200, { ok: true, lamps: lamps.length });

  if (parts[1] === "lamps" && parts.length === 2) {
    if (m === "GET") return send(res, 200, await Promise.all(lamps.map(withState)));
    if (m === "POST") {
      const b = await readBody(req);
      const host = String(b.host || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      if (!validHost(host)) return send(res, 400, { error: "Use the lamp's local address, e.g. 192.168.1.50 or prism-lamp-xxxx.local" });
      const a = await adoptHost(host, b.name);
      if (a.error) return send(res, a.code, { error: a.error });
      return send(res, a.created ? 201 : 200, await withState(a.lamp));
    }
  }

  if (parts[1] === "adopt" && m === "POST") {   // "look now" (the page calls this; it also runs on a timer)
    const added = await adoptTick();
    return send(res, 200, { added: await Promise.all(added.map(withState)) });
  }

  if (parts[1] === "discover" && m === "POST") {
    const found = await findLamps();
    return send(res, 200, found.filter((f) => validHost(f.host)));
  }

  if (parts[1] === "lamps" && parts[2]) {
    const lamp = lamps.find((l) => l.id === parts[2]);
    if (!lamp) return send(res, 404, { error: "unknown lamp" });
    const action = parts[3] || "";

    if (!action && m === "DELETE") {
      lamps = lamps.filter((l) => l !== lamp);
      if (lamp.id.startsWith("lamp-")) ignored.add(lamp.id);   // don't auto-add it again (adding by hand still works)
      await saveLamps();
      return send(res, 200, { ok: true });
    }
    if (!action && m === "PATCH") {
      const b = await readBody(req);
      if (typeof b.name === "string" && b.name.trim()) lamp.name = b.name.trim().slice(0, 40);
      await saveLamps();
      return send(res, 200, await withState(lamp));
    }
    if ((action === "state" || !action) && m === "GET") {
      const s = await withState(lamp);
      return send(res, s.online ? 200 : 504, s);
    }
    if (action === "open" && m === "POST") {
      const b = await readBody(req);
      const v = Number(b.open);
      if (b.open === null || b.open === undefined || b.open === "" || !Number.isFinite(v)) return send(res, 400, { error: "send {\"open\": 0-100}" });
      const r = await lampFetch(lamp.host, "/api/open", { method: "POST", body: { open: Math.max(0, Math.min(100, v)) } });
      return send(res, r.ok ? 200 : r.status, r.data);
    }
    if (action === "servo" && m === "POST") {   // tuning: hold the servo at a raw pulse
      const b = await readBody(req);
      const num = (x) => (x === null || x === undefined || x === "" ? NaN : Number(x));
      const deg = num(b.deg), us = num(b.us);
      let body;
      if (Number.isFinite(deg)) body = { deg: Math.round(Math.max(-4.3, Math.min(189.7, deg)) * 10) / 10 };   // like servo.write(), 500-2500 us
      else if (Number.isFinite(us)) body = { us: Math.round(Math.max(500, Math.min(2500, us))) };
      else return send(res, 400, { error: "send {\"deg\": -4.3-189.7} or {\"us\": 500-2500}" });
      const r = await lampFetch(lamp.host, "/api/servo", { method: "POST", body });
      return send(res, r.ok ? 200 : r.status, r.data);
    }
    if (action === "stop" && m === "POST") {
      const r = await lampFetch(lamp.host, "/api/stop", { method: "POST", body: {} });
      return send(res, r.ok ? 200 : r.status, r.data);
    }
    if (action === "config" && (m === "GET" || m === "POST")) {
      let body;
      if (m === "POST") {
        const b = await readBody(req);
        body = {};
        if (typeof b.name === "string") body.name = b.name.slice(0, 32);
        if (Number.isFinite(Number(b.center_us)) && b.center_us !== null && b.center_us !== "") body.center_us = Math.round(Number(b.center_us));
        if (b.dir === 1 || b.dir === -1) body.dir = b.dir;
        if (Number.isFinite(Number(b.speed)) && b.speed !== null && b.speed !== "") body.speed = Number(b.speed);
        if (typeof b.release_when_idle === "boolean") body.release_when_idle = b.release_when_idle;
        for (const k of ["closed_us", "open_us"]) {   // 0 clears; otherwise a servo pulse 500-2500
          const v = Number(b[k]);
          if (b[k] !== null && b[k] !== "" && b[k] !== undefined && Number.isFinite(v)) body[k] = v <= 0 ? 0 : Math.round(Math.max(500, Math.min(2500, v)));
        }
        if (b.reset_ends === true) body.reset_ends = true;   // back to the firmware's measured ends
        for (const k of ["closed_deg", "open_deg"]) {  // servo degrees 0-180; negative clears
          const v = Number(b[k]);
          if (b[k] !== null && b[k] !== "" && b[k] !== undefined && Number.isFinite(v)) body[k] = v < 0 ? -1 : Math.round(Math.min(189.7, v) * 10) / 10;
        }
      }
      const r = await lampFetch(lamp.host, "/api/config", m === "POST" ? { method: "POST", body } : {});
      if (r.ok && body && body.name) { lamp.name = body.name; await saveLamps(); }
      return send(res, r.ok ? 200 : r.status, r.data);
    }
  }
  return send(res, 404, { error: "not found" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "method not allowed" });
    return await serveStatic(req, res, url.pathname);
  } catch (e) {
    if (!res.headersSent) send(res, e.code && e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message || "server error" });
  }
});

loadLamps();

// Start listening and adding lamps. Used by `node server.js` and by the desktop app (desktop/launcher.js).
function start(onListening) {
  server.listen(PORT, () => {
    console.log(`Prism Lamp web app on http://localhost:${PORT}  (${lamps.length} lamp(s) configured` +
      `${AUTO_ADOPT ? `, adding new lamps automatically every ${ADOPT_EVERY_MS / 1000} s` : ""})`);
    if (AUTO_ADOPT) { setTimeout(adoptTick, 1000); setInterval(adoptTick, ADOPT_EVERY_MS).unref(); }
    if (onListening) onListening(PORT);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  return server;
}

if (require.main === module) start();

module.exports = { server, start, PORT, validHost, adoptTick, _reload: loadLamps };
