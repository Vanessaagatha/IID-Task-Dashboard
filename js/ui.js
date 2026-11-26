// ui.js: cuma urusan nampilin ke halaman. Semua teks dinamis lewat escapeHtml (anti XSS).
// Grafik dibuat dengan HTML/CSS biasa (tanpa library chart): teksnya tetap terbaca screen reader.
import { FUNCTIONS, PRODUCTS, PHASES } from "./config.js";
import {
  phasesFor, buildConversions, overallConversions, metricText, conversionText, stateNote,
  hasValue, conversion, methodNotes, compareFunctions,
} from "./model.js";
import { escapeHtml as esc, formatNumber, formatPercent, formatDate } from "./text.js";

const $ = (id) => document.getElementById(id);

export function renderHeader(meta) {
  const demo = meta.mode === "demo";
  const badge = $("mode-badge");
  badge.textContent = demo ? "DEMO DATA" : meta.mode === "snapshot" ? `EXPA DATA · ${formatDate(meta.fetchedAt.slice(0, 10))}` : "LIVE · EXPA";
  badge.className = `badge ${demo ? "badge--demo" : "badge--live"}`;
  badge.title = meta.mode === "snapshot" ? "Real EXPA numbers, fetched on this date (not live)" : "";
  $("entity-label").textContent = `${meta.entityName} (${meta.entityId})`;
  $("period-label").textContent = `${formatDate(meta.start)} – ${formatDate(meta.end)}`;
}

export function setPeriodUpdating() { $("period-label").textContent = "Updating…"; }

/** "61.4% of sign ups", atau "" kalau rasio tidak bisa dihitung */
function rateOf(from, to, word) {
  const c = conversion(from, to);
  return c.rate === null ? "" : `${formatPercent(c.rate)} of ${word}`;
}

export function renderKpis(d, fn) {
  const p = d.phases;
  const cards = [];
  if (fn === "ogx") cards.push({ label: "Sign Up", m: p.SU, sub: "People who registered" });
  cards.push(
    { label: "Applied", m: p.APP, sub: fn === "ogx" ? rateOf(p.SU, p.APP, "sign ups") : "Applications received" },
    { label: "Realized", m: p.RE, sub: rateOf(p.APP, p.RE, "applied") },
    { label: "Completed", m: p.CO, sub: rateOf(p.APP, p.CO, "applied") },
  );
  const html = cards.map((c) => {
    const note = stateNote(c.m) || c.sub;
    return `<article class="kpi"><h3>${esc(c.label)}</h3><p class="kpi__value">${esc(metricText(c.m))}</p><p class="kpi__note">${esc(note)}</p></article>`;
  });
  const overall = conversion(p.APP, p.RE);
  html.push(`<article class="kpi kpi--accent"><h3>Applied → Realized</h3><p class="kpi__value">${esc(conversionText(overall))}</p><p class="kpi__note">Ratio of period counts</p></article>`);
  html.push(`<article class="kpi"><h3>Open opportunities</h3><p class="kpi__value">${esc(metricText(d.open))}</p><p class="kpi__note">${esc(stateNote(d.open) || "Opportunity openings")}</p></article>`);
  $("kpis").innerHTML = html.join("");
  $("fn-name").textContent = `· ${FUNCTIONS[fn].label} (${FUNCTIONS[fn].full})`;
}

export function renderFunnel(d, fn) {
  const list = phasesFor(fn);
  const convs = buildConversions(d, fn);
  const max = Math.max(1, ...list.map((x) => (hasValue(d.phases[x.key]) ? d.phases[x.key].value : 0)));
  $("funnel").innerHTML = list.map((ph, i) => {
    const m = d.phases[ph.key];
    const pct = hasValue(m) ? Math.max(m.value > 0 ? 3 : 0, (m.value / max) * 100) : 0;
    const note = stateNote(m);
    const c = convs[i];
    const conv = c
      ? `<div class="f-conv"><span class="f-pill">↓ ${esc(conversionText(c))}</span><span class="f-conv__text">${esc(ph.label)} → ${esc(c.toLabel)}</span></div>`
      : "";
    return `<li class="f-item"><div class="f-row" title="${esc(ph.label)}: ${esc(metricText(m))}">
      <div class="f-label"><strong>${esc(ph.key)}</strong><span>${esc(ph.label)}</span></div>
      <div class="f-track" aria-hidden="true"><div class="f-bar${hasValue(m) ? "" : " f-bar--empty"}" style="width:${pct.toFixed(1)}%"></div></div>
      <div class="f-value">${esc(metricText(m))}</div></div>
      ${note ? `<div class="f-state">${esc(note)}</div>` : ""}${conv}</li>`;
  }).join("");
}

/** Baris tabel dengan bar kecil. Rasio > 100% bisa terjadi (period count), bar dipotong di 100% tapi angkanya tetap asli. */
function rateRow(label, c) {
  const width = c.rate === null ? 0 : Math.min(100, c.rate);
  const over = c.rate !== null && c.rate > 100;
  return `<tr title="${esc(label)}: ${esc(conversionText(c))}"><th scope="row">${esc(label)}</th>
    <td class="rate-cell" aria-hidden="true"><div class="rate-track"><div class="rate-bar${over ? " rate-bar--over" : ""}" style="width:${width.toFixed(1)}%"></div></div></td>
    <td class="num rate-value">${esc(conversionText(c))}</td></tr>`;
}

