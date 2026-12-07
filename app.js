/* Numbering of figures, tables and sections, and the text of cross-references (<a class="xref" href="#id">).
   Runs on its own, before the figures, so the paper reads correctly even if the chart libraries do not load. */
(function () {
  "use strict";
  const label = {};
  let nf = 0, nt = 0;
  document.querySelectorAll("figure.fig, figure.tab").forEach((fg) => {
    const tab = fg.classList.contains("tab");
    const name = `${tab ? "Table" : "Figure"} ${tab ? ++nt : ++nf}`;
    label[fg.id] = name;
    const t = fg.querySelector(".fig-title");
    if (t && !t.querySelector(".fig-num")) {
      const s = document.createElement("span");
      s.className = "fig-num"; s.textContent = `${name}. `;
      t.prepend(s);
    }
  });
  document.querySelectorAll("h2[id], h3[id]").forEach((h) => {
    const n = h.querySelector(".num");
    if (!n) return;
    const v = n.textContent.trim();
    label[h.id] = /^[A-Z]$/.test(v) ? `Appendix ${v}` : `§${v}`;
  });
  document.querySelectorAll("a.xref").forEach((a) => {
    const id = (a.getAttribute("href") || "").slice(1);
    if (label[id]) a.textContent = label[id];
    else a.textContent = a.textContent || "(missing reference)";
  });
})();

