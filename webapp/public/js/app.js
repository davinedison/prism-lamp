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

    window.I18N.apply(el);
    $("#lamps").appendChild(el);
    cards.set(lamp.id, c);
    return c;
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
    c.view.set(s.position);                          // slats show where they really are
    if (!c.dragging) {
      $(".slider", el).value = Math.round(s.open);
      $(".pct", el).textContent = Math.round(s.open);
      $(".ang", el).textContent = `${t("angle")} ${Math.round(PrismSlats.pctToAngle(s.open))}°`;
    }
  }

  // ------------------------------------------------------------ list + polling
  async function refresh() {
    let list;
    try { list = await api("/api/lamps"); } catch (e) { toast(e.message); return; }
    const seen = new Set();
    for (const l of list) {
      seen.add(l.id);
      update(cards.get(l.id) || makeCard(l), l);
    }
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
