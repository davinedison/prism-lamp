// Top view of the prism with the real slat geometry (from cad_v2/lamp_prism.py):
// 3 sides x 8 slats, 47 mm from the centre, 16.2 mm pitch, 20 mm wide, angle 12 deg (closed) .. 90 deg (open).
(function () {
  const L_SLAT = 47, PITCH = 16.2, SLAT_W = 20, N = 8, RHO = 60.6, POST_R = 86;
  const CLOSED = 12, OPEN = 90;
  const NS = "http://www.w3.org/2000/svg";

  const rad = (d) => (d * Math.PI) / 180;
  const pctToAngle = (p) => CLOSED + (Math.max(0, Math.min(100, p)) / 100) * (OPEN - CLOSED);

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function create(container) {
    const svg = el("svg", { viewBox: "-128 -128 256 256", class: "prism-view", role: "img" });
    const title = el("title", {}, svg);
    title.textContent = "Top view of the lamp slats";
    const defs = el("defs", {}, svg);
    const g = el("radialGradient", { id: "bulbGlow" }, defs);
    el("stop", { offset: "0%", "stop-color": "#fff4d6" }, g);
    el("stop", { offset: "60%", "stop-color": "#f4c27a", "stop-opacity": ".7" }, g);
    el("stop", { offset: "100%", "stop-color": "#f4c27a", "stop-opacity": "0" }, g);
    // cap outline (equilateral triangle, inradius RHO, corners rounded a bit)
    const R = RHO * 2;
    const pts = [0, 1, 2].map((k) => { const a = rad(30 + 120 * k); return [R * Math.cos(a), -R * Math.sin(a)]; });
    el("polygon", { points: pts.map((p) => p.join(",")).join(" "), class: "cap", "stroke-linejoin": "round" }, svg);
    const ri = 0.9;
    el("polygon", { points: pts.map((p) => p.map((v) => v * ri).join(",")).join(" "), class: "inner" }, svg);
    const bulb = el("circle", { cx: 0, cy: 0, r: 36, class: "bulb" }, svg);
    el("circle", { cx: 0, cy: 0, r: 30, fill: "none", stroke: "#e5cfa9", "stroke-width": ".8", "stroke-dasharray": "2 3" }, svg);
    for (let k = 0; k < 3; k++) {
      const a = rad(30 + 120 * k);
      el("circle", { cx: POST_R * Math.cos(a), cy: -POST_R * Math.sin(a), r: 5, class: "post" }, svg);
    }
    const slats = [];
    for (let k = 0; k < 3; k++) {
      const th = rad(90 + 120 * k);
      const n = [Math.cos(th), Math.sin(th)];
      const t = [Math.sin(th), -Math.cos(th)];
      for (let i = 0; i < N; i++) {
        const s = (i - (N - 1) / 2) * PITCH;
        const P = [L_SLAT * n[0] + s * t[0], L_SLAT * n[1] + s * t[1]];
        slats.push({ P, n, t, line: el("line", { class: "slat" }, svg) });
      }
    }
    container.innerHTML = "";
    container.appendChild(svg);

    function set(pct) {
      const a = rad(pctToAngle(pct));
      const c = Math.cos(a), sn = Math.sin(a);
      for (const s of slats) {
        const b = [c * s.t[0] + sn * s.n[0], c * s.t[1] + sn * s.n[1]];
        const h = SLAT_W / 2;
        s.line.setAttribute("x1", (s.P[0] - h * b[0]).toFixed(2));
        s.line.setAttribute("y1", (-(s.P[1] - h * b[1])).toFixed(2));
        s.line.setAttribute("x2", (s.P[0] + h * b[0]).toFixed(2));
        s.line.setAttribute("y2", (-(s.P[1] + h * b[1])).toFixed(2));
      }
      bulb.setAttribute("opacity", (0.25 + 0.75 * Math.min(1, pct / 70)).toFixed(2));
      title.textContent = `Slats at ${Math.round(pctToAngle(pct))} degrees (${Math.round(pct)}% open)`;
    }
    set(0);
    return { set };
  }

  window.PrismSlats = { create, pctToAngle };
})();