export function renderConversions(d, fn) {
  const steps = buildConversions(d, fn).map((c) => rateRow(`${c.fromLabel} → ${c.toLabel}`, c)).join("");
  const overall = overallConversions(d, fn).map((c) => `<div class="mini"><span class="mini__label">${esc(c.label)}</span><span class="mini__value">${esc(conversionText(c))}</span></div>`).join("");
  $("conversions").innerHTML = `<table class="rates"><caption class="sr-only">Step conversion rates for ${esc(FUNCTIONS[fn].label)}</caption>
    <thead class="sr-only"><tr><th scope="col">Step</th><th scope="col">Bar</th><th scope="col">Rate</th></tr></thead>
    <tbody>${steps}</tbody></table>
    <h3 class="subhead">Overall</h3><div class="minis">${overall}</div>`;
}

export function renderComparison(snapshot) {
  const { rows, max } = compareFunctions(snapshot);
  const bar = (m, fn) => {
    const pct = hasValue(m) ? Math.max(m.value > 0 ? 1.5 : 0, (m.value / max) * 100) : 0;
    return `<div class="cmp-line" title="${esc(FUNCTIONS[fn].label)}: ${esc(metricText(m))}">
      <div class="cmp-bar cmp-bar--${fn}" style="width:${pct.toFixed(1)}%"></div><span class="cmp-val">${esc(metricText(m))}</span></div>`;
  };
  const items = rows.map((r) => `<li class="cmp-row">
      <span class="sr-only">${esc(r.label)}: oGX ${esc(metricText(r.ogx))}, iCX ${esc(metricText(r.icx))}</span>
      <span class="cmp-label" aria-hidden="true">${esc(r.label)}</span>
      <div class="cmp-bars" aria-hidden="true">${bar(r.ogx, "ogx")}${bar(r.icx, "icx")}</div></li>`).join("");
  const ratio = (fn) => conversionText(conversion(snapshot[fn].phases.APP, snapshot[fn].phases.RE));
  $("comparison").innerHTML = `<ul class="cmp">${items}</ul>
    <div class="minis minis--row">
      <div class="mini"><span class="mini__label"><span class="swatch swatch--ogx"></span>oGX Applied → Realized</span><span class="mini__value">${esc(ratio("ogx"))}</span></div>
      <div class="mini"><span class="mini__label"><span class="swatch swatch--icx"></span>iCX Applied → Realized</span><span class="mini__value">${esc(ratio("icx"))}</span></div>
      <div class="mini"><span class="mini__label">Open opportunities (oGX / iCX)</span><span class="mini__value">${esc(metricText(snapshot.ogx.open))} / ${esc(metricText(snapshot.icx.open))}</span></div>
    </div>`;
}

export function renderProducts(d) {
  const ids = Object.keys(PRODUCTS);
  const rows = PHASES.filter((p) => p.source === "analytics").map((p) => {
    const bp = d.phases[p.key].byProduct || {};
    const cells = ids.map((id) => `<td class="num">${typeof bp[id] === "number" ? esc(formatNumber(bp[id])) : "—"}</td>`).join("");
    return `<tr><th scope="row">${esc(p.label)}</th>${cells}<td class="num num--total">${esc(metricText(d.phases[p.key]))}</td></tr>`;
  }).join("");
  $("products").innerHTML = `<table class="data"><thead><tr><th scope="col">Phase</th>${ids.map((id) => `<th scope="col" class="num">${esc(PRODUCTS[id])}</th>`).join("")}<th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function renderNotes(meta) {
  const items = [...methodNotes(meta), ...meta.warnings.map((w) => "Warning: " + w)];
  $("notes").innerHTML = `<header class="panel__head"><h2>About these numbers</h2></header><ul>${items.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
    <p class="sources">Sources: ${meta.sources.map((s) => `<span class="chip chip--${esc(s.state)}">${esc(s.label)} · ${esc(s.state)}</span>`).join(" ")}</p>`;
}

/** kind: "loading" | "error" | "warn" | "info" | null */
export function setStatus(kind, message, { retry = false } = {}) {
  const el = $("status");
  if (!kind) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.className = `banner banner--${kind}`;
  el.innerHTML = `${kind === "loading" ? '<span class="spinner" aria-hidden="true"></span>' : ""}<span>${esc(message)}</span>${retry ? ' <button type="button" class="link-btn" data-action="retry">Try again</button>' : ""}`;
}

export function setSegment(fn) {
  document.querySelectorAll(".seg").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fn === fn)));
}
export function setContentState({ visible, busy }) {
  const c = $("content");
  c.hidden = !visible;
  c.classList.toggle("is-busy", busy);
  c.setAttribute("aria-busy", String(busy));
}
export function setExportEnabled(enabled) {
  $("export-csv").disabled = !enabled;
  $("export-pdf").disabled = !enabled;
}

export function renderPresetOptions(presets) {
  $("preset").innerHTML = presets.map((p) => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join("");
}
export function setPreset(id) { $("preset").value = id; }

/** Tandai link sidebar sesuai section yang sedang terlihat. */
export function setupNavHighlight() {
  const links = [...document.querySelectorAll(".nav__link")];
  if (!("IntersectionObserver" in window)) return;
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const obs = new IntersectionObserver((entries) => {
    const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (!visible) return;
    links.forEach((a) => { a.classList.remove("is-active"); a.removeAttribute("aria-current"); });
    const link = byId.get(visible.target.id);
    if (link) { link.classList.add("is-active"); link.setAttribute("aria-current", "true"); }
  }, { rootMargin: "-15% 0px -70% 0px" });
  byId.forEach((_, id) => { const el = $(id); if (el) obs.observe(el); });
}
