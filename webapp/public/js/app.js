// Prism Lamp control panel: one card per lamp, talks to the server API (/api/lamps/...).
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const t = (k) => window.I18N.t(k);
  const cards = new Map(); // id -> {el, view, lamp, dragging, sendTimer, cfg}
  let pollTimer = 0;

  // ------------------------------------------------------------ api
  async function api(path, opts = {}) {
    const r = await fetch(path, {
      method: opts.method || "GET",
      headers: opts.body ? { "Content-Type": "application/json" } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = null;
    try { data = await r.json(); } catch (_) { /* empty body */ }
    if (!r.ok) throw new Error((data && data.error) || `HTTP ${r.status}`);
    return data;
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  // ------------------------------------------------------------ cards
  function makeCard(lamp) {
    const el = $("#lampTpl").content.firstElementChild.cloneNode(true);
    const c = { el, lamp, dragging: false, sendTimer: 0, cfg: null, lastOpen: null };
    c.view = PrismSlats.create($(".view", el));
    const slider = $(".slider", el);

    const sendOpen = (v) => {
      clearTimeout(c.sendTimer);
      c.sendTimer = setTimeout(async () => {
        try { update(c, { ...c.lamp, online: true, state: await api(`/api/lamps/${c.lamp.id}/open`, { method: "POST", body: { open: v } }) }); }
        catch (e) { toast(e.message); }
        schedulePoll(250);
      }, 90);
    };
    slider.addEventListener("input", () => {
      c.dragging = true;
      const v = +slider.value;
      $(".pct", el).textContent = v;
      $(".ang", el).textContent = `${t("angle")} ${Math.round(PrismSlats.pctToAngle(v))}°`;
      sendOpen(v);
    });
    slider.addEventListener("change", () => { setTimeout(() => { c.dragging = false; }, 400); });

    el.addEventListener("click", async (e) => {
      const go = e.target.closest("[data-go]");
      if (go) {
        const v = +go.dataset.go;
        slider.value = v;
        $(".pct", el).textContent = v;
        try { update(c, { ...c.lamp, online: true, state: await api(`/api/lamps/${c.lamp.id}/open`, { method: "POST", body: { open: v } }) }); }
        catch (err) { toast(err.message); }
        schedulePoll(250);
        return;
      }
      if (e.target.closest("[data-stop]")) {
        try { await api(`/api/lamps/${c.lamp.id}/stop`, { method: "POST" }); } catch (err) { toast(err.message); }
        schedulePoll(200);
        return;
      }
      if (e.target.closest("[data-remove]")) {
        if (!confirm(t("confirm_remove"))) return;
        try { await api(`/api/lamps/${c.lamp.id}`, { method: "DELETE" }); toast(t("removed")); await refresh(); }
        catch (err) { toast(err.message); }
        return;
      }
      if (e.target.closest("[data-save]")) saveSettings(c);
    });

    // settings: load the lamp's config the first time the panel opens
    $("details", el).addEventListener("toggle", async (e) => {
      if (!e.target.open) return;
      try { fillSettings(c, await api(`/api/lamps/${c.lamp.id}/config`)); }
      catch (err) { $(".s-err", el).textContent = err.message; }
    });
    // live calibration: the servo follows the centre slider so you can line the pin up by eye
    let calTimer = 0;
    $(".s-center", el).addEventListener("input", (e) => {
      $(".s-center-v", el).textContent = e.target.value;
      clearTimeout(calTimer);
      calTimer = setTimeout(() => api(`/api/lamps/${c.lamp.id}/config`, { method: "POST", body: { center_us: +e.target.value } })
        .catch((err) => { $(".s-err", el).textContent = err.message; }), 120);
    });
    $(".s-speed", el).addEventListener("input", (e) => { $(".s-speed-v", el).textContent = e.target.value; });

    // servo tuning in servo degrees (like servo.write): move it by hand, then save that angle as the closed or open
    // end. The lamp is sent the matching pulse in us, so this works with any firmware 1.2+.
    let tuneTimer = 0;
    const tuneTo = (deg, now) => {
      deg = Math.round(Math.max(DEG_MIN, Math.min(DEG_MAX, deg)) * 10) / 10;
      const us = degToUs(deg);
      $(".t-us", el).value = deg;
      $(".t-us-n", el).value = deg.toFixed(1);
      showReadout(c, us);
      clearTimeout(tuneTimer);
      const go = () => api(`/api/lamps/${c.lamp.id}/servo`, { method: "POST", body: { us } })
        .catch((err) => { $(".s-err", el).textContent = err.message; });
      if (now) go(); else tuneTimer = setTimeout(go, 80);
    };
    $(".t-us", el).addEventListener("input", (e) => tuneTo(+e.target.value));
    // type an exact pulse: Enter or leaving the box sends it
    $(".t-us-n", el).addEventListener("change", (e) => { if (e.target.value !== "") tuneTo(+e.target.value, true); });
    $(".tune", el).addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      $(".s-err", el).textContent = "";
      try {
        if (b.dataset.step) tuneTo(+$(".t-us", el).value + +b.dataset.step, true);
        else if (b.dataset.set) {
          const cfg = await api(`/api/lamps/${c.lamp.id}/config`, { method: "POST", body: { [b.dataset.set]: degToUs(+$(".t-us", el).value) } });
          showTune(c, cfg); toast(t("tune_saved"));
        } else if (b.dataset.try) {
          await api(`/api/lamps/${c.lamp.id}/open`, { method: "POST", body: { open: +b.dataset.try } });
          schedulePoll(0);
        } else if ("tuneClear" in b.dataset) {
          const cfg = await api(`/api/lamps/${c.lamp.id}/config`, { method: "POST", body: { reset_ends: true } });
          showTune(c, cfg); toast(t("tune_cleared"));
        }
      } catch (err) { $(".s-err", el).textContent = err.message; }
    });

    window.I18N.apply(el);
    $("#lamps").appendChild(el);
    cards.set(lamp.id, c);
    return c;
  }

  // ------------------------------------------------------------ servo readout
  // The MG90S has no position sensor, so this is worked out from the pulse the lamp is sending,
  // with the same CAD table as the firmware (lamp_core.h HORN_TABLE: horn angle at 0, 5 ... 100 % open).
  const HORN = [31.285, 28.565, 25.716, 22.755, 19.696, 16.552, 13.336, 10.061, 6.738, 3.381, 0.000,
    -3.393, -6.785, -10.166, -13.522, -16.841, -20.109, -23.313, -26.438, -29.468, -32.385];
  const US_PER_DEG = (2400 - 500) / 180;
  // servo degrees as in plain Arduino code (servo.attach(pin); servo.write(deg)): 0-180 deg -> 544-2400 us
  // v1.4.1: past 0-180 too, as far as the servo library goes (500-2500 us)
  const DEG_MIN = -4.3, DEG_MAX = 189.7;
  const degToUs = (d) => Math.max(500, Math.min(2500, Math.floor(544 + d * (2400 - 544) / 180 + 1e-3)));   // = servo.write(deg) inside 0-180
  const usToDeg = (us) => { const d = ((us - 544) * 180) / (2400 - 544), r = Math.round(d); return r - d >= 0 && r - d < 0.1 ? r : d; };
  function estimate(us, cfg) {
    let horn;
    if (cfg && cfg.closed_us > 0 && cfg.open_us > 0 && cfg.closed_us !== cfg.open_us) {
      horn = HORN[0] + ((us - cfg.closed_us) / (cfg.open_us - cfg.closed_us)) * (HORN[20] - HORN[0]);
    } else {
      horn = ((cfg && cfg.dir) || 1) * (us - ((cfg && cfg.center_us) || 1500)) / US_PER_DEG;
    }
    let pct, past = 0;
    if (horn > HORN[0]) { pct = 0; past = horn - HORN[0] > 0.3 ? -1 : 0; }
    else if (horn < HORN[20]) { pct = 100; past = HORN[20] - horn > 0.3 ? 1 : 0; }
    else {
      let i = 0;
      while (i < 19 && horn < HORN[i + 1]) i++;
      pct = 5 * (i + (HORN[i] - horn) / (HORN[i] - HORN[i + 1]));
    }
    return { pct, slat: PrismSlats.pctToAngle(pct), past };
  }
  function showReadout(c, us) {
    const e = estimate(us, c.cfg);
    let txt = t("read").replace("{deg}", usToDeg(us).toFixed(1)).replace("{us}", us)
      .replace("{slat}", Math.round(e.slat)).replace("{pct}", Math.round(e.pct));
    if (e.past) txt += " · " + t(e.past < 0 ? "past_closed" : "past_open");
    $(".us-live", c.el).textContent = `· ${t("pulse")} ${usToDeg(us).toFixed(1)}°`;
    const r = $(".t-read", c.el);
    r.textContent = txt;
    r.classList.toggle("warn", !!e.past);
    c.view.set(e.pct);                     // the slat drawing follows while tuning
  }

  function fillSettings(c, cfg) {
    const el = c.el;
    c.cfg = cfg;
    $(".s-name", el).value = c.lamp.name || cfg.name;
    $(".s-center", el).value = cfg.center_us;
    $(".s-center-v", el).textContent = cfg.center_us;
    $(".s-speed", el).value = Math.round(cfg.speed);
    $(".s-speed-v", el).textContent = Math.round(cfg.speed);
    $(".s-dir", el).checked = cfg.dir === -1;
    $(".s-rel", el).checked = !!cfg.release_when_idle;
    $(".s-err", el).textContent = "";
    const us = (c.lamp.state && c.lamp.state.pulse_us) || cfg.closed_us || cfg.center_us || 1500;
    const deg = Math.round(usToDeg(us) * 10) / 10;
    $(".t-us", el).value = deg;
    $(".t-us-n", el).value = deg.toFixed(1);
    showTune(c, cfg);
    showReadout(c, us);
    // servo tuning needs lamp firmware 1.2.0+
    const fw = ((c.lamp.state && c.lamp.state.fw) || "0").split(".").map(Number);
    const ok = fw[0] > 1 || (fw[0] === 1 && (fw[1] || 0) >= 2);
    $(".tune", el).querySelectorAll("input, button").forEach((b) => { b.disabled = !ok; });
    if (!ok) $(".t-cur", el).textContent = t("tune_old").replace("{fw}", (c.lamp.state && c.lamp.state.fw) || "?");
  }

  function showTune(c, cfg) {
    c.cfg = cfg;
    const el = c.el;
    const fmt = (v) => (v > 0 ? `${usToDeg(v).toFixed(1)}°` : t("tune_none"));
    $(".t-cur", el).textContent = (cfg.closed_us > 0 || cfg.open_us > 0)
      ? t("tune_cur").replace("{c}", fmt(cfg.closed_us)).replace("{o}", fmt(cfg.open_us)) : t("tune_cad");
  }

  async function saveSettings(c) {
    const el = c.el;
    const body = {
      name: $(".s-name", el).value.trim(),
      center_us: +$(".s-center", el).value,
      speed: +$(".s-speed", el).value,
      dir: $(".s-dir", el).checked ? -1 : 1,
      release_when_idle: $(".s-rel", el).checked,
    };
    if (!body.name) delete body.name;
    try {
      fillSettings(c, await api(`/api/lamps/${c.lamp.id}/config`, { method: "POST", body }));
      if (body.name) await api(`/api/lamps/${c.lamp.id}`, { method: "PATCH", body: { name: body.name } });
      toast(t("saved"));
      await refresh();
    } catch (err) { $(".s-err", el).textContent = err.message; }
  }

  function update(c, lamp) {
    c.lamp = lamp;
    const el = c.el;
    $(".lname", el).textContent = lamp.name;
    $(".host", el).textContent = lamp.host;
    const dot = $(".dot", el);
    const s = lamp.state;
    dot.className = "dot" + (lamp.online ? (s && s.moving ? " moving" : " online") : "");
    dot.textContent = lamp.online ? (s && s.moving ? t("moving") : t("online")) : t("offline");
    el.style.opacity = lamp.online ? "1" : ".6";
    el.querySelectorAll("button[data-go], [data-stop], .slider").forEach((b) => { b.disabled = !lamp.online; });
    if (!s) return;
    if (s.pulse_us) $(".us-live", el).textContent = `· ${t("pulse")} ${usToDeg(s.pulse_us).toFixed(1)}°`;   // what the servo is being sent now
    if (s.manual && s.pulse_us && c.cfg) showReadout(c, s.pulse_us);   // tuning by hand: estimate from the pulse
    else c.view.set(s.position);                     // slats show where they really are
    if (!c.dragging) {
      $(".slider", el).value = Math.round(s.open);
      $(".pct", el).textContent = Math.round(s.open);
      $(".ang", el).textContent = `${t("angle")} ${Math.round(PrismSlats.pctToAngle(s.open))}°`;
    }
  }

  // ------------------------------------------------------------ list + polling
  let loadedOnce = false;
  async function refresh() {
    let list;
    try { list = await api("/api/lamps"); } catch (e) { toast(e.message); return; }
    const seen = new Set();
    for (const l of list) {
      seen.add(l.id);
      const isNew = !cards.has(l.id);
      update(cards.get(l.id) || makeCard(l), l);
      // a lamp the server adopted by itself while this page was open: say so
      if (isNew && loadedOnce && l.auto) toast(t("auto_added").replace("{name}", l.name));
    }
    loadedOnce = true;
    for (const [id, c] of cards) if (!seen.has(id)) { c.el.remove(); cards.delete(id); }
    $("#empty").hidden = list.length > 0;
    return list;
  }

  function schedulePoll(ms) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, ms);
  }

  async function poll() {
    const list = await refresh();
    const moving = list && list.some((l) => l.state && l.state.moving);
    schedulePoll(document.hidden ? 5000 : moving ? 150 : 1500);
  }

  // ------------------------------------------------------------ dialogs
  const addDlg = $("#addDlg"), findDlg = $("#findDlg");
  document.addEventListener("click", (e) => {
    if (e.target.closest("#addBtn, [data-action=add]")) { $("#addErr").textContent = ""; $("#addForm").reset(); addDlg.showModal(); }
    if (e.target.closest("[data-close]")) e.target.closest("dialog").close();
  });

  $("#addForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = $("#addSubmit");
    btn.disabled = true;
    $("#addErr").textContent = "";
    try {
      await api("/api/lamps", { method: "POST", body: { host: f.get("host"), name: f.get("name") || undefined } });
      addDlg.close();
      await refresh();
    } catch (err) { $("#addErr").textContent = err.message; }
    finally { btn.disabled = false; }
  });

  $("#findBtn").addEventListener("click", async () => {
    $("#findMsg").textContent = t("searching");
    $("#found").innerHTML = "";
    findDlg.showModal();
    try {
      const found = await api("/api/discover", { method: "POST" });
      const known = new Set([...cards.values()].map((c) => c.lamp.host));
      const fresh = found.filter((f) => !known.has(f.host));
      $("#findMsg").textContent = fresh.length ? "" : t("none_found");
      for (const f of fresh) {
        const b = document.createElement("button");
        b.className = "btn";
        b.textContent = `${f.name}  ·  ${f.host}`;
        b.addEventListener("click", async () => {
          try { await api("/api/lamps", { method: "POST", body: { host: f.host } }); b.remove(); await refresh(); }
          catch (err) { toast(err.message); }
        });
        $("#found").appendChild(b);
      }
    } catch (err) { $("#findMsg").textContent = err.message; }
  });

  document.addEventListener("langchange", () => { for (const c of cards.values()) update(c, c.lamp); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedulePoll(0); });
  poll();
})();
