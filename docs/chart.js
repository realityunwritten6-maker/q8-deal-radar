// Price history chart: one step line (the price you could pay), the store's "was" price dotted when it advertised one,
// a dashed line at the lowest price, hover/touch/keyboard crosshair with a tooltip. SVG, no library.

const DAY = 86400e3;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// Change points [[date, price, was], ...] -> one value per day from the first point to `end` (inclusive).
export function daily(points, end) {
  if (!points.length) return [];
  const out = [], last = Date.parse(end);
  let k = 0, cur = points[0];
  for (let t = Date.parse(points[0][0]); t <= last; t += DAY) {
    const d = iso(t);
    while (k < points.length && points[k][0] <= d) cur = points[k++];
    out.push({ t, d, p: cur[1], w: cur[2] || null });
  }
  return out;
}

function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

export function renderChart(host, series, { fmtPrice, fmtDate, labels }) {
  const W = Math.max(280, host.clientWidth || 600), H = 240, L = 52, R = 14, T = 14, B = 26;
  if (!series.length) { host.innerHTML = ""; return; }
  const showWas = series.some((s) => s.w);
  const vals = series.flatMap((s) => (showWas && s.w ? [s.p, s.w] : [s.p]));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < hi * 0.04) { lo = lo * 0.95; hi = hi * 1.05; } else { const pad = (hi - lo) * 0.12; lo -= pad; hi += pad; }
  lo = Math.max(0, lo);
  const t0 = series[0].t, t1 = Math.max(series[series.length - 1].t, t0 + DAY);
  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = (key) => series.reduce((d, s, i) => {
    const v = s[key];
    if (v == null) return d;
    const X = x(s.t).toFixed(1), Y = y(v).toFixed(1);
    return d + (i && series[i - 1][key] != null ? `H${X}V${Y}` : `M${X},${Y}`);
  }, "");
  const line = step("p");
  const lastS = series[series.length - 1], minP = Math.min(...series.map((s) => s.p));
  const ticks = niceTicks(lo, hi);
  const xt = [], span = series.length, every = Math.max(1, Math.ceil(span / (W < 420 ? 3 : 5)));
  for (let i = 0; i < span; i += every) xt.push(series[i]);
  const changes = series.filter((s, i) => i === 0 || s.p !== series[i - 1].p);
  const area = `${line}V${(H - B).toFixed(1)}H${x(t0).toFixed(1)}Z`;
  host.innerHTML = `<div class="chart-wrap" dir="ltr"><svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" tabindex="0" role="img" aria-label="${labels.aria}">
    ${ticks.map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${fmtPrice(v, true)}</text>`).join("")}
    ${xt.map((s) => `<text class="axis" x="${x(s.t)}" y="${H - 6}" text-anchor="middle">${fmtDate(s.d, true)}</text>`).join("")}
    <path class="area" d="${area}"/>
    <line class="ref" x1="${L}" x2="${W - R}" y1="${y(minP)}" y2="${y(minP)}"/>
    ${showWas ? `<path class="ln-was" d="${step("w")}"/>` : ""}
    <path class="ln" d="${line}"/>
    ${changes.map((s) => `<circle class="pt" cx="${x(s.t)}" cy="${y(s.p)}" r="4"/>`).join("")}
    <circle class="now" cx="${x(lastS.t)}" cy="${y(lastS.p)}" r="5"/>
    <g class="hover" visibility="hidden"><line class="xh" y1="${T}" y2="${H - B}"/><circle class="pt" r="6"/></g>
  </svg><div class="ctip" hidden></div></div>
  <div class="legend"><span><i></i>${labels.price}</span>${showWas ? `<span><i class="was"></i>${labels.was}</span>` : ""}<span><i class="lo"></i>${labels.low} ${fmtPrice(minP)}</span></div>`;
  const svg = host.querySelector("svg"), g = svg.querySelector(".hover"), tip = host.querySelector(".ctip");
  let cur = series.length - 1;
  const show = (i) => {
    cur = Math.max(0, Math.min(series.length - 1, i));
    const s = series[cur], X = x(s.t), Y = y(s.p), scale = svg.getBoundingClientRect().width / W;
    g.setAttribute("visibility", "visible");
    g.querySelector("line").setAttribute("x1", X); g.querySelector("line").setAttribute("x2", X);
    g.querySelector("circle").setAttribute("cx", X); g.querySelector("circle").setAttribute("cy", Y);
    tip.hidden = false;
    tip.innerHTML = `${fmtDate(s.d)}<br><b>${fmtPrice(s.p)}</b>${s.w ? `<br>${labels.was}: ${fmtPrice(s.w)}` : ""}`;
    const tw = tip.offsetWidth;  // keep the tooltip inside the chart
    tip.style.left = Math.min(Math.max(X * scale - tw / 2, 0), svg.clientWidth - tw) + "px";
    tip.style.top = Y * scale + "px";
  };
  const hide = () => { g.setAttribute("visibility", "hidden"); tip.hidden = true; };
  const at = (e) => {
    const r = svg.getBoundingClientRect(), t = t0 + (((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * (t1 - t0);
    return Math.round((t - t0) / DAY);
  };
  svg.addEventListener("pointermove", (e) => show(at(e)));
  svg.addEventListener("pointerdown", (e) => show(at(e)));
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("blur", hide);
  svg.addEventListener("focus", () => show(cur));
  svg.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key];
    if (d == null) return;
    e.preventDefault();
    show(cur + d);  // time runs left to right in both languages
  });
}