/* Interactive paper draft: figures from window.SITE_DATA (built by scripts/build_site.py). */
(function () {
  "use strict";
  const D = window.SITE_DATA;
  if (!D || !window.Plot) {
    document.querySelectorAll(".chart").forEach((el) => (el.textContent = "Figure could not load (scripts blocked or offline)."));
    return;
  }
  const E1 = D.exp1, E2 = D.exp2, E3 = D.exp3;
  const JUDGES = E3.judges;                                    // [{key, name}]
  const JNAME = Object.fromEntries(JUDGES.map((j) => [j.key, j.name]));
  const JSYM = { qwen38_27b: "diamond", gptoss120b: "triangle" };
  const JSHORT = { qwen38_27b: "Qwen", gptoss120b: "gpt-oss" };
  const jSym = (k) => JSYM[k] || "diamond";
  const jcol = (k, dim) => `llm_${k}_${dim}`;
  const judgeOf = (m) => { const x = /^llm_(.+)_(M|S|overall)$/.exec(m); return x && JNAME[x[1]] ? { key: x[1], dim: x[2] } : null; };
  const DIMWORD = { M: "meaning", S: "simplicity", overall: "overall" };
  const judgeLegend = (suffix = "") => JUDGES.map((j) => ({ label: `${j.name} judge${suffix}`, color: T.ink, kind: jSym(j.key) }));

  // ---------------------------------------------------------------- tokens, names, formatting
  let T = {};
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function tokens() {
    T = {
      ink: css("--ink"), ink2: css("--ink-2"), muted: css("--muted"), grid: css("--grid"), axis: css("--axis"),
      surface: css("--surface"), s1: css("--s1"), s2: css("--s2"), s3: css("--s3"),
      neg: css("--div-neg"), mid: css("--div-mid"), pos: css("--div-pos"), accent: css("--accent"), wash: css("--wash"), plan: css("--plan"),
    };
  }
  const GROUPS = ["llm", "similarity", "learned", "proxy"];
  const GROUP_LABEL = { llm: "LLM judge", similarity: "Similarity to references / source", learned: "Learned metric", proxy: "Length / readability proxy" };
  const groupOf = (m) => (String(m).startsWith("llm_") ? "llm" : D.names.group[m] || "other");
  const gColor = (g) => ({ similarity: T.s1, learned: T.s2, proxy: T.s3 }[g] || T.ink);
  // judges are metrics: one per judge and question, e.g. "Qwen (simplicity)"
  const mName = (m) => { const j = judgeOf(m); return j ? `${JSHORT[j.key] || JNAME[j.key]} (${DIMWORD[j.dim]})` : D.names.short[m] || D.names.metric[m] || m; };
  const mSym = (m) => { const j = judgeOf(m); return j ? jSym(j.key) : "circle"; };
  const bName = (b) => D.names.bench[b] || b;
  const minus = (s) => s.replace(/-/g, "−");
  // d must be a number: table cells call fmt(value, row), so a row object must not become the precision
  const f2 = (x, d) => (x == null || Number.isNaN(x) ? "–" : minus(Number(x).toFixed(typeof d === "number" ? d : 2)));
  const sg = (x, d) => (x == null ? "–" : (x > 0 ? "+" : "") + f2(x, d));
  const pct = (x) => (x == null ? "–" : Math.round(x * 100) + "%");
  const ci = (lo, hi, d = 2) => `[${f2(lo, d)}, ${f2(hi, d)}]`;
  const by = (k, dir = 1) => (a, b) => dir * ((a[k] ?? -Infinity) - (b[k] ?? -Infinity));
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) e.append(k);
    return e;
  }
  const $ = (id) => document.getElementById(id);

  function plot(opts) {
    if (opts.x && opts.x.label) opts.x = { labelAnchor: "center", labelOffset: 36, ...opts.x };
    if (opts.x && opts.x.label && !(opts.marginBottom >= 46)) opts.marginBottom = 46;
    return Plot.plot({
      style: { background: "transparent", color: T.ink2, fontFamily: FONT, fontSize: "12px", overflow: "visible" },
      ...opts,
    });
  }
  const widthOf = (node, max = 920) => Math.max(280, Math.min(max, node.clientWidth || 600));

  // legend: items [{label, color, kind: dot|ring|bar|line|diamond}]
  function legend(id, items) {
    const box = $(id);
    if (!box) return;
    box.replaceChildren(...items.map((it) => {
      const sw = el("i", { class: it.kind === "ring" ? "ring" : it.kind || "" });
      if (it.kind === "ring") sw.style.borderColor = it.color; else sw.style.background = it.color;
      if (it.kind === "diamond") { sw.style.transform = "rotate(45deg)"; sw.style.borderRadius = "1px"; sw.style.width = "9px"; sw.style.height = "9px"; }
      if (it.kind === "triangle") { sw.style.clipPath = "polygon(50% 0, 100% 100%, 0 100%)"; sw.style.borderRadius = "0"; sw.style.width = "12px"; sw.style.height = "11px"; }
      if (it.kind === "square") { sw.style.borderRadius = "1px"; }
      if (it.hollow) { sw.style.background = "transparent"; sw.style.border = `2px solid ${it.color}`; sw.style.width = "8px"; sw.style.height = "8px"; }
      return el("span", {}, sw, document.createTextNode(it.label));
    }));
  }
  // metric groups; judges are added by the figures that show them (one symbol per judge)
  const groupLegend = (id, extra = []) => legend(id, [...GROUPS.filter((g) => g !== "llm").map((g) => ({ label: GROUP_LABEL[g], color: gColor(g) })), ...extra]);

  // table view (textContent only)
  function table(rows, cols) {
    const t = el("table");
    t.append(el("thead", {}, el("tr", {}, ...cols.map((c) => el("th", { class: c.num ? "num" : "", text: c.label })))));
    const tb = el("tbody");
    for (const r of rows) {
      const tr = el("tr", r._hl ? { class: "hl" } : {});
      for (const c of cols) {
        const v = c.fmt ? c.fmt(r[c.key], r) : r[c.key];
        const td = el("td", { class: c.num ? "num" : "" });
        if (v instanceof Node) td.append(v); else td.textContent = v == null ? "–" : String(v);
        tr.append(td);
      }
      tb.append(tr);
    }
    t.append(tb);
    return el("div", { class: "tbl-wrap" }, t);
  }
  function dataView(rows, cols) {
    const d = el("details", { class: "data" }, el("summary", { text: "Data" }));
    d.append(table(rows, cols));
    return d;
  }
  function badge(status) {
    const s = String(status || "").toUpperCase();
    const cls = s === "PASS" ? "pass" : s === "FAIL" ? "fail" : s.startsWith("BELOW") ? "warn" : s === "INFO" ? "info" : "missing";
    const label = s === "PASS" ? "Pass" : s === "FAIL" ? "Fail" : s === "BELOW-TARGET" ? "Below target" : s === "BELOW-MIN" ? "Below minimum" :
      s === "INFO" ? "Info" : s === "MISSING" ? "Not yet" : status;
    return el("span", { class: `badge ${cls}`, text: label });
  }

  // controls
  function select(box, label, options, value, onChange) {
    const s = el("select", { "aria-label": label });
    for (const [v, t] of options) { const o = el("option", { value: v, text: t }); if (v === value) o.selected = true; s.append(o); }
    s.addEventListener("change", () => onChange(s.value));
    box.append(el("label", {}, document.createTextNode(label), s));
  }
  function seg(box, label, options, value, onChange) {
    const g = el("div", { class: "seg", role: "group", "aria-label": label });
    for (const [v, t] of options) {
      const b = el("button", { type: "button", "aria-pressed": String(v === value), text: t });
      b.addEventListener("click", () => {
        g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true");
        onChange(v);
      });
      g.append(b);
    }
    box.append(el("label", {}, document.createTextNode(label), g));
  }

  // figure registry: re-render on resize and theme change
  const FIGS = [];
  function figure(render) { FIGS.push(render); }
  function renderAll() { tokens(); for (const f of FIGS) { try { f(); } catch (e) { console.error(e); } } }
  function put(id, node, extra) { const box = $(id); if (!box) return; box.replaceChildren(node); if (extra) box.append(extra); }

  // ---------------------------------------------------------------- data helpers
  // F3: the three-factor analysis (meaning, simplicity, length = compression ratio), judges as metrics (exploratory)
  const F3 = D.fp3;
  const fpObs = E1.fingerprints.filter((r) => r.variant === "observed");      // pre-registered two-factor fingerprints
  const FP = F3.fingerprints;
  const BENCH = Object.fromEntries(F3.bench.map((b) => [b.resource, b]));
  const rhoOf = Object.fromEntries(F3.bench.map((b) => [b.resource, b.r_MS]));
  const benches = [...F3.bench].sort((a, b) => b.r_MS - a.r_MS).map((b) => b.resource);
  const benchOptions = benches.map((b) => [b, `${bName(b)} (r(M, S) = ${f2(rhoOf[b])})`]);
  const BSHORT = { simpda: "Simplicity-DA", structural: "Structural", asset_ratings: "ASSET", scialom21_human: "Scialom (hum.)",
    scialom21_system: "Scialom (sys.)", simpda_2022: "SimpDA 22", simplikert_2022: "SimpLikert 22", qats2016: "QATS 2016", llm_era: "Wu & Arase" };
  const bShort = (b) => BSHORT[b] || bName(b);
  const metricOrder = (ms) => [...ms].sort((a, b) => GROUPS.indexOf(groupOf(a)) - GROUPS.indexOf(groupOf(b)) || mName(a).localeCompare(mName(b)));
  const ALIGNED_R2 = 0.04;   // R >= 0.20
  const fpGet = (m, b) => FP.find((r) => r.metric === m && r.resource === b);
  const allMetrics = metricOrder([...new Set(FP.map((r) => r.metric))]);
  const jShort = (m) => { const j = judgeOf(m); return j ? `${JSHORT[j.key]} ${j.dim === "overall" ? "overall" : j.dim}` : SHORTN(m); };
  const SHORTN = (m) => D.names.short[m] || D.names.metric[m] || m;
  const FACT = { M: "meaning", S: "simplicity", L: "length" };
  const FACT_AXIS = { M: "human meaning", S: "human simplicity", L: "length (compression ratio)" };
  const pairKey = (a, b) => ({ MS: "r_MS", SM: "r_MS", ML: "r_ML", LM: "r_ML", SL: "r_SL", LS: "r_SL" }[a + b]);
  const sig3 = (b) => [[1, b.r_MS, b.r_ML], [b.r_MS, 1, b.r_SL], [b.r_ML, b.r_SL, 1]];
  const matVec = (A, x) => A.map((row) => row.reduce((s, a, i) => s + a * x[i], 0));
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  function solve(A, c) {                     // Gaussian elimination with partial pivoting; null if singular
    const n = c.length, M = A.map((r, i) => [...r, c[i]]);
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
      if (Math.abs(M[p][i]) < 1e-10) return null;
      [M[i], M[p]] = [M[p], M[i]];
      for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  }
  const ranksOf = (xs) => { const o = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const r = new Array(xs.length); o.forEach(([, i], k) => (r[i] = k + 1)); return r; };
  const pearson = (a, b) => { const ma = mean(a), mb = mean(b); let s = 0, sa = 0, sb = 0; a.forEach((x, i) => { s += (x - ma) * (b[i] - mb); sa += (x - ma) ** 2; sb += (b[i] - mb) ** 2; }); return s / Math.sqrt(sa * sb); };
  const spearman = (a, b) => pearson(ranksOf(a), ranksOf(b));
  const symOf = (m) => mSym(m);
  const colOf = (m) => gColor(groupOf(m));

  // ---------------------------------------------------------------- header bits
  document.querySelectorAll('[data-bind="generated"]').forEach((n) => (n.textContent = D.generated));
  document.querySelectorAll('[data-bind="commit"]').forEach((n) => (n.textContent = D.commit));

  function statusTiles() {
    const prog = (k) => { const p = E3.progress[k]; return { done: Object.values(p.answered).reduce((s, x) => s + x, 0), tot: p.total_pilot + p.total_natural }; };
    const P = JUDGES.map((j) => ({ ...j, ...prog(j.key) }));
    const nDone = P.filter((p) => p.done >= p.tot).length;
    const tiles = [
      { label: "Experiment 1 · natural benchmarks", value: "Final", sub: "9 benchmarks, 17 metrics + 2 judges; (M, S, L) fingerprints", frac: 1 },
      { label: "Experiment 2 · contrast set", value: "Pilot, 1 of 3 annotators", sub: "199 items rated; full set planned for Dec", frac: 1 / 3 },
      { label: "Experiment 3 · LLM judges", value: nDone === P.length ? "Both judges done" : `${nDone} of ${P.length} judges done`,
        sub: "natural sample and contrast pilot; full contrast set planned", frac: P.reduce((s, p) => s + Math.min(1, p.done / p.tot), 0) / P.length },
    ];
    $("status-row").replaceChildren(...tiles.map((t) => {
      const m = el("div", { class: "meter", role: "img", "aria-label": `${Math.round(t.frac * 100)}% done` }, el("span"));
      m.firstChild.style.width = `${Math.round(t.frac * 100)}%`;
      return el("div", { class: "tile" }, el("div", { class: "label", text: t.label }), el("div", { class: "value", text: t.value }),
        el("div", { class: "sub", text: t.sub }), m);
    }));
    const js = $("judge-status");
    js.replaceChildren(el("div", { class: "kicker", text: "Status" }));
    const how = { qwen38_27b: "dense, Q8_0, thinking off", gptoss120b: "mixture of experts, native MXFP4, low reasoning effort" };
    js.append(el("ul", {}, ...P.map((p) => el("li", { text: p.done >= p.tot
      ? `${p.name} (${how[p.key] || ""}): complete on the natural sample and the contrast pilot (${p.tot.toLocaleString("en-US")} calls), every call answered.`
      : `${p.name} (${how[p.key] || ""}): running, ${p.done.toLocaleString("en-US")} of ${p.tot.toLocaleString("en-US")} calls answered.` }))));
  }

  // ---------------------------------------------------------------- Figure: the three correlations per benchmark (forest)
  const PAIRS3 = [["r_MS", "r(M, S): meaning – simplicity"], ["r_ML", "r(M, L): meaning – length"], ["r_SL", "r(S, L): simplicity – length"]];
  figure(() => {
    const POOL = "Pooled (random effects)";
    const rows = [], pooled = [];
    for (const [k, lab] of PAIRS3) {
      for (const b of benches) {
        const r = BENCH[b];
        rows.push({ panel: lab, k, name: bName(b), v: r[k], lo: r[`${k}_lo`], hi: r[`${k}_hi`], n: r.n });
      }
      const P = F3.pooled[k];
      pooled.push({ panel: lab, k, name: POOL, v: P.rho_re, lo: P.rho_re_ci[0], hi: P.rho_re_ci[1], I2: P.I2, Q: P.Q, df: P.df });
    }
    const names = [...benches.map(bName), POOL];
    const node = $("c-f1"); const width = widthOf(node);
    const narrow = width < 620;
    const fk = narrow ? "fy" : "fx";
    const tip = (d) => `${d.name}, ${d.panel}\n${f2(d.v)} ${ci(d.lo, d.hi)}` + (d.n ? `\nn = ${d.n.toLocaleString("en-US")}` : `\nI² = ${f2(d.I2)}, Q = ${Math.round(d.Q)} on ${d.df} df`);
    put("c-f1", plot({
      width, height: (narrow ? 3 : 1) * (24 * names.length + 30) + 40, marginLeft: Math.min(170, width * 0.36), marginRight: 12,
      marginTop: narrow ? 28 : 30,
      [fk]: { domain: PAIRS3.map((p) => p[1]), label: null, ...(narrow ? { axis: null } : {}) },
      x: { domain: [-0.85, 0.95], grid: true, label: null, tickFormat: (x) => f2(x, 1), ticks: narrow ? 6 : 4 },
      y: { domain: names, label: null },
      marks: [
        narrow ? Plot.text(PAIRS3.map((p) => p[1]), { fy: (d) => d, text: (d) => d, frameAnchor: "top-left", dy: -20, fill: T.ink2, fontWeight: 600 }) : null,
        Plot.ruleX([0], { stroke: T.axis }),
        Plot.ruleY([...rows, ...pooled], { y: "name", x1: "lo", x2: "hi", [fk]: "panel", stroke: T.ink2, strokeWidth: 1.5 }),
        Plot.dot(rows, { x: "v", y: "name", [fk]: "panel", r: 5, fill: T.s1, stroke: T.surface, strokeWidth: 1.5, tip: true, title: tip }),
        Plot.dot(pooled, { x: "v", y: "name", [fk]: "panel", r: 6.5, symbol: "diamond", fill: T.ink, stroke: T.surface, strokeWidth: 1.5, tip: true, title: tip }),
      ],
    }), dataView(benches.map((b) => ({ name: bName(b), ...BENCH[b] })), [{ key: "name", label: "Benchmark" }, { key: "n", label: "n", num: true, fmt: (v) => v.toLocaleString("en-US") },
      ...PAIRS3.map(([k]) => ({ key: k, label: `${k.replace("r_", "r(").replace(/(.)(.)$/, "$1, $2")}) [95% CI]`, num: true, fmt: (v, r) => `${f2(v)} ${ci(r[`${k}_lo`], r[`${k}_hi`])}` }))]));
    $("cap-f1").textContent = "Pooled (random effects): " + pooled.map((p) => `${p.panel.split(":")[0]} ${f2(p.v)} ${ci(p.lo, p.hi)}, I² = ${f2(p.I2)}`).join("; ") +
      ". 95% CIs by cluster bootstrap over source sentences.";
  });

  // ---------------------------------------------------------------- Figure (intro): raw flips vs fingerprints
  const s2 = { a: "simpda", b: "structural" };
  (function () {
    const box = $("ctl-f2");
    select(box, "Benchmark A", benchOptions, s2.a, (v) => { s2.a = v; renderF2(); });
    select(box, "Benchmark B", benchOptions, s2.b, (v) => { s2.b = v; renderF2(); });
  })();
  function renderF2() {
    const A = s2.a, B = s2.b;
    legend("leg-f2", [{ label: `A: ${bName(A)} (r(M, S) = ${f2(rhoOf[A])})`, color: T.s1 }, { label: `B: ${bName(B)} (r(M, S) = ${f2(rhoOf[B])})`, color: T.s2 }]);
    const ms = allMetrics.filter((m) => fpGet(m, A) && fpGet(m, B));
    const P1 = "Raw correlation with simplicity", P2 = "Fingerprint weight βS";
    const long = [], links = [];
    for (const m of ms) {
      const a = fpGet(m, A), b = fpGet(m, B);
      for (const [panel, k] of [[P1, "r_S"], [P2, "beta_S"]]) {
        for (const [which, r, col] of [["A", a, T.s1], ["B", b, T.s2]]) {
          long.push({ metric: mName(m), panel, which, v: r[k], aligned: r.R2 >= ALIGNED_R2, col, bench: bName(r.resource), r, R: Math.sqrt(Math.max(0, r.R2)) });
        }
        links.push({ metric: mName(m), panel, x1: a[k], x2: b[k] });
      }
    }
    const node = $("c-f2"); const width = widthOf(node);
    const narrow = width < 560;
    const tip = (d) => `${d.metric} on ${d.bench}\nr(X, M) = ${f2(d.r.r_M)}, r(X, S) = ${f2(d.r.r_S)}, r(X, L) = ${f2(d.r.r_L)}\nβM = ${f2(d.r.beta_M)}, βS = ${f2(d.r.beta_S)}, βL = ${f2(d.r.beta_L)}, R = ${f2(d.R)}` + (d.aligned ? "" : "\nnot aligned (R < 0.20)");
    put("c-f2", plot({
      width, height: 22 * ms.length * (narrow ? 2 : 1) + 70, marginLeft: 132, marginRight: 12,
      fx: narrow ? undefined : { label: null, domain: [P1, P2] }, fy: narrow ? { label: null, domain: [P1, P2], axis: null } : undefined,
      marginTop: narrow ? 26 : undefined,
      x: { domain: [-0.8, 1], grid: true, label: null, tickFormat: (x) => f2(x, 1) },
      y: { domain: ms.map(mName), label: null },
      marks: [
        Plot.ruleX([0], { stroke: T.axis }),
        narrow ? Plot.text([P1, P2], { fy: (d) => d, text: (d) => d, frameAnchor: "top-left", dy: -18, fill: T.ink2, fontWeight: 600 }) : null,
        Plot.ruleY(links, { y: "metric", x1: "x1", x2: "x2", [narrow ? "fy" : "fx"]: "panel", stroke: T.grid, strokeWidth: 2 }),
        Plot.dot(long, { x: "v", y: "metric", [narrow ? "fy" : "fx"]: "panel", r: 5, stroke: (d) => d.col, strokeWidth: 2, fill: (d) => (d.aligned ? d.col : T.surface), tip: true, title: tip }),
      ],
    }), dataView(ms.map((m) => ({ m: mName(m), a1: fpGet(m, A).r_S, b1: fpGet(m, B).r_S, a2: fpGet(m, A).beta_S, b2: fpGet(m, B).beta_S })),
      [{ key: "m", label: "Metric" }, { key: "a1", label: "r_S A", num: true, fmt: f2 }, { key: "b1", label: "r_S B", num: true, fmt: f2 },
       { key: "a2", label: "β_S A", num: true, fmt: f2 }, { key: "b2", label: "β_S B", num: true, fmt: f2 }]));
  }
  figure(renderF2);

  // ---------------------------------------------------------------- Figure: feasibility region (projection on one plane)
  const s3 = { bench: "structural", plane: "MS", variant: "observed" };
  (function () {
    const box = $("ctl-f3");
    select(box, "Benchmark", benchOptions, s3.bench, (v) => { s3.bench = v; renderF3(); });
    seg(box, "Plane", [["MS", "Meaning × simplicity"], ["ML", "Meaning × length"], ["SL", "Simplicity × length"]], s3.plane, (v) => { s3.plane = v; renderF3(); });
    seg(box, "Correlations", [["observed", "Observed"], ["disattenuated", "Disattenuated"]], s3.variant, (v) => { s3.variant = v; renderF3(); });
  })();
  function renderF3() {
    groupLegend("leg-f3", judgeLegend());
    const [a, b] = s3.plane.split("");
    const node = $("c-f3");
    let pts, rho;
    if (s3.variant === "disattenuated") {
      if (s3.plane !== "MS") { put("c-f3", el("p", { class: "note", text: "Length is measured, not rated, so it has no rating noise to correct: the disattenuated view exists for the meaning × simplicity plane only." })); return; }
      const rows = E1.fingerprints.filter((r) => r.resource === s3.bench && r.variant === "disattenuated");
      if (!rows.length) { put("c-f3", el("p", { class: "note", text: "No per-rater scores on this benchmark, so no disattenuated variant." })); return; }
      rho = rows[0].rho; pts = rows.map((r) => ({ metric: r.metric, x: r.r_M, y: r.r_S }));
    } else {
      rho = BENCH[s3.bench][pairKey(a, b)];
      pts = FP.filter((r) => r.resource === s3.bench).map((r) => ({ metric: r.metric, x: r[`r_${a}`], y: r[`r_${b}`], r }));
    }
    pts = pts.map((p) => ({ ...p, name: mName(p.metric), g: groupOf(p.metric) }));
    const k = Math.sqrt(Math.max(0, 1 - rho * rho));
    const ell = d3.range(0, 361, 3).map((t) => { const q = (t * Math.PI) / 180; return { x: Math.cos(q), y: rho * Math.cos(q) + k * Math.sin(q) }; });
    const width = Math.min(widthOf(node, 560), 560);
    const tip = (d) => `${d.name}\nr(X, ${a}) = ${f2(d.x)}, r(X, ${b}) = ${f2(d.y)}` + (d.r ? `\nβM = ${f2(d.r.beta_M)}, βS = ${f2(d.r.beta_S)}, βL = ${f2(d.r.beta_L)}` : "");
    put("c-f3", plot({
      width, height: width, marginLeft: 44,
      x: { domain: [-1, 1], label: `r(X, ${FACT_AXIS[a]}) →`, grid: true, tickFormat: (x) => f2(x, 1) },
      y: { domain: [-1, 1], label: `↑ r(X, ${FACT_AXIS[b]})`, grid: true, tickFormat: (x) => f2(x, 1) },
      marks: [
        Plot.ruleX([0], { stroke: T.axis }), Plot.ruleY([0], { stroke: T.axis }),
        Plot.line(ell, { x: "x", y: "y", stroke: T.s1, strokeWidth: 1.5, fill: T.s1, fillOpacity: 0.06, curve: "linear-closed" }),
        Plot.line([{ x: -1, y: -rho }, { x: 1, y: rho }], { x: "x", y: "y", stroke: T.muted, strokeWidth: 1 }),
        Plot.dot(pts.filter((d) => d.g !== "llm"), { x: "x", y: "y", r: 5, fill: (d) => gColor(d.g), stroke: T.surface, strokeWidth: 2, tip: true, title: tip }),
        ...JUDGES.map((j) => Plot.dot(pts.filter((d) => judgeOf(d.metric) && judgeOf(d.metric).key === j.key), { x: "x", y: "y", r: 6.5, symbol: jSym(j.key), fill: T.ink, stroke: T.surface, strokeWidth: 1.5, tip: true, title: tip })),
        Plot.text([{ x: 0.98, y: 0.98 }], { x: "x", y: "y", text: () => `${bName(s3.bench)}, r(${a}, ${b}) = ${f2(rho)}`, textAnchor: "end", fill: T.ink, fontWeight: 600 }),
      ],
    }), dataView([...pts].sort(by("y", -1)), [{ key: "name", label: "Metric" }, { key: "x", label: `r(X, ${a})`, num: true, fmt: f2 }, { key: "y", label: `r(X, ${b})`, num: true, fmt: f2 }]));
  }
  figure(renderF3);

  // ---------------------------------------------------------------- shared: mean three-factor fingerprints
  function fpSummary(rows) {
    const out = {};
    for (const r of rows) {
      if (!(r.R2 >= ALIGNED_R2)) continue;
      (out[r.metric] = out[r.metric] || []).push(r);
    }
    return Object.entries(out).map(([m, rs]) => {
      const o = { metric: m, name: mName(m), short: jShort(m), g: groupOf(m), k: rs.length, rows: rs };
      for (const f of "MSL") { const v = rs.map((r) => r[`beta_${f}`]); o[`b${f}`] = mean(v); o[`sd${f}`] = sd(v); }
      o.b2S = mean(rs.map((r) => r.beta2_S)); o.b2M = mean(rs.map((r) => r.beta2_M)); o.sd2S = sd(rs.map((r) => r.beta2_S));
      o.sdrS = sd(rs.map((r) => r.r_S));
      return o;
    });
  }
  const fpMean = fpSummary(FP);

  // ---------------------------------------------------------------- Figure (method): anatomy of a fingerprint
  const s4x = { metric: "bertscore", bench: "simpda" };
  (function () {
    const box = $("ctl-f4x");
    select(box, "Metric", allMetrics.map((m) => [m, mName(m)]), s4x.metric, (v) => { s4x.metric = v; renderF4x(); });
    select(box, "Benchmark", benchOptions, s4x.bench, (v) => { s4x.bench = v; renderF4x(); });
  })();
  function pathDiagram(node, b, beta, name, R) {
    const W = Math.min(widthOf(node, 460), 460), H = 300;
    const svg = d3.create("svg").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
      .attr("aria-label", `Path diagram: r(M,S) ${f2(b.r_MS)}, r(M,L) ${f2(b.r_ML)}, r(S,L) ${f2(b.r_SL)}; weights on meaning ${f2(beta[0])}, simplicity ${f2(beta[1])}, length ${f2(beta[2])}`)
      .style("font-family", FONT).style("font-size", "13px");
    const col = (v) => (v >= 0 ? T.pos : T.neg);
    const defs = svg.append("defs");
    defs.append("marker").attr("id", "ah-ink").attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5).attr("markerUnits", "userSpaceOnUse")
      .attr("markerWidth", 10).attr("markerHeight", 10).attr("orient", "auto-start-reverse").append("path").attr("d", "M0,0L10,5L0,10z").attr("fill", T.ink2);
    const nodeBox = (x, y, w, label, sub) => {
      const g = svg.append("g").attr("transform", `translate(${x},${y})`);
      g.append("rect").attr("x", -w / 2).attr("y", -20).attr("width", w).attr("height", 40).attr("rx", 8).attr("fill", T.surface).attr("stroke", T.axis);
      g.append("text").attr("text-anchor", "middle").attr("dy", sub ? -2 : 4).attr("fill", T.ink).attr("font-weight", 600).text(label);
      if (sub) g.append("text").attr("text-anchor", "middle").attr("dy", 13).attr("fill", T.ink2).attr("font-size", 11).text(sub);
    };
    const xL = 128, xR = W - 60, Y = { M: 40, S: 150, L: 260 }, yX = 150;
    // correlations between the three factors: arcs on the left
    const arc = (y0, y1, depth, lab) => {
      const x0 = xL - 50;
      svg.append("path").attr("d", `M ${x0} ${y0 + 10} C ${x0 - depth} ${y0 + 30}, ${x0 - depth} ${y1 - 30}, ${x0} ${y1 - 10}`)
        .attr("fill", "none").attr("stroke", T.ink2).attr("stroke-width", 1.3).attr("marker-start", "url(#ah-ink)").attr("marker-end", "url(#ah-ink)");
      svg.append("text").attr("x", x0 - depth * 0.75 - 6).attr("y", (y0 + y1) / 2 + 4).attr("text-anchor", "end").attr("fill", T.ink).attr("font-size", 12).attr("font-weight", 600).text(lab);
    };
    arc(Y.M, Y.S, 26, sg(b.r_MS)); arc(Y.S, Y.L, 26, sg(b.r_SL));
    svg.append("text").attr("x", 4).attr("y", H - 6).attr("fill", T.ink2).attr("font-size", 11.5).text(`r(M, L) = ${sg(b.r_ML)}`);
    // direct weights
    const arrow = (f, v, i) => {
      const xa = xL + 50, xb = xR - 56, y0 = Y[f], y1 = yX + (i - 1) * 12;
      const sw = 1.5 + 10 * Math.min(1, Math.abs(v)), head = Math.max(11, 2.4 * sw), id = `ah-${f}`;
      defs.append("marker").attr("id", id).attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5).attr("markerUnits", "userSpaceOnUse")
        .attr("markerWidth", head).attr("markerHeight", head).attr("orient", "auto").append("path").attr("d", "M0,0L10,5L0,10z").attr("fill", col(v));
      const len = Math.hypot(xb - xa, y1 - y0), ux = (xb - xa) / len, uy = (y1 - y0) / len;
      svg.append("line").attr("x1", xa).attr("y1", y0).attr("x2", xb - ux * head * 0.6).attr("y2", y1 - uy * head * 0.6).attr("stroke", col(v))
        .attr("stroke-width", sw).attr("stroke-opacity", 0.85).attr("marker-end", `url(#${id})`);
      const py = f === "M" ? y0 - sw / 2 - 7 : f === "S" ? Math.max(y0 + sw / 2 + 16, yX + 36) : y0 + sw / 2 + 16;
      svg.append("text").attr("x", xa + 2).attr("y", py).attr("fill", T.ink).attr("font-weight", 600)
        .attr("stroke", T.surface).attr("stroke-width", 4).attr("paint-order", "stroke").text(`β${f} = ${sg(v)}`);
    };
    ["M", "S", "L"].forEach((f, i) => arrow(f, beta[i], i));
    nodeBox(xL, Y.M, 100, "Meaning (M)", "human rating");
    nodeBox(xL, Y.S, 100, "Simplicity (S)", "human rating");
    nodeBox(xL, Y.L, 100, "Length (L)", "compr. ratio");
    nodeBox(xR, yX, 112, name.length > 14 ? name.slice(0, 13) + "…" : name, `R = ${f2(R)}`);
    return svg.node();
  }
  function renderF4x() {
    const r = fpGet(s4x.metric, s4x.bench);
    if (!r) {
      put("c-f4x-diagram", el("p", { class: "note", text: `${mName(s4x.metric)} has no scores on ${bName(s4x.bench)}.` }));
      $("c-f4x-steps").replaceChildren(); $("c-f4x-bars").replaceChildren(); $("cap-f4x").textContent = "";
      return;
    }
    const b = BENCH[s4x.bench], name = mName(r.metric);
    const beta = [r.beta_M, r.beta_S, r.beta_L], c = [r.r_M, r.r_S, r.r_L];
    const R = Math.sqrt(Math.max(0, r.R2)), aligned = r.R2 >= ALIGNED_R2;
    put("c-f4x-diagram", pathDiagram($("c-f4x-diagram"), b, beta, name, R));
    const li = (head, calc) => el("li", {}, el("span", { text: head }), calc ? el("span", { class: "calc", text: calc }) : null);
    $("c-f4x-steps").replaceChildren(el("ol", {},
      li(`The benchmark: r(M, S) = ${sg(b.r_MS)}, r(M, L) = ${sg(b.r_ML)}, r(S, L) = ${sg(b.r_SL)}`),
      li(`The metric's raw correlations: r(X, M) = ${sg(r.r_M)}, r(X, S) = ${sg(r.r_S)}, r(X, L) = ${sg(r.r_L)}`),
      li("Solve Σβ = c, with Σ the benchmark's 3 × 3 correlation matrix and c the metric's raw correlations",
        `βM = ${sg(r.beta_M)}, βS = ${sg(r.beta_S)}, βL = ${sg(r.beta_L)}`),
      li(`Fit: R = √(βM·rM + βS·rS + βL·rL) = ${f2(R)}`, aligned ? "aligned (R ≥ 0.20): the fingerprint is interpreted" : "not aligned (R < 0.20): direction not interpreted"),
      li(`Two factors only (length left out): βM = ${sg(r.beta2_M)}, βS = ${sg(r.beta2_S)}`)),
      el("p", { class: "note", text: "Computed at full precision; the displayed inputs are rounded." }));
    const SRC = [["direct", "direct (the metric)", T.s1], ["M", "through meaning", T.s2], ["S", "through simplicity", T.s3], ["L", "through length", T.muted]];
    legend("leg-f4x", [...SRC.map((s) => ({ label: s[1], color: s[2], kind: "bar" })), { label: "raw correlation", color: T.ink, kind: "line" }]);
    const S3 = sig3(b), F = ["M", "S", "L"];
    const parts = [], tot = [];
    F.forEach((f, i) => {
      const row = `r(X, ${f}) = ${sg(c[i])}`;
      tot.push({ row, v: c[i] });
      F.forEach((g, j) => {
        const v = i === j ? beta[j] : S3[i][j] * beta[j];
        const s = SRC.find((x) => x[0] === (i === j ? "direct" : g));
        parts.push({ row, part: s[1], v, c: s[2] });
      });
    });
    const node = $("c-f4x-bars"); const width = Math.min(widthOf(node, 760), 760);
    put("c-f4x-bars", plot({
      width, height: 160, marginLeft: 118, marginRight: 20,
      x: { domain: [-1.3, 1.3], label: "contribution to the raw correlation", grid: true, tickFormat: (x) => sg(x, 1) },
      y: { domain: tot.map((t) => t.row), label: null },
      marks: [
        Plot.barX(parts, Plot.stackX({ x: "v", y: "row", fill: (d) => d.c, insetTop: 8, insetBottom: 8, rx: 3, tip: true, title: (d) => `${d.part}\n${sg(d.v)}` })),
        Plot.ruleX([0], { stroke: T.ink2 }),
        Plot.tickX(tot, { x: "v", y: "row", stroke: T.ink, strokeWidth: 2.5 }),
      ],
    }));
    $("cap-f4x").textContent = `Of ${name}'s correlation with simplicity on ${bName(s4x.bench)} (${sg(r.r_S)}), ${sg(r.beta_S)} is direct, ` +
      `${sg(b.r_MS * r.beta_M)} arrives through meaning and ${sg(b.r_SL * r.beta_L)} through length.` +
      (aligned ? "" : " R < 0.20: the metric barely relates to the three factors here, so its fingerprint is not interpreted.");
  }
  figure(renderF4x);

  // ---------------------------------------------------------------- Figure (method): one fingerprint, nine benchmarks
  const s5x = { bM: 0.6, bS: 0.0, bL: 0.0 };
  const PROFILES = [
    ["meaning", "Profile: meaning only", 0.6, 0.0, 0.0], ["simplicity", "Profile: simplicity only", 0.0, 0.55, 0.0], ["both", "Profile: both", 0.3, 0.45, 0.0],
    ["drop", "Profile: simpler by dropping content", -0.4, 0.4, 0.0], ["copy", "Profile: copies the source", 0.55, -0.3, 0.2], ["length", "Profile: length", 0.0, 0.0, 0.9],
  ];
  const sliders = {};
  (function () {
    const box = $("ctl-f5x");
    for (const [k, lab] of [["bM", "βM, meaning"], ["bS", "βS, simplicity"], ["bL", "βL, length"]]) {
      const inp = el("input", { type: "range", min: "-1", max: "1", step: "0.01", value: String(s5x[k]), "aria-label": lab });
      const val = el("span", { class: "slider-val", text: sg(s5x[k]) });
      inp.addEventListener("input", () => { s5x[k] = Number(inp.value); val.textContent = sg(s5x[k]); renderF5x(); });
      sliders[k] = { inp, val };
      box.append(el("label", {}, document.createTextNode(lab), inp, val));
    }
    const opts = [["", "Load…"], ...PROFILES.map((p) => [p[0], p[1]]), ...metricOrder(fpMean.map((d) => d.metric)).map((m) => [`m:${m}`, `${mName(m)} (mean fingerprint)`])];
    select(box, "", opts, "", (v) => {
      let vals;
      const p = PROFILES.find((q) => q[0] === v);
      if (p) vals = p.slice(2); else if (v.startsWith("m:")) { const d = fpMean.find((q) => q.metric === v.slice(2)); vals = [d.bM, d.bS, d.bL]; } else return;
      ["bM", "bS", "bL"].forEach((k, i) => { s5x[k] = Math.round(vals[i] * 100) / 100; sliders[k].inp.value = String(s5x[k]); sliders[k].val.textContent = sg(s5x[k]); });
      renderF5x();
    });
  })();
  function renderF5x() {
    const beta = [s5x.bM, s5x.bS, s5x.bL];
    const SER = [["S", "r(X, S), with human simplicity", T.s1], ["M", "r(X, M), with human meaning", T.s2], ["L", "r(X, L), with length", T.s3]];
    legend("leg-f5x", [...SER.map((s) => ({ label: s[1], color: s[2] })), { label: "impossible on this benchmark (R > 1)", color: T.muted, hollow: true }]);
    const pts = [];
    for (const b of benches) {
      const S3 = sig3(BENCH[b]), c = matVec(S3, beta), R2 = dot(beta, c);
      SER.forEach(([f, lab, col]) => pts.push({ bench: b, name: bName(b), f, lab, col, v: c["MSL".indexOf(f)], ok: R2 <= 1 + 1e-9, R2 }));
    }
    const node = $("c-f5x"); const width = Math.min(widthOf(node, 760), 760);
    const tip = (d) => `${d.name} (r(M, S) = ${f2(rhoOf[d.bench])})\n${d.lab.split(",")[0]} = ${sg(d.v)}` + (d.ok ? "" : "\nimpossible here (R > 1)");
    put("c-f5x", plot({
      width, height: 34 * benches.length + 60, marginLeft: Math.min(170, width * 0.34), marginRight: 16,
      x: { domain: [-1, 1], label: "raw correlation the benchmark would report →", grid: true, tickFormat: (x) => sg(x, 1) },
      y: { domain: benches.map(bName), label: null },
      marks: [
        Plot.ruleX([0], { stroke: T.axis }),
        ...SER.map(([f, , col], i) => Plot.dot(pts.filter((d) => d.f === f), { x: "v", y: "name", dy: (i - 1) * 7, r: 5, fill: (d) => (d.ok ? col : T.surface), stroke: (d) => (d.ok ? T.surface : col), strokeWidth: 1.5, tip: true, title: tip })),
      ],
    }));
    const rs = pts.filter((d) => d.f === "S"), lo = rs.reduce((a, b) => (b.v < a.v ? b : a)), hi = rs.reduce((a, b) => (b.v > a.v ? b : a));
    const bad = [...new Set(pts.filter((d) => !d.ok).map((d) => d.name))];
    $("cap-f5x").textContent = `With βM = ${sg(beta[0])}, βS = ${sg(beta[1])} and βL = ${sg(beta[2])}, the metric's correlation with simplicity would range from ${sg(lo.v)} on ${lo.name} ` +
      `to ${sg(hi.v)} on ${hi.name}, although nothing about the metric changes.` + (bad.length ? ` This fingerprint is impossible on ${bad.join(", ")}: no metric can explain more than all of the variance.` : "");
  }
  figure(renderF5x);

  // ---------------------------------------------------------------- Figure: metric rankings per benchmark (heatmap)
  const sRank = { crit: "S", by: "raw" };
  (function () {
    const box = $("ctl-frank");
    seg(box, "Human rating", [["S", "Simplicity"], ["M", "Meaning"]], sRank.crit, (v) => { sRank.crit = v; renderRank(); });
    seg(box, "Rank by", [["raw", "Raw correlation"], ["beta", "Fingerprint weight"]], sRank.by, (v) => { sRank.by = v; renderRank(); });
  })();
  function renderRank() {
    const col = sRank.by === "raw" ? `r_${sRank.crit}` : `beta_${sRank.crit}`;
    const cells = [];
    for (const b of benches) {
      const rows = FP.filter((r) => r.resource === b && r[col] != null).sort(by(col, -1));
      rows.forEach((r, i) => cells.push({ metric: r.metric, bench: b, rank: i + 1, n: rows.length, pr: rows.length > 1 ? i / (rows.length - 1) : 0, v: r[col] }));
    }
    const mr = d3.rollups(cells, (v) => mean(v.map((c) => c.pr)), (c) => c.metric).sort((a, b) => a[1] - b[1]);
    const order = mr.map((e) => mName(e[0]));
    const node = $("c-frank"); const width = widthOf(node);
    const dark = T.surface === "#1a1a19";
    const range = dark ? ["#86b6ef", "#1f2a37"] : ["#104281", "#eef4fc"];
    const scale = d3.scaleLinear().domain([0, 1]).range(range);
    const lum = (c) => { const x = d3.rgb(c); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(x.r) + 0.7152 * f(x.g) + 0.0722 * f(x.b); };
    const ink = (pr) => (lum(scale(pr)) > 0.35 ? "#0b0b0b" : "#ffffff");
    const data = cells.map((c) => ({ ...c, name: mName(c.metric), bs: bShort(c.bench) }));
    const narrow = width < 640;
    put("c-frank", plot({
      width, height: 19 * order.length + 120, marginLeft: 132, marginTop: 84, marginRight: 30,
      x: { domain: benches.map(bShort), label: null, axis: "top", tickRotate: narrow ? -55 : -35 },
      y: { domain: order, label: null },
      color: { type: "linear", domain: [0, 1], range },
      marks: [
        Plot.cell(data, { x: "bs", y: "name", fill: "pr", inset: 0.8, rx: 2, tip: true,
          title: (d) => `${d.name} on ${bName(d.bench)}\nrank ${d.rank} of ${d.n} by ${sRank.by === "raw" ? "raw r" : "β"} = ${f2(d.v)}` }),
        width >= 520 ? Plot.text(data, { x: "bs", y: "name", text: "rank", fill: (d) => ink(d.pr), fontSize: 10 }) : null,
      ],
    }), dataView(order.map((n, i) => ({ name: n, mean: 1 + mr[i][1] * 100 })), [{ key: "name", label: "Metric" },
      { key: "mean", label: "mean percentile rank (1 = top)", num: true, fmt: (v) => Math.round(v) }]));
    const A = F3.rank_agreement.filter((r) => r.criterion === sRank.crit);
    const tau = mean(A.map((r) => (sRank.by === "raw" ? r.tau_raw : r.tau_beta)).filter((x) => x != null));
    const top = benches.map((b) => cells.find((c) => c.bench === b && c.rank === 1)).filter(Boolean);
    const winners = [...new Set(top.map((c) => mName(c.metric)))];
    $("cap-frank").textContent = `Ranking by ${sRank.by === "raw" ? "raw correlation" : "fingerprint weight"} with human ${FACT[sRank.crit]}: mean Kendall τ between two benchmarks' rankings = ${f2(tau)} ` +
      `over ${A.length} benchmark pairs; ${winners.length} different measures come first on the nine benchmarks (${winners.join(", ")}). Rows sorted by mean rank; ` +
      "reference-based metrics are missing where a benchmark has no references, so ranks are out of the measures available there.";
  }
  figure(renderRank);

  // ---------------------------------------------------------------- Figure: fingerprint map
  const s4 = { metric: "", plane: "MS" };
  (function () {
    const box = $("ctl-f4");
    seg(box, "Plane", [["MS", "βM × βS"], ["LS", "βL × βS"], ["ML", "βM × βL"]], s4.plane, (v) => { s4.plane = v; renderF4(); });
    select(box, "Show benchmarks for", [["", "none"], ...metricOrder(fpMean.map((d) => d.metric)).map((m) => [m, mName(m)])], s4.metric, (v) => { s4.metric = v; renderF4(); });
  })();
  const REGIONS = [
    { x: 1.03, y: 0.04, t: "meaning only", a: "end" }, { x: 0.22, y: 0.95, t: "simplicity only", a: "middle" },
    { x: 1.03, y: 0.95, t: "both", a: "end" }, { x: -0.48, y: 0.95, t: "simpler by dropping content", a: "start" },
    { x: 1.03, y: -0.46, t: "copies the source", a: "end" },
  ];
  function renderF4() {
    groupLegend("leg-f4", judgeLegend());
    const [a, b] = s4.plane.split("");
    const node = $("c-f4"); const width = Math.min(widthOf(node, 640), 640);
    const sel = fpMean.find((d) => d.metric === s4.metric);
    const selPts = sel ? sel.rows.map((r) => ({ ...r, bench: bShort(r.resource) })) : [];
    const all = fpMean;
    const tip = (d) => `${d.name}\nmean βM = ${f2(d.bM)} (SD ${f2(d.sdM)}), βS = ${f2(d.bS)} (SD ${f2(d.sdS)}), βL = ${f2(d.bL)} (SD ${f2(d.sdL)})\naligned on ${d.k} benchmark${d.k === 1 ? "" : "s"}`;
    const dom = { M: [-0.55, 1.05], S: [-0.5, 1.0], L: [-1.0, 0.7] };
    const opa = (d) => (sel && d !== sel ? 0.25 : 1);
    put("c-f4", plot({
      width, height: Math.round(width * 0.85), marginLeft: 44,
      x: { domain: dom[a], label: `β${a}, weight on ${FACT[a]} →`, grid: true, tickFormat: (x) => f2(x, 1) },
      y: { domain: dom[b], label: `↑ β${b}, weight on ${FACT[b]}`, grid: true, tickFormat: (x) => f2(x, 1) },
      marks: [
        Plot.ruleX([0], { stroke: T.axis }), Plot.ruleY([0], { stroke: T.axis }),
        ...(s4.plane === "MS" ? ["start", "middle", "end"].map((q) => Plot.text(REGIONS.filter((d) => d.a === q), { x: "x", y: "y", text: "t", textAnchor: q, fill: T.muted, fontStyle: "italic", fontSize: 11 })) : []),
        Plot.ruleY(all, { clip: true, y: `b${b}`, x1: (d) => d[`b${a}`] - d[`sd${a}`], x2: (d) => d[`b${a}`] + d[`sd${a}`], stroke: (d) => gColor(d.g), strokeOpacity: sel ? 0.2 : 0.5 }),
        Plot.ruleX(all, { clip: true, x: `b${a}`, y1: (d) => d[`b${b}`] - d[`sd${b}`], y2: (d) => d[`b${b}`] + d[`sd${b}`], stroke: (d) => gColor(d.g), strokeOpacity: sel ? 0.2 : 0.5 }),
        Plot.dot(all.filter((d) => d.g !== "llm"), { x: `b${a}`, y: `b${b}`, r: 5.5, fill: (d) => gColor(d.g), stroke: T.surface, strokeWidth: 2, fillOpacity: opa, tip: true, title: tip }),
        ...JUDGES.map((j) => Plot.dot(all.filter((d) => judgeOf(d.metric) && judgeOf(d.metric).key === j.key), { x: `b${a}`, y: `b${b}`, r: 7, symbol: jSym(j.key), fill: T.ink, stroke: T.surface, strokeWidth: 1.5, fillOpacity: opa, tip: true, title: tip })),
        Plot.text(all.filter((d) => d.g === "llm" && judgeOf(d.metric).dim !== "overall"), { x: `b${a}`, y: `b${b}`, text: "short", dx: 9, textAnchor: "start", fill: T.ink, stroke: T.surface, strokeWidth: 3, fontSize: 10.5, fontWeight: 600, fillOpacity: opa }),
        Plot.dot(selPts, { x: `beta_${a}`, y: `beta_${b}`, r: 4.5, stroke: sel ? gColor(sel.g) : T.ink, strokeWidth: 2, fill: T.surface, tip: true,
          title: (d) => `${sel ? sel.name : ""} on ${d.bench}\nβM = ${f2(d.beta_M)}, βS = ${f2(d.beta_S)}, βL = ${f2(d.beta_L)}` }),
        Plot.text(selPts, { x: `beta_${a}`, y: `beta_${b}`, text: "bench", dy: -10, fill: T.ink2, fontSize: 11 }),
      ],
    }), dataView([...all].sort(by("bS", -1)), [{ key: "name", label: "Measure" }, { key: "bM", label: "mean βM", num: true, fmt: f2 }, { key: "bS", label: "mean βS", num: true, fmt: f2 },
      { key: "bL", label: "mean βL", num: true, fmt: f2 }, { key: "sdS", label: "SD βS", num: true, fmt: f2 }, { key: "sdL", label: "SD βL", num: true, fmt: f2 }, { key: "k", label: "benchmarks", num: true }]));
    $("cap-f4").textContent = sel
      ? `${sel.name}: aligned on ${sel.k} benchmarks; SD across them of βM ${f2(sel.sdM)}, βS ${f2(sel.sdS)}, βL ${f2(sel.sdL)} (stability bar: ≤ 0.15).`
      : "Means over the benchmarks where each measure is aligned (R ≥ 0.20); whiskers = ±1 SD across benchmarks. Judge labels: M = meaning question, S = simplicity question (the overall question is unlabelled).";
  }
  figure(renderF4);

  // ---------------------------------------------------------------- Figure: ranking agreement, raw vs fingerprint
  const s5 = { crit: "S" };
  seg($("ctl-f5"), "Human rating", [["S", "Simplicity"], ["M", "Meaning"]], s5.crit, (v) => { s5.crit = v; renderF5(); });
  function renderF5() {
    const g = F3.rank_agreement.filter((r) => r.criterion === s5.crit && r.tau_raw != null).map((r) => ({ ...r, pair: `${bName(r.resource_i)} – ${bName(r.resource_j)}` }));
    const mg = mean(g.map((r) => r.gap));
    const node = $("c-f5"); const width = Math.min(widthOf(node, 760), 760);
    const key = g.find((r) => [r.resource_i, r.resource_j].sort().join() === ["simpda", "structural"].sort().join());
    put("c-f5", plot({
      width, height: 340, marginLeft: 48, marginRight: 20,
      x: { label: "distance between the two benchmarks' (M, S, L) correlations →", grid: true, tickFormat: (x) => f2(x, 1) },
      y: { label: `↑ τ gain (ranking by β${s5.crit} vs raw r${s5.crit})`, grid: true, tickFormat: (x) => sg(x, 1) },
      marks: [
        Plot.ruleY([0], { stroke: T.axis }),
        Plot.ruleY([mg], { stroke: T.muted }),
        Plot.text([mg], { y: (d) => d, x: 0.02, frameAnchor: "left", text: () => `mean gain ${sg(mg)}`, textAnchor: "start", dy: -7, fill: T.ink2 }),
        Plot.dot(g, { x: "distance", y: "gap", r: 5, fill: T.s1, stroke: T.surface, strokeWidth: 2, tip: true,
          title: (d) => `${d.pair}\nτ raw = ${f2(d.tau_raw)} → τ fingerprint = ${f2(d.tau_beta)} (gain ${sg(d.gap)})\ndistance ${f2(d.distance)}, |Δr(M, S)| = ${f2(d.abs_dMS)}, ${d.n_metrics} measures` }),
        key ? Plot.text([key], { x: "distance", y: "gap", text: () => "Simplicity-DA – Structural", dy: -12, textAnchor: "end", fill: T.ink, fontWeight: 600 }) : null,
      ],
    }), dataView([...g].sort(by("gap", -1)), [{ key: "pair", label: "Pair" }, { key: "tau_raw", label: "τ raw", num: true, fmt: f2 }, { key: "tau_beta", label: "τ fingerprint", num: true, fmt: f2 },
      { key: "gap", label: "gain", num: true, fmt: sg }, { key: "distance", label: "distance", num: true, fmt: f2 }, { key: "n_metrics", label: "measures", num: true }]));
    $("cap-f5").textContent = `${FACT[s5.crit][0].toUpperCase() + FACT[s5.crit].slice(1)}: mean τ ${f2(mean(g.map((r) => r.tau_raw)))} by raw correlation, ${f2(mean(g.map((r) => r.tau_beta)))} by fingerprint ` +
      `(gain ${sg(mg)} over ${g.length} pairs); Spearman(gain, distance) = ${f2(spearman(g.map((r) => r.gap), g.map((r) => r.distance)))}.` +
      (key ? ` Simplicity-DA vs Structural Simplicity: τ = ${f2(key.tau_raw)} by raw correlation, ${f2(key.tau_beta)} by fingerprint.` : "");
  }
  figure(renderF5);

  // ---------------------------------------------------------------- Figure: transfer to an unseen benchmark
  const LBL6 = { structural: [-8, 0, "end"], simpda_2022: [-6, -9, "end"], simplikert_2022: [6, -9, "start"], qats2016: [8, 4, "start"],
    scialom21_human: [8, 4, "start"], scialom21_system: [8, 4, "start"], llm_era: [8, 4, "start"] };
  figure(() => {
    const T3 = F3.transfer.three_factor, T2 = F3.transfer.two_factor;
    const dist = (b) => {                                      // distance of b's correlations from the mean of the others
      const o = benches.filter((x) => x !== b);
      return Math.sqrt(["r_MS", "r_ML", "r_SL"].reduce((s, k) => s + (BENCH[b][k] - mean(o.map((x) => BENCH[x][k]))) ** 2, 0));
    };
    const rows = [];
    for (const [lab, TT, fill] of [["three factors", T3, true], ["two factors", T2, false]]) {
      for (const r of TT.per_held_out) rows.push({ ...r, model: lab, fill, name: bName(r.held_out), d: dist(r.held_out), gain: 1 - r.mae_fp / r.mae_naive });
    }
    legend("leg-f6", [{ label: "fingerprint on (M, S, L)", color: T.s1 }, { label: "fingerprint on (M, S) only", color: T.s1, hollow: true }]);
    const node = $("c-f6"); const width = Math.min(widthOf(node, 760), 760);
    put("c-f6", plot({
      width, height: 320, marginLeft: 48, marginRight: 24,
      x: { label: "distance of the held-out benchmark's correlations from the others' mean →", grid: true, tickFormat: (x) => f2(x, 1) },
      y: { label: "↑ error reduction vs naive", grid: true, tickFormat: (x) => pct(x) },
      marks: [
        Plot.ruleY([0], { stroke: T.axis }),
        Plot.ruleY([T3.reduction], { stroke: T.s1, strokeOpacity: 0.6 }),
        Plot.text([T3.reduction], { y: (d) => d, frameAnchor: "left", text: () => `(M, S, L) overall ${pct(T3.reduction)}`, textAnchor: "start", dy: -7, fill: T.ink2 }),
        Plot.ruleY([T2.reduction], { stroke: T.s1, strokeOpacity: 0.35, strokeDasharray: "4 3" }),
        Plot.text([T2.reduction], { y: (d) => d, frameAnchor: "left", text: () => `(M, S) overall ${pct(T2.reduction)}`, textAnchor: "start", dy: 12, fill: T.ink2 }),
        Plot.ruleX(benches.map((b) => ({ d: dist(b), y1: rows.find((r) => r.held_out === b && r.fill)?.gain, y2: rows.find((r) => r.held_out === b && !r.fill)?.gain })), { x: "d", y1: "y1", y2: "y2", stroke: T.grid, strokeWidth: 2 }),
        Plot.dot(rows, { x: "d", y: "gain", r: 5.5, fill: (d) => (d.fill ? T.s1 : T.surface), stroke: (d) => (d.fill ? T.surface : T.s1), strokeWidth: 2, tip: true,
          title: (d) => `${d.name} held out, ${d.model}\nerror: fingerprint ${f2(d.mae_fp, 3)} vs naive ${f2(d.mae_naive, 3)}\nreduction ${pct(d.gain)}` }),
        ...rows.filter((r) => r.fill).map((r) => { const o = LBL6[r.held_out] || [0, -11, "middle"];
          return Plot.text([r], { x: "d", y: "gain", text: (d) => bShort(d.held_out), dx: o[0], dy: o[1], textAnchor: o[2], fill: T.ink, fontSize: 10.5 }); }),
      ],
    }), dataView(rows, [{ key: "name", label: "Held out" }, { key: "model", label: "Fingerprint" }, { key: "d", label: "distance", num: true, fmt: f2 },
      { key: "mae_fp", label: "MAE fingerprint", num: true, fmt: (v) => f2(v, 3) }, { key: "mae_naive", label: "MAE naive", num: true, fmt: (v) => f2(v, 3) }, { key: "gain", label: "reduction", num: true, fmt: pct }]));
    $("cap-f6").textContent = `Three factors: error ${f2(T3.mae_fp, 3)} against ${f2(T3.mae_naive, 3)} naive (−${pct(T3.reduction)}), fingerprint better for ${T3.metrics_fp_better} of ${T3.n_metrics} measures, ` +
      `predicting r with meaning, simplicity and length. Two factors on the same measures: −${pct(T2.reduction)} (${T2.metrics_fp_better} of ${T2.n_metrics}). ` +
      "The pre-registered two-factor test (H2, 18 metrics, judges not included) reached −23% against a 40% target (Appendix A).";
  });

  // ---------------------------------------------------------------- Figure: fingerprints on the contrast set
  const sCon = { view: "design" };
  seg($("ctl-fcon"), "Against", [["design", "The design (no annotator)"], ["annotator", "The annotator's ratings"]], sCon.view, (v) => { sCon.view = v; renderCon(); });
  function renderCon() {
    groupLegend("leg-fcon", [...judgeLegend(), { label: "mean over the natural benchmarks", color: T.muted, kind: "ring" }]);
    const rows = F3.contrast.filter((r) => r.view === sCon.view);
    const nat = Object.fromEntries(fpMean.map((d) => [d.metric, d]));
    const PAN = [["M", "βM, meaning"], ["S", "βS, simplicity"], ["L", "βL, length"]];
    const long = [];
    for (const r of rows) for (const [f, p] of PAN) long.push({ metric: r.metric, name: mName(r.metric), g: groupOf(r.metric), panel: p, v: r[`beta_${f}`], nat: nat[r.metric] ? nat[r.metric][`b${f}`] : null, r });
    const order = metricOrder(rows.map((r) => r.metric)).map(mName);
    const node = $("c-fcon"); const width = widthOf(node);
    const narrow = width < 620;
    const fk = narrow ? "fy" : "fx";
    const tip = (d) => `${d.name}, ${d.panel}\ncontrast set: ${f2(d.v)}` + (d.nat != null ? `, natural mean ${f2(d.nat)}` : "") + `\nR = ${f2(Math.sqrt(Math.max(0, d.r.R2)))}, n = ${d.r.n}`;
    put("c-fcon", plot({
      width, height: (narrow ? 3 : 1) * (20 * order.length + 20) + 50, marginLeft: 132, marginRight: 10, marginTop: narrow ? 26 : 30,
      [fk]: { domain: PAN.map((p) => p[1]), label: null, ...(narrow ? { axis: null } : {}) },
      x: { domain: [-0.9, 1], grid: true, label: null, tickFormat: (x) => f2(x, 1), ticks: 5 },
      y: { domain: order, label: null },
      marks: [
        narrow ? Plot.text(PAN.map((p) => p[1]), { fy: (d) => d, text: (d) => d, frameAnchor: "top-left", dy: -18, fill: T.ink2, fontWeight: 600 }) : null,
        Plot.ruleX([0], { stroke: T.axis }),
        Plot.ruleY(long.filter((d) => d.nat != null), { y: "name", x1: "nat", x2: "v", [fk]: "panel", stroke: T.grid, strokeWidth: 2 }),
        Plot.dot(long.filter((d) => d.nat != null), { x: "nat", y: "name", [fk]: "panel", r: 4, stroke: T.muted, strokeWidth: 1.5, fill: T.surface }),
        Plot.dot(long.filter((d) => d.g !== "llm"), { x: "v", y: "name", [fk]: "panel", r: 5, fill: (d) => gColor(d.g), stroke: T.surface, strokeWidth: 1.5, tip: true, title: tip }),
        ...JUDGES.map((j) => Plot.dot(long.filter((d) => judgeOf(d.metric) && judgeOf(d.metric).key === j.key), { x: "v", y: "name", [fk]: "panel", r: 6.5, symbol: jSym(j.key), fill: T.ink, stroke: T.surface, strokeWidth: 1.5, tip: true, title: tip })),
      ],
    }), dataView(rows.map((r) => ({ ...r, name: mName(r.metric) })), [{ key: "name", label: "Measure" }, { key: "beta_M", label: "βM", num: true, fmt: f2 },
      { key: "beta_S", label: "βS", num: true, fmt: f2 }, { key: "beta_L", label: "βL", num: true, fmt: f2 }, { key: "R2", label: "R", num: true, fmt: (v) => f2(Math.sqrt(Math.max(0, v))) }, { key: "n", label: "n", num: true }]));
    const r0 = rows[0] || {};
    $("cap-fcon").textContent = (sCon.view === "design"
      ? `Against the design: M = meaning kept (1) or lost (0), S = designed simplicity (−1, 0, +1), L = measured compression ratio, on the ${r0.n} factorial items. `
      : "Against the annotator: one annotator's meaning and simplicity ratings and the measured compression ratio (pilot, exploratory). ") +
      `Correlations between the three factors here: r(M, S) = ${f2(r0.r_MS)}, r(M, L) = ${f2(r0.r_ML)}, r(S, L) = ${f2(r0.r_SL)}.`;
  }
  figure(renderCon);

  // ---------------------------------------------------------------- Figure 7: length
  figure(() => {
    groupLegend("leg-f7");
    const thr = E1.length.r_LS_min;
    const rsl = E1.length.r_SL.map((r) => ({ name: bName(r.resource), v: r.r_SL, used: Math.abs(r.r_SL) >= thr })).sort(by("v", 1));
    const na = $("c-f7a"); const wa = Math.min(widthOf(na, 760), 760);
    put("c-f7a", plot({
      width: wa, height: 26 * rsl.length + 50, marginLeft: Math.min(170, wa * 0.36), marginRight: 16,
      x: { domain: [-0.8, 0.4], label: "(a) r(human simplicity, compression ratio)", grid: true, tickFormat: (x) => f2(x, 1) },
      y: { domain: rsl.map((d) => d.name), label: null },
      marks: [
        Plot.barX(rsl, { x: "v", y: "name", fill: (d) => (d.used ? T.s1 : T.axis), insetTop: 6, insetBottom: 6, rx: 3, tip: true,
          title: (d) => `${d.name}\nr(S, L) = ${f2(d.v)}${d.used ? "\nused in (b)" : ""}` }),
        Plot.ruleX([0], { stroke: T.ink2 }),
        Plot.ruleX([-thr, thr], { stroke: T.muted, strokeOpacity: 0.7 }),
      ],
    }));
    const lm = E1.length.per_metric.map((r) => ({ ...r, name: mName(r.metric), g: groupOf(r.metric) })).sort(by("kept", -1));
    const nb = $("c-f7b"); const wb = widthOf(nb, 460);
    put("c-f7b", plot({
      width: wb, height: 22 * lm.length + 60, marginLeft: 112, marginRight: 14,
      x: { domain: [0, 0.8], label: "(b) |r(X, S)|: raw → length partialled out", grid: true, tickFormat: (x) => f2(x, 1) },
      y: { domain: lm.map((d) => d.name), label: null },
      marks: [
        Plot.arrow(lm, { x1: "abs_raw", x2: "abs_partial", y1: "name", y2: "name", stroke: (d) => gColor(d.g), strokeWidth: 2, headLength: 6 }),
        Plot.dot(lm, { x: "abs_raw", y: "name", r: 3.5, stroke: (d) => gColor(d.g), fill: T.surface, strokeWidth: 1.5, tip: true,
          title: (d) => `${d.name}\n|r(X, S)| ${f2(d.abs_raw)} → ${f2(d.abs_partial)} with length fixed\nr given L / raw r, mean over benchmarks: ${pct(d.kept)}` }),
      ],
    }), dataView(lm, [{ key: "name", label: "Metric" }, { key: "abs_raw", label: "|r| raw", num: true, fmt: f2 }, { key: "abs_partial", label: "|r| given L", num: true, fmt: f2 }, { key: "kept", label: "kept", num: true, fmt: pct }]));
    const pr = E1.length.pairs.map((r) => ({ ...r, name: mName(r.metric), g: groupOf(r.metric) })).sort(by("accuracy", -1));
    const nc = $("c-f7c"); const wc = widthOf(nc, 460);
    put("c-f7c", plot({
      width: wc, height: 22 * pr.length + 60, marginLeft: 112, marginRight: 14,
      x: { domain: [0.4, 0.75], label: "(c) accuracy on equal-length pairs", grid: true, tickFormat: (x) => f2(x, 2) },
      y: { domain: pr.map((d) => d.name), label: null },
      marks: [
        Plot.rectX([0], { x1: 0.43, x2: 0.57, fill: T.wash }),
        Plot.ruleX([0.5], { stroke: T.axis }), Plot.ruleX([0.6], { stroke: T.muted }),
        Plot.dot(pr, { x: "accuracy", y: "name", r: 5, fill: (d) => gColor(d.g), stroke: T.surface, strokeWidth: 2, tip: true,
          title: (d) => `${d.name}\naccuracy ${f2(d.accuracy)} on ${d.n_pairs.toLocaleString("en-US")} pairs` }),
      ],
    }), dataView(pr, [{ key: "name", label: "Metric" }, { key: "accuracy", label: "accuracy", num: true, fmt: f2 }, { key: "n_pairs", label: "pairs", num: true }]));
  });

  // ---------------------------------------------------------------- Figure 8: contrast cells
  const CELL_M = { keep: "Meaning kept", lose: "Meaning lost" };
  const CELL_S = { "+1": "simpler", "0": "same difficulty", "-1": "harder" };
  const S_ORDER = ["simpler", "same difficulty", "harder"];
  const CELL_L = { short: "shorter", same: "same length", long: "longer" };
  const cells = E2.per_cell.filter((c) => c.cell !== "H").map((c) => {
    const [m, s, l] = c.cell.split("_");
    const rej = E2.rejection[c.cell] || {};
    return { ...c, M: CELL_M[m], S: CELL_S[s], L: CELL_L[l], designS: Number(s), rej: rej.rate };
  });
  const ordinary = E2.per_cell.find((c) => c.cell === "H");
  const MEASURES = {
    S_mean: { label: "Mean simplicity rating (−2…+2)", type: "div", domain: [-2, 2], fmt: (v) => sg(v, 1) },
    M_mean: { label: "Mean meaning rating (1–5)", type: "seq", domain: [1, 5], fmt: (v) => f2(v, 1) },
    valid_both: { label: "Share on the designed side, both factors", type: "seq", domain: [0, 1], fmt: pct },
    valid_M: { label: "Share on the designed side, meaning", type: "seq", domain: [0, 1], fmt: pct },
    valid_S: { label: "Share on the designed side, simplicity", type: "seq", domain: [0, 1], fmt: pct },
    rej: { label: "Rejected by the validator before annotation", type: "seq", domain: [0, 1], fmt: pct },
    cr_mean: { label: "Mean compression ratio", type: "seq", domain: [0.4, 2.2], fmt: (v) => f2(v, 2) },
  };
  const s8 = { measure: "S_mean" };
  select($("ctl-f8"), "Cells show", Object.entries(MEASURES).map(([k, v]) => [k, v.label]), s8.measure, (v) => { s8.measure = v; renderF8(); });
  function renderF8() {
    const ms = MEASURES[s8.measure];
    const node = $("c-f8"); const width = Math.min(widthOf(node, 640), 640);
    const seqRange = [T.surface === "#1a1a19" ? "#184f95" : "#cde2fb", T.surface === "#1a1a19" ? "#86b6ef" : "#104281"];
    const color = ms.type === "div" ? { type: "diverging", domain: ms.domain, range: [T.neg, T.mid, T.pos], pivot: 0 }
      : { type: "linear", domain: ms.domain, range: seqRange };
    const scale = d3.scaleLinear().domain(ms.type === "div" ? [ms.domain[0], 0, ms.domain[1]] : ms.domain).range(ms.type === "div" ? [T.neg, T.mid, T.pos] : seqRange).clamp(true);
    const lum = (c) => { const x = d3.rgb(c); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(x.r) + 0.7152 * f(x.g) + 0.0722 * f(x.b); };
    const ink = (v) => (v == null ? T.ink2 : lum(scale(v)) > 0.35 ? "#0b0b0b" : "#ffffff");
    put("c-f8", plot({
      width, height: 6 * 46 + 70, marginLeft: 112, marginTop: 30, marginRight: 104,
      fy: { domain: [CELL_M.keep, CELL_M.lose], label: null },
      x: { domain: ["shorter", "same length", "longer"], label: null, axis: "top" },
      y: { domain: S_ORDER, label: null },
      color,
      marks: [
        Plot.cell(cells, { x: "L", y: "S", fy: "M", fill: (d) => d[s8.measure], inset: 1.5, rx: 4, tip: true,
          title: (d) => `${d.M}, ${d.S}, ${d.L} (n = ${d.n})\nmean M ${f2(d.M_mean, 1)}, mean S ${sg(d.S_mean, 1)}, mean CR ${f2(d.cr_mean, 2)}\non designed side: meaning ${pct(d.valid_M)}, simplicity ${pct(d.valid_S)}` + (d.rej != null ? `\nvalidator rejected ${pct(d.rej)} of candidates` : "") }),
        Plot.text(cells, { x: "L", y: "S", fy: "M", text: (d) => ms.fmt(d[s8.measure]), fill: (d) => ink(d[s8.measure]), fontSize: 13, fontWeight: 600 }),
      ],
    }), dataView(cells, [{ key: "M", label: "Meaning" }, { key: "S", label: "Simplicity" }, { key: "L", label: "Length" }, { key: "n", label: "n", num: true },
      { key: "M_mean", label: "mean M", num: true, fmt: (v) => f2(v, 1) }, { key: "S_mean", label: "mean S", num: true, fmt: (v) => sg(v, 1) },
      { key: "valid_M", label: "valid M", num: true, fmt: pct }, { key: "valid_S", label: "valid S", num: true, fmt: pct }, { key: "rej", label: "rejected", num: true, fmt: pct }]));
    $("cap-f8").textContent = `One annotator, ≈ 10 items per cell. ${ms.label}. ` + (ordinary ? `For reference, the ordinary LLM simplifications (one per source, n = ${ordinary.n}) average M ${f2(ordinary.M_mean, 1)} and S ${sg(ordinary.S_mean, 1)}.` : "");
  }
  figure(renderF8);

  // ---------------------------------------------------------------- Figure 9: natural vs contrast
  figure(() => {
    groupLegend("leg-f9", [{ label: "mean over natural benchmarks", color: T.muted, kind: "ring" }, ...judgeLegend()]);
    const mb = E2.metric_behaviour.filter((r) => !String(r.metric).startsWith("llm_"));
    const PM = "Correlation with human meaning", PS = "Correlation with human simplicity";
    const long = [];
    for (const r of mb) {
      long.push({ name: mName(r.metric), g: groupOf(r.metric), panel: PM, nat: r.r_M_natural, con: r.r_M, lo: r.r_M_lo, hi: r.r_M_hi });
      long.push({ name: mName(r.metric), g: groupOf(r.metric), panel: PS, nat: r.r_S_natural, con: r.r_S_contrast, lo: r.r_S_lo, hi: r.r_S_hi });
    }
    const cmp = E3.compare_all.filter((r) => r.is_judge);
    const jnat = (dim, meas) => mean(cmp.filter((r) => r.dim === dim && r.measure === meas && r.data !== "contrast_pilot").map((r) => r.r));
    const jcon = (dim, meas) => (cmp.find((r) => r.dim === dim && r.measure === meas && r.data === "contrast_pilot") || {}).r;
    for (const j of JUDGES) {
      const J = `${j.name} judge`;
      long.push({ name: J, g: "llm", key: j.key, panel: PM, nat: jnat("M", jcol(j.key, "M")), con: jcon("M", jcol(j.key, "M")) });
      long.push({ name: J, g: "llm", key: j.key, panel: PS, nat: jnat("S", jcol(j.key, "S")), con: jcon("S", jcol(j.key, "S")) });
    }
    const order = [...JUDGES.map((j) => `${j.name} judge`), ...metricOrder(mb.map((r) => r.metric)).map(mName)];
    const node = $("c-f9"); const width = widthOf(node);
    const narrow = width < 560;
    const fk = narrow ? "fy" : "fx";
    const col = (d) => (d.g === "llm" ? T.ink : gColor(d.g));
    put("c-f9", plot({
      width, height: 23 * order.length * (narrow ? 2 : 1) + 70, marginLeft: 136, marginRight: 12,
      [fk]: { domain: [PM, PS], label: null, ...(narrow ? { axis: null } : {}) },
      marginTop: narrow ? 26 : undefined,
      x: { domain: [-0.4, 1], grid: true, label: null, tickFormat: (x) => f2(x, 1) },
      y: { domain: order, label: null },
      marks: [
        Plot.ruleX([0], { stroke: T.axis }),
        narrow ? Plot.text([PM, PS], { fy: (d) => d, text: (d) => d, frameAnchor: "top-left", dy: -18, fill: T.ink2, fontWeight: 600 }) : null,
        Plot.ruleY(long, { y: "name", x1: "nat", x2: "con", [fk]: "panel", stroke: T.grid, strokeWidth: 2 }),
        Plot.dot(long, { x: "nat", y: "name", [fk]: "panel", r: 4.5, stroke: T.muted, strokeWidth: 1.5, fill: T.surface }),
        Plot.dot(long.filter((d) => d.g !== "llm"), { x: "con", y: "name", [fk]: "panel", r: 5.5, fill: col, stroke: T.surface, strokeWidth: 2, tip: true,
          title: (d) => `${d.name}: ${d.panel.toLowerCase()}\nnatural benchmarks (mean) ${f2(d.nat)} → contrast set ${f2(d.con)}` + (d.lo != null ? ` ${ci(d.lo, d.hi)}` : "") }),
        ...JUDGES.map((j) => Plot.dot(long.filter((d) => d.key === j.key), { x: "con", y: "name", [fk]: "panel", r: 7, symbol: jSym(j.key), fill: T.ink, stroke: T.surface, strokeWidth: 2, tip: true,
          title: (d) => `${d.name}: ${d.panel.toLowerCase()}\nnatural benchmarks (mean) ${f2(d.nat)} → contrast set ${f2(d.con)}` })),
      ],
    }), dataView(long, [{ key: "name", label: "Measure" }, { key: "panel", label: "" }, { key: "nat", label: "natural (mean)", num: true, fmt: f2 }, { key: "con", label: "contrast", num: true, fmt: f2 }]));
  });

  // ---------------------------------------------------------------- Figure 10: judge vs metrics
  const s10 = { data: "contrast_pilot", dim: "M", judge: JUDGES[0].key };
  (function () {
    const datas = [...new Set(E3.compare_summary.map((r) => r.data))];
    const opts = [["contrast_pilot", "Contrast set (pilot)"], ...datas.filter((d) => d !== "contrast_pilot").map((d) => [d, bName(d)])];
    seg($("ctl-f10"), "Judge", JUDGES.map((j) => [j.key, j.name]), s10.judge, (v) => { s10.judge = v; renderF10(); });
    select($("ctl-f10"), "Data", opts, s10.data, (v) => { s10.data = v; renderF10(); });
    seg($("ctl-f10"), "Human rating", [["M", "Meaning"], ["S", "Simplicity"]], s10.dim, (v) => { s10.dim = v; renderF10(); });
  })();
  function renderF10() {
    const J = JNAME[s10.judge];
    groupLegend("leg-f10", [{ label: `${J} judge`, color: T.ink, kind: jSym(s10.judge) }]);
    const rows = E3.compare_all.filter((r) => r.judge === s10.judge && r.data === s10.data && r.dim === s10.dim).map((r) => ({
      ...r, name: (r.sign < 0 ? "−" : "") + mName(r.measure), g: r.is_judge ? "llm" : groupOf(r.measure),
      verdict: r.is_judge ? "judge" : r.delta_lo > 0 ? "better" : r.delta_hi < 0 ? "worse" : "tie",
    })).sort(by("r_oriented", -1));
    const node = $("c-f10"); const width = Math.min(widthOf(node, 760), 760);
    const metr = rows.filter((r) => !r.is_judge), jr = rows.filter((r) => r.is_judge);
    const tip = (d) => d.is_judge ? `${J} judge\nr = ${f2(d.r)} (rank ${d.rank} of ${rows.length})`
      : `${d.name}\nr = ${f2(d.r_oriented)} (rank ${d.rank})\njudge − metric = ${sg(d.delta)} ${ci(d.delta_lo, d.delta_hi)}\n` +
        (d.verdict === "better" ? "judge significantly better" : d.verdict === "worse" ? "judge significantly worse" : "not distinguishable");
    put("c-f10", plot({
      width, height: 22 * rows.length + 60, marginLeft: 132, marginRight: 30,
      x: { domain: [Math.min(0, d3.min(rows, (d) => d.r_oriented) - 0.05), 1], label: `r with human ${s10.dim === "M" ? "meaning" : "simplicity"} →`, grid: true, tickFormat: (x) => f2(x, 1) },
      y: { domain: rows.map((d) => d.name), label: null },
      marks: [
        Plot.ruleX([0], { stroke: T.axis }),
        Plot.ruleY(rows, { y: "name", x1: 0, x2: "r_oriented", stroke: T.grid, strokeWidth: 1 }),
        Plot.dot(metr.filter((d) => d.verdict === "better"), { x: "r_oriented", y: "name", r: 5.5, fill: (d) => gColor(d.g), stroke: T.surface, strokeWidth: 2, tip: true, title: tip }),
        Plot.dot(metr.filter((d) => d.verdict === "tie"), { x: "r_oriented", y: "name", r: 5, stroke: (d) => gColor(d.g), strokeWidth: 2, fill: T.surface, tip: true, title: tip }),
        Plot.dot(metr.filter((d) => d.verdict === "worse"), { x: "r_oriented", y: "name", r: 6, symbol: "square", fill: (d) => gColor(d.g), stroke: T.surface, strokeWidth: 2, tip: true, title: tip }),
        Plot.dot(jr, { x: "r_oriented", y: "name", r: 8, symbol: jSym(s10.judge), fill: T.ink, stroke: T.surface, strokeWidth: 2, tip: true, title: tip }),
        Plot.text(jr, { x: "r_oriented", y: "name", text: (d) => f2(d.r_oriented), dx: 12, textAnchor: "start", fill: T.ink, fontWeight: 700 }),
      ],
    }));
    // summary table: both judges against the best metric, every data set
    const order = ["contrast_pilot", ...benches];
    const keys = [...new Set(E3.compare_summary.map((r) => `${r.data}|${r.dim}`))];
    const S = keys.map((k) => {
      const [data, dim] = k.split("|");
      const row = { data, dim, dname: bName(data), _hl: data === s10.data && dim === s10.dim };
      for (const j of JUDGES) {
        const r = E3.compare_summary.find((x) => x.judge === j.key && x.data === data && x.dim === dim);
        if (!r) continue;
        row.best_metric = r.best_metric; row.r_best = r.r_best; row[j.key] = r;
      }
      return row;
    }).sort((a, b) => order.indexOf(a.data) - order.indexOf(b.data) || a.dim.localeCompare(b.dim));
    const cell = (k) => (v, row) => {
      const r = row[k]; if (!r) return "–";
      const cls = r.delta_best_lo > 0 ? "pass" : r.delta_best_hi < 0 ? "fail" : "info";
      return el("span", {}, document.createTextNode(`${f2(r.r_judge)} (${r.rank}) `),
        el("span", { class: `badge ${cls}`, text: sg(r.delta_best), title: `judge − best metric ${ci(r.delta_best_lo, r.delta_best_hi)}` }));
    };
    $("t-f10").replaceChildren(table(S, [
      { key: "dname", label: "Data" }, { key: "dim", label: "Rating", fmt: (v) => (v === "M" ? "meaning" : "simplicity") },
      { key: "best_metric", label: "best metric", fmt: (v) => (v.startsWith("-") ? "−" + mName(v.slice(1)) : mName(v)) },
      { key: "r_best", label: "its r", num: true, fmt: f2 },
      ...JUDGES.map((j) => ({ key: `_${j.key}`, label: j.name, num: true, fmt: cell(j.key) })),
    ]));
    $("t-f10").append(el("p", { class: "note", text: "Per judge: its r (rank among all measures) and judge − best metric; green = judge significantly better, red = significantly worse, grey = not distinguishable (hover for the 95% CI)." }));
  }
  function badgeText(cls, text) { return el("span", { class: `badge ${cls}`, text }); }
  figure(renderF10);

  // ---------------------------------------------------------------- Figure 13: two judges, two ways of scoring
  const s12 = { dim: "S" };
  seg($("ctl-f12"), "Human rating", [["M", "Meaning"], ["S", "Simplicity"]], s12.dim, (v) => { s12.dim = v; renderF12(); });
  function renderF12() {
    const [A, B] = JUDGES;
    const SER = [
      { id: "a_exp", label: `${A.name}, expected score`, color: T.ink, symbol: jSym(A.key), fill: true },
      { id: "a_dig", label: `${A.name}, answered digit only`, color: T.ink, symbol: jSym(A.key), fill: false },
      { id: "b_dig", label: `${B.name}, answered digit (= its expected score)`, color: T.ink, symbol: jSym(B.key), fill: true },
    ];
    legend("leg-f12", SER.map((s) => ({ label: s.label, color: s.color, kind: s.symbol, hollow: !s.fill })));
    const res = E3.resolution.filter((r) => r.dim === s12.dim);
    const rows = [];
    for (const b of benches) {
      const a = res.find((r) => r.judge === A.key && r.data === b), g = res.find((r) => r.judge === B.key && r.data === b);
      const pr = E3.judge_pair.find((r) => r.data === b && r.dim === s12.dim);
      if (!a || !g) continue;
      rows.push({ bench: b, name: bName(b), a_exp: a.r_expected, a_dig: a.r_digit, b_dig: g.r_expected, a_k: a.distinct_scores, b_k: g.distinct_scores, pr });
    }
    rows.sort(by("a_exp", -1));
    const avg = { name: "Mean of the nine", a_exp: mean(rows.map((r) => r.a_exp)), a_dig: mean(rows.map((r) => r.a_dig)), b_dig: mean(rows.map((r) => r.b_dig)) };
    const all = [avg, ...rows];
    const pts = all.flatMap((r) => SER.map((s) => ({ ...s, name: r.name, x: r[s.id], row: r })));
    const node = $("c-f12"); const width = Math.min(widthOf(node, 720), 720);
    const tip = (d) => `${d.label} on ${d.name}\nr = ${f2(d.x)}` + (d.row.pr && d.id === "b_dig" ? `\n${B.name} − ${A.name} (expected) = ${sg(d.row.pr.delta)} ${ci(d.row.pr.lo, d.row.pr.hi)}` : "") +
      (d.row.a_k && d.id !== "b_dig" ? `\n${A.name}: ${d.row.a_k} distinct expected scores` : d.row.b_k ? `\n${B.name}: ${d.row.b_k} distinct scores` : "");
    put("c-f12", plot({
      width, height: 34 * all.length + 50, marginLeft: Math.min(170, width * 0.34), marginRight: 16,
      x: { domain: [0.2, 1], label: `r with human ${s12.dim === "M" ? "meaning" : "simplicity"} →`, grid: true, tickFormat: (x) => f2(x, 1) },
      y: { domain: all.map((r) => r.name), label: null },
      marks: [
        Plot.ruleY(all, { y: "name", x1: (r) => Math.min(r.a_exp, r.a_dig, r.b_dig), x2: (r) => Math.max(r.a_exp, r.a_dig, r.b_dig), stroke: T.grid, strokeWidth: 2 }),
        ...SER.map((s, i) => Plot.dot(pts.filter((p) => p.id === s.id), { x: "x", y: "name", dy: (i - 1) * 7, r: s.symbol === "triangle" ? 6.5 : 6, symbol: s.symbol,
          fill: s.fill ? s.color : T.surface, stroke: s.fill ? T.surface : s.color, strokeWidth: s.fill ? 1.5 : 2, tip: true, title: tip })),
      ],
    }), dataView(all.map((r) => ({ name: r.name, a_exp: r.a_exp, a_dig: r.a_dig, b_dig: r.b_dig, d: r.pr ? r.pr.delta : null, lo: r.pr ? r.pr.lo : null, hi: r.pr ? r.pr.hi : null })), [
      { key: "name", label: "Benchmark" }, { key: "a_exp", label: `${A.name} expected`, num: true, fmt: f2 }, { key: "a_dig", label: `${A.name} digit`, num: true, fmt: f2 },
      { key: "b_dig", label: B.name, num: true, fmt: f2 }, { key: "d", label: `${B.name} − ${A.name} [95% CI]`, num: true, fmt: (v, r) => (v == null ? "–" : `${sg(v)} ${ci(r.lo, r.hi)}`) }]));
    const pc = E3.judge_pair.find((r) => r.data === "contrast_pilot" && r.dim === s12.dim);
    $("cap-f12").textContent = `Mean over the nine benchmarks: ${A.name} ${f2(avg.a_exp)} with its expected score, ${f2(avg.a_dig)} with the answered digit alone; ${B.name} ${f2(avg.b_dig)}.` +
      (pc ? ` Contrast pilot: ${A.name} ${f2(pc.r_a)}, ${B.name} ${f2(pc.r_b)} (difference ${sg(pc.delta)} ${ci(pc.lo, pc.hi)}).` : "");
  }
  figure(renderF12);

  // ---------------------------------------------------------------- Figure 11: H7 length bias
  figure(() => {
    const DES = "contrast_design";
    const des = (m) => E3.h7_design.filter((r) => r.measure === m).map((r) => ({ ...r, data: DES }));
    const SER = [
      ...JUDGES.map((j) => ({ key: j.key, label: `${j.name} judge`, color: T.ink, symbol: jSym(j.key),
        rows: [...E3.h7.filter((r) => r.judge === j.key), ...des(jcol(j.key, "S"))] })),
      { key: "fkgl", label: "FKGL gain", color: T.s3, symbol: "circle", rows: [...E3.h7_reference.filter((r) => r.judge === "fkgl"), ...des("fkgl")] },
      { key: "simple_l", label: "SIMPLE-large", color: T.s2, symbol: "circle", rows: [...E3.h7_reference.filter((r) => r.judge === "simple_l"), ...des("simple_l")] },
      { key: "human", label: "Human annotator (design view only)", color: T.ink2, symbol: "square", rows: des("S") },
    ];
    SER.forEach((s, i) => (s.dy = Math.round((i - (SER.length - 1) / 2) * 6)));
    legend("leg-f11", SER.map((s) => ({ label: s.label, color: s.color, kind: s.symbol === "circle" ? "" : s.symbol })));
    const J0 = JUDGES[0].key;
    const nat = [...E3.h7].filter((r) => r.judge === J0 && r.data !== "contrast_pilot").sort(by("partial_r", 1)).map((r) => r.data);
    const datas = [DES, "contrast_pilot", ...nat];
    const lab = (d) => (d === DES ? "Contrast pilot, given the design" : d === "contrast_pilot" ? "Contrast pilot, given the ratings" : bName(d));
    const node = $("c-f11"); const width = Math.min(widthOf(node, 760), 760);
    const rows = SER.flatMap((s) => s.rows.map((r) => ({ ...r, series: s.label, color: s.color, symbol: s.symbol, dy: s.dy, name: lab(r.data) })));
    const marks = [
      Plot.rectX([0], { x1: -0.15, x2: 0.15, fill: T.wash }),
      Plot.ruleX([0], { stroke: T.axis }),
    ];
    for (const s of SER) {
      const rr = rows.filter((r) => r.series === s.label);
      marks.push(Plot.ruleY(rr, { y: "name", x1: "ci_lo", x2: "ci_hi", stroke: s.color, strokeWidth: 1.5, dy: s.dy, strokeOpacity: 0.7 }));
      marks.push(Plot.dot(rr, { x: "partial_r", y: "name", dy: s.dy, r: s.symbol === "circle" ? 4.5 : 6, symbol: s.symbol, fill: s.color, stroke: T.surface, strokeWidth: 1.5, tip: true,
        title: (d) => `${d.series} on ${d.name}\npartial r = ${f2(d.partial_r)} ${ci(d.ci_lo, d.ci_hi)}\n` + (d.r_raw != null ? `raw r with length ${f2(d.r_raw)}, ` : "") + `n = ${d.n.toLocaleString("en-US")}` }));
    }
    put("c-f11", plot({
      width, height: 46 * datas.length + 50, marginLeft: Math.min(200, width * 0.36), marginRight: 16,
      x: { domain: [-0.75, Math.min(1, Math.max(0.45, d3.max(rows, (d) => d.ci_hi) + 0.03))], label: width < 560 ? "partial r with length →" : "partial r(simplicity score, length | meaning, simplicity) →", grid: true, tickFormat: (x) => sg(x, 1) },
      y: { domain: datas.map(lab), label: null },
      marks,
    }), dataView(rows, [{ key: "series", label: "Measure" }, { key: "name", label: "Data" }, { key: "partial_r", label: "partial r", num: true, fmt: f2 },
      { key: "ci_lo", label: "95% CI", num: true, fmt: (v, r) => ci(r.ci_lo, r.ci_hi) }, { key: "n", label: "n", num: true }]));
  });

  // ---------------------------------------------------------------- Figures 15-16: prompt ablation (exploratory)
  const PA = E3.prompts;
  if (PA) {
    const PR = PA.prompts;                                                 // j1 first
    const PLABEL = { j1: "j1 (main prompt)", bare: "bare", reversed: "reversed", reader: "reader", explain: "explain" };
    const pColor = (p) => ({ j1: T.ink, bare: T.s1, reversed: T.s2, reader: T.s3, explain: T.plan }[p] || T.ink);
    const dimWord = (d) => (d === "M" ? "meaning" : "simplicity");
    // narrow screens: row labels above the rows instead of in a left margin (long benchmark names would be cut)
    const rowLayout = (width, names, rowH, wideMargin, labelDy) => {
      const narrow = width < 520;
      return {
        narrow, height: (narrow ? rowH + 16 : rowH) * names.length + 50, marginLeft: narrow ? 8 : wideMargin,
        y: { domain: names, label: null, axis: narrow ? null : "left" },
        marks: narrow ? [Plot.text(names, { y: (d) => d, text: (d) => d, frameAnchor: "left", textAnchor: "start", dy: labelDy, fill: T.ink2, fontSize: 11 })] : [],
      };
    };
    const s15 = { judge: JUDGES[0].key, dim: "S" };
    seg($("ctl-f15"), "Judge", JUDGES.map((j) => [j.key, j.name]), s15.judge, (v) => { s15.judge = v; renderF15(); });
    seg($("ctl-f15"), "Human rating", [["M", "Meaning"], ["S", "Simplicity"]], s15.dim, (v) => { s15.dim = v; renderF15(); });
    const renderF15 = () => {
      legend("leg-f15", [...PR.map((p) => ({ label: PLABEL[p], color: pColor(p) })),
        { label: "ring: significantly different from j1", color: T.ink2, kind: "ring" },
        { label: "best non-judge metric", color: T.muted, kind: "tick" }]);
      const V = PA.validity.filter((r) => r.judge === s15.judge && r.dim === s15.dim);
      const VS = PA.vs_metrics.filter((r) => r.judge === s15.judge && r.dim === s15.dim);
      const datas = [...new Set(V.map((r) => r.data))];
      const nat = datas.filter((d) => !d.startsWith("contrast"));
      const at = (rows, d, p) => rows.find((r) => r.data === d && r.prompt === p);
      nat.sort((a, b) => (at(V, b, "j1") || {}).r - (at(V, a, "j1") || {}).r);
      const MEAN = "__mean";
      const lab = (d) => (d === MEAN ? "Mean of the nine" : bName(d));
      const order = [MEAN, ...nat, ...datas.filter((d) => d.startsWith("contrast"))];
      const pts = [];
      for (const d of order) for (const [i, p] of PR.entries()) {
        if (d === MEAN) {
          const vv = VS.filter((r) => r.prompt === p && nat.includes(r.data));
          pts.push({ data: d, name: lab(d), prompt: p, i, mean: true, r: mean(V.filter((r) => r.prompt === p && nat.includes(r.data)).map((r) => r.r)),
            worse: vv.filter((r) => r.verdict === "worse").length, better: vv.filter((r) => r.verdict === "better").length, sig: false });
        } else {
          const v = at(V, d, p);
          if (v) pts.push({ ...v, name: lab(d), i, sig: p !== "j1" && (v.delta_lo > 0 || v.delta_hi < 0), vs: at(VS, d, p) || {} });
        }
      }
      const best = order.map((d) => {
        if (d === MEAN) return { name: lab(d), r_best: mean(nat.map((x) => (at(VS, x, "j1") || {}).r_best).filter((x) => x != null)), mean: true };
        const w = at(VS, d, "j1") || {};
        return { name: lab(d), r_best: w.r_best, metric: w.best_metric };
      }).filter((b) => b.r_best != null);
      const span = order.map((d) => { const xs = pts.filter((q) => q.data === d).map((q) => q.r); return { name: lab(d), lo: d3.min(xs), hi: d3.max(xs) }; });
      const node = $("c-f15"); const width = Math.min(widthOf(node, 760), 760);
      const dyOf = (i) => (i - (PR.length - 1) / 2) * 6;
      const tip = (q) => q.mean
        ? `${PLABEL[q.prompt]}: mean r over the nine = ${f2(q.r)}\nagainst the best metric: worse on ${q.worse}, better on ${q.better} of 9`
        : `${PLABEL[q.prompt]} on ${q.name}\nr = ${f2(q.r)} ${ci(q.r_lo, q.r_hi)}, n = ${q.n}` +
          (q.prompt !== "j1" ? `\n− j1: ${sg(q.delta_vs_first)} ${ci(q.delta_lo, q.delta_hi)}` : "") +
          (q.vs.best_metric ? `\nagainst ${mName(q.vs.best_metric)} (${f2(q.vs.r_best)}): ${q.vs.verdict}` : "");
      const lo = Math.min(0, Math.floor((d3.min(pts, (q) => q.r) - 0.05) * 10) / 10);
      const RL = rowLayout(width, order.map(lab), 40, Math.min(170, width * 0.34), -22);
      const marks = [
        ...RL.marks,
        Plot.ruleX([0], { stroke: T.axis }),
        Plot.ruleY(span, { y: "name", x1: "lo", x2: "hi", stroke: T.grid, strokeWidth: 2 }),
        Plot.tickX(best, { x: "r_best", y: "name", stroke: T.muted, strokeWidth: 2, tip: true,
          title: (b) => b.mean ? `best metric per benchmark, mean of the nine: ${f2(b.r_best)}` : `best non-judge metric: ${mName(b.metric)}, r = ${f2(b.r_best)}` }),
      ];
      for (const [i, p] of PR.entries()) {
        const mine = pts.filter((q) => q.prompt === p);
        const rr = p === "j1" ? 6.5 : 5;
        marks.push(Plot.dot(mine.filter((q) => !q.sig), { x: "r", y: "name", dy: dyOf(i), r: rr, fill: pColor(p), stroke: T.surface, strokeWidth: 1.5, tip: true, title: tip }));
        marks.push(Plot.dot(mine.filter((q) => q.sig), { x: "r", y: "name", dy: dyOf(i), r: rr - 0.5, fill: T.surface, stroke: pColor(p), strokeWidth: 2, tip: true, title: tip }));
      }
      put("c-f15", plot({
        width, height: RL.height, marginLeft: RL.marginLeft, marginRight: 16,
        x: { domain: [lo, 1], label: `r with human ${dimWord(s15.dim)} →`, grid: true, tickFormat: (x) => f2(x, 1) },
        y: RL.y,
        marks,
      }), dataView(pts.filter((q) => !q.mean), [
        { key: "name", label: "Data" }, { key: "prompt", label: "Prompt" }, { key: "r", label: "r [95% CI]", num: true, fmt: (v, q) => `${f2(v)} ${ci(q.r_lo, q.r_hi)}` },
        { key: "delta_vs_first", label: "− j1 [95% CI]", num: true, fmt: (v, q) => (q.prompt === "j1" ? "–" : `${sg(v)} ${ci(q.delta_lo, q.delta_hi)}`) },
        { key: "vs", label: "vs best metric", fmt: (v) => (v && v.verdict ? `${v.verdict} (${mName(v.best_metric)} ${f2(v.r_best)})` : "–") },
        { key: "n", label: "n", num: true }]));
      const m = Object.fromEntries(PR.map((p) => [p, pts.find((q) => q.mean && q.prompt === p)]));
      $("cap-f15").textContent = `${JNAME[s15.judge]}, ${dimWord(s15.dim)}: mean r over the nine benchmarks ` +
        PR.map((p) => `${p} ${f2(m[p].r)}`).join(", ") + `. Below the best metric on ` + PR.map((p) => `${m[p].worse}`).join(" / ") +
        ` of the nine (same order).`;
    };
    figure(renderF15);

    figure(() => {
      const A = PA.agreement;
      const rows = [];
      const add = (name, sel) => {
        for (const dim of ["M", "S"]) {
          const x = sel.filter((r) => r.dim === dim);
          const per = d3.rollups(x, (v) => mean(v.map((r) => r.pearson)), (r) => r.data).map((e) => ({ data: e[0], r: e[1] }));
          if (!per.length) continue;
          rows.push({ name, dim, r: mean(x.map((r) => r.pearson)), lo: d3.min(per, (e) => e.r), hi: d3.max(per, (e) => e.r),
            worst: per.reduce((a, b) => (b.r < a.r ? b : a)).data, nData: per.length, nPairs: Math.round(x.length / per.length) });
        }
      };
      const own = (j, noBare) => A.filter((r) => r.judge === j && (!noBare || (r.a !== "bare" && r.b !== "bare")));
      for (const j of JUDGES) add(`${JSHORT[j.key]}: two prompts`, own(j.key, false));
      for (const j of JUDGES) add(`${JSHORT[j.key]}: two prompts, no bare`, own(j.key, true));
      add("Two judges: j1", A.filter((r) => r.judge.includes(" vs ") && r.a === "j1"));
      add("Two judges: same prompt", A.filter((r) => r.judge.includes(" vs ")));
      const SER = [{ dim: "M", label: "Meaning", hollow: true, dy: -5 }, { dim: "S", label: "Simplicity", hollow: false, dy: 5 }];
      legend("leg-f16", [...SER.map((s) => ({ label: s.label, color: T.ink, hollow: s.hollow })),
        { label: "range over the ten data sets", color: T.ink2, kind: "line" }]);
      const names = [...new Set(rows.map((r) => r.name))];
      const node = $("c-f16"); const width = Math.min(widthOf(node, 720), 720);
      const tip = (r) => `${r.name}, ${r.dim === "M" ? "meaning" : "simplicity"}\nmean r = ${f2(r.r)} (${r.nPairs} pair${r.nPairs > 1 ? "s" : ""} x ${r.nData} data sets)\n` +
        `per data set ${f2(r.lo)} to ${f2(r.hi)} (lowest: ${bName(r.worst)})`;
      const RL = rowLayout(width, names, 44, Math.min(200, width * 0.44), -16);
      const marks = [...RL.marks, Plot.ruleX([0], { stroke: T.axis })];
      for (const s of SER) {
        const rr = rows.filter((r) => r.dim === s.dim);
        marks.push(Plot.ruleY(rr, { y: "name", x1: "lo", x2: "hi", dy: s.dy, stroke: T.ink2, strokeOpacity: 0.55, strokeWidth: 1.5 }));
        marks.push(Plot.dot(rr, { x: "r", y: "name", dy: s.dy, r: 5.5, fill: s.hollow ? T.surface : T.ink, stroke: s.hollow ? T.ink : T.surface,
          strokeWidth: s.hollow ? 2 : 1.5, tip: true, title: tip }));
      }
      put("c-f16", plot({
        width, height: RL.height, marginLeft: RL.marginLeft, marginRight: 16,
        x: { domain: [Math.min(-0.1, d3.min(rows, (r) => r.lo) - 0.02), 1], label: "agreement (Pearson r) →", grid: true, tickFormat: (x) => f2(x, 1) },
        y: RL.y,
        marks,
      }), dataView(rows, [{ key: "name", label: "Comparison" }, { key: "dim", label: "Rating", fmt: (v) => (v === "M" ? "Meaning" : "Simplicity") },
        { key: "r", label: "mean r", num: true, fmt: f2 }, { key: "lo", label: "range over data sets", num: true, fmt: (v, r) => `${f2(r.lo)} to ${f2(r.hi)}` }]));
      const it = (j, set) => PA.items.find((r) => r.judge === j && r.dim === "S" && r.prompts === set) || {};
      $("cap-f16").textContent = "Item level, simplicity: the same judge rates an item simpler than the original under one prompt and harder under " +
        "another (expected score ≥ +0.5 and ≤ −0.5) for " + JUDGES.map((j) => `${pct(it(j.key, "all five").flip_share)} (${j.name})`).join(" and ") +
        " of the items; " + JUDGES.map((j) => pct(it(j.key, "without bare").flip_share)).join(" and ") + " without bare; " +
        JUDGES.map((j) => pct(it(j.key, "j1 and reversed").flip_share)).join(" and ") + " between j1 and reversed alone.";
    });
  }

  // ---------------------------------------------------------------- fingerprint calculator (§6), three factors
  (function () {
    const ctl = $("ctl-fcalc"), out = $("c-fcalc");
    if (!ctl || !out) return;
    const st = { rM: 0.75, rS: 0.56, rL: 0.43, rMS: 0.74, rML: 0.45, rSL: 0.08 };
    const box = {};
    let note = "";
    const clamp = (v) => Math.max(-0.99, Math.min(0.99, v));
    const num = (key, label, grp) => {
      const i = el("input", { type: "number", min: "-0.99", max: "0.99", step: "0.01", value: st[key].toFixed(2), class: "num-in", "aria-label": label });
      i.addEventListener("input", () => { const v = parseFloat(i.value); if (Number.isFinite(v)) { st[key] = clamp(v); note = ""; render(); } });
      box[key] = i;
      grp.append(el("label", {}, document.createTextNode(label), i));
    };
    const g1 = el("div", { class: "calc-row" }, el("span", { class: "calc-head", text: "The metric" }));
    const g2 = el("div", { class: "calc-row" }, el("span", { class: "calc-head", text: "The benchmark" }));
    const g3 = el("div", { class: "calc-row" });
    ctl.append(g1, g2, g3);
    num("rM", "r(X, M)", g1); num("rS", "r(X, S)", g1); num("rL", "r(X, L)", g1);
    num("rMS", "r(M, S)", g2); num("rML", "r(M, L)", g2); num("rSL", "r(S, L)", g2);
    const pick = { metric: "", bench: "" };
    const set = (k, v) => { st[k] = v; box[k].value = v.toFixed(2); };
    const load = () => {
      if (!pick.bench) return;
      const b = BENCH[pick.bench];
      set("rMS", b.r_MS); set("rML", b.r_ML); set("rSL", b.r_SL);
      if (!pick.metric) { note = `Loaded the correlations of ${bName(pick.bench)}.`; render(); return; }
      const r = fpGet(pick.metric, pick.bench);
      if (!r) { note = `${mName(pick.metric)} has no scores on ${bName(pick.bench)}.`; render(); return; }
      set("rM", r.r_M); set("rS", r.r_S); set("rL", r.r_L);
      note = `Loaded: ${mName(pick.metric)} on ${bName(pick.bench)} (n = ${Number(r.n).toLocaleString("en-US")}).`;
      render();
    };
    select(g3, "Load metric", [["", "choose…"], ...allMetrics.map((m) => [m, mName(m)])], "", (v) => { pick.metric = v; load(); });
    select(g3, "on", [["", "choose…"], ...benchOptions], "", (v) => { pick.bench = v; load(); });
    const T0 = 0.15;
    const PROFILE = {
      "1,0": "Meaning only: rewards keeping the content, whatever the difficulty.",
      "0,1": "Simplicity only: rewards easier text, whatever happened to the content.",
      "1,1": "Both: rewards a good simplification, simpler and faithful.",
      "-1,1": "Simpler by dropping content: rewards outputs that got simpler by losing information.",
      "1,-1": "Copies the source: rewards staying close to the source, faithful but no simpler.",
      "0,0": "Neither βM nor βS reaches 0.15.",
      "-1,0": "Outside the five profiles: rewards losing meaning.",
      "0,-1": "Outside the five profiles: rewards harder text.",
      "-1,-1": "Outside the five profiles: rewards losing meaning and harder text.",
    };
    const sgn = (b) => (b >= T0 ? 1 : b <= -T0 ? -1 : 0);
    function render() {
      const S = [[1, st.rMS, st.rML], [st.rMS, 1, st.rSL], [st.rML, st.rSL, 1]], c = [st.rM, st.rS, st.rL];
      const det = S[0][0] * (S[1][1] * S[2][2] - S[1][2] * S[2][1]) - S[0][1] * (S[1][0] * S[2][2] - S[1][2] * S[2][0]) + S[0][2] * (S[1][0] * S[2][1] - S[1][1] * S[2][0]);
      const kids = [];
      if (note) kids.push(el("p", { class: "note", text: note }));
      const beta = det > 1e-9 ? solve(S, c) : null;
      if (!beta) {
        kids.push(el("p", { class: "calc-warn", text: "The benchmark's three correlations cannot occur together (their correlation matrix is not positive definite), so no fingerprint exists." }));
        out.replaceChildren(...kids); return;
      }
      const [bM, bS, bL] = beta, R2 = dot(beta, c), feasible = R2 <= 1 + 1e-9, R = Math.sqrt(Math.max(0, R2));
      const two = (() => { const d = 1 - st.rMS ** 2; return [(st.rM - st.rMS * st.rS) / d, (st.rS - st.rMS * st.rM) / d]; })();
      const len = sgn(bL) === 1 ? " It also rewards longer outputs (βL ≥ 0.15)." : sgn(bL) === -1 ? " It also rewards shorter outputs (βL ≤ −0.15)." : "";
      const prof = !feasible ? "–" : R < 0.2 ? "Not aligned (R < 0.20): the metric barely relates to the three factors, so the direction of its fingerprint means little."
        : PROFILE[`${sgn(bM)},${sgn(bS)}`] + len;
      const row = (k, v, sub) => [el("dt", { text: k }), el("dd", {}, el("span", { class: "v", text: v }), sub ? el("span", { class: "sub", text: sub }) : null)];
      kids.push(el("dl", { class: "calc-grid" },
        ...row("Weight on meaning, β_M", f2(bM)),
        ...row("Weight on simplicity, β_S", f2(bS)),
        ...row("Weight on length, β_L", f2(bL), "β = Σ⁻¹c, Σ = the benchmark's 3 × 3 correlation matrix"),
        ...row("Alignment, R", feasible ? f2(R) : "–", feasible ? `R² = β_M r_M + β_S r_S + β_L r_L = ${f2(R2)}` : ""),
        ...row("Profile", prof),
        ...row("r(X, S) split", `${f2(st.rS)} = ${f2(bS)} direct ${sg(st.rMS * bM)} through meaning ${sg(st.rSL * bL)} through length`),
        ...row("r(X, M) split", `${f2(st.rM)} = ${f2(bM)} direct ${sg(st.rMS * bS)} through simplicity ${sg(st.rML * bL)} through length`),
        ...row("Without length", `β_M = ${f2(two[0])}, β_S = ${f2(two[1])}`, "the two-factor fingerprint, for comparison")));
      if (!feasible) kids.unshift(el("p", { class: "calc-warn", text: `These correlations cannot occur together: R² = ${f2(R2)} > 1, so the correlation matrix of X, M, S and L is not positive semi-definite.` }));
      out.replaceChildren(...kids);
    }
    render();
  })();

  // ---------------------------------------------------------------- appendix: pre-registered checks
  function checksTable() {
    const groups = [
      ["Experiment 1 (natural benchmarks, final)", E1.checks],
      ["H5 contrast-set validity (pilot, one annotator: exploratory)", E2.h5],
      ["H6 metric behaviour on the contrast set (pilot: exploratory)", E2.h6],
      ["H7 LLM-judge length bias", E3.h7_check],
    ];
    const out = [];
    for (const [title, cs] of groups) {
      out.push(el("h4", { text: title }));
      out.push(table(cs.map((c) => ({ ...c, value: JUDGES.reduce((v, j) => v.split(j.key).join(j.name), c.value) })), [
        { key: "hyp", label: "" }, { key: "name", label: "Check" }, { key: "value", label: "Value" }, { key: "criterion", label: "Criterion" },
        { key: "status", label: "Status", fmt: (v) => badge(v) },
      ]));
    }
    $("t-checks").replaceChildren(...out);
  }

  // ---------------------------------------------------------------- theme, nav, boot
  const btn = $("theme-btn");
  function setTheme(t) {
    if (t) document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme");
    try { if (t) localStorage.setItem("theme", t); else localStorage.removeItem("theme"); } catch (e) { /* storage unavailable */ }
    btn.textContent = (document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark" ? "Light theme" : "Dark theme";
    renderAll();
  }
  btn.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setTheme(cur === "dark" ? "light" : "dark");
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => setTheme(document.documentElement.getAttribute("data-theme")));
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) { /* storage unavailable */ }

  let rt;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => { if (Math.abs(window.innerWidth - lastW) < 8) return; lastW = window.innerWidth; clearTimeout(rt); rt = setTimeout(renderAll, 150); });

  const links = [...document.querySelectorAll(".topbar nav a")];
  const obs = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === `#${e.target.id}`));
  }, { rootMargin: "-40% 0px -55% 0px" });
  links.forEach((a) => { const t = document.querySelector(a.getAttribute("href")); if (t) obs.observe(t); });

  tokens();
  statusTiles();
  checksTable();
  setTheme(saved);
})();
