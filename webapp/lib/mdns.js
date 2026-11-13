// Minimal mDNS browser (no dependencies): asks the LAN for _prismlamp._tcp.local and collects
// the lamps that answer. Works when the server can see multicast (bare metal, or Docker with
// network_mode: host on Linux). Returns [{host, port, name, ip}].
"use strict";
const dgram = require("node:dgram");

const SERVICE = "_prismlamp._tcp.local";

function encodeName(name) {
  const parts = name.split(".").filter(Boolean);
  const bufs = parts.map((p) => Buffer.concat([Buffer.from([Buffer.byteLength(p)]), Buffer.from(p)]));
  return Buffer.concat([...bufs, Buffer.from([0])]);
}

function query(name, type) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(1, 4); // one question
  const q = Buffer.alloc(4);
  q.writeUInt16BE(type, 0);
  q.writeUInt16BE(1, 2); // class IN
  return Buffer.concat([header, encodeName(name), q]);
}

function readName(buf, off, depth = 0) {
  const labels = [];
  let jumped = false;
  let next = off;
  while (off < buf.length && depth < 20) {
    const len = buf[off];
    if (len === 0) { off += 1; break; }
    if ((len & 0xc0) === 0xc0) {
      const ptr = ((len & 0x3f) << 8) | buf[off + 1];
      if (!jumped) next = off + 2;
      jumped = true;
      off = ptr;
      depth++;
      continue;
    }
    labels.push(buf.toString("utf8", off + 1, off + 1 + len));
    off += 1 + len;
  }
  return { name: labels.join("."), next: jumped ? next : off };
}

function parse(buf) {
  const records = [];
  const qd = buf.readUInt16BE(4);
  const total = buf.readUInt16BE(6) + buf.readUInt16BE(8) + buf.readUInt16BE(10);
  let off = 12;
  for (let i = 0; i < qd; i++) off = readName(buf, off).next + 4;
  for (let i = 0; i < total && off < buf.length; i++) {
    const { name, next } = readName(buf, off);
    off = next;
    const type = buf.readUInt16BE(off);
    const len = buf.readUInt16BE(off + 8);
    const data = off + 10;
    const rec = { name, type };
    if (type === 12) rec.ptr = readName(buf, data).name; // PTR
    if (type === 33) { rec.port = buf.readUInt16BE(data + 4); rec.target = readName(buf, data + 6).name; } // SRV
    if (type === 1 && len === 4) rec.ip = [...buf.subarray(data, data + 4)].join("."); // A
    records.push(rec);
    off = data + len;
  }
  return records;
}

function discover(timeoutMs = 2000) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
    const recs = [];
    const finish = () => {
      try { sock.close(); } catch (_) { /* already closed */ }
      const instances = recs.filter((r) => r.type === 12 && r.name === SERVICE).map((r) => r.ptr);
      const out = new Map();
      for (const inst of new Set(instances)) {
        const srv = recs.find((r) => r.type === 33 && r.name === inst);
        if (!srv) continue;
        const a = recs.find((r) => r.type === 1 && r.name === srv.target);
        const host = a ? a.ip : srv.target;
        out.set(host, { host: srv.port && srv.port !== 80 ? `${host}:${srv.port}` : host, name: inst.split(".")[0], ip: a ? a.ip : null });
      }
      resolve([...out.values()]);
    };
    sock.on("error", () => finish());
    sock.on("message", (msg) => { try { recs.push(...parse(msg)); } catch (_) { /* ignore bad packets */ } });
    sock.bind(0, () => {
      try {
        sock.setMulticastTTL(255);
        const q = query(SERVICE, 12);
        sock.send(q, 5353, "224.0.0.251");
        setTimeout(() => sock.send(q, 5353, "224.0.0.251"), 400);
      } catch (_) { /* no multicast here */ }
      setTimeout(finish, timeoutMs);
    });
  });
}

module.exports = { discover, _internal: { query, parse, encodeName } };
