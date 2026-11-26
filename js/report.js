// report.js: laporan CSV (untuk spreadsheet) + laporan siap cetak / Save as PDF (tanpa library tambahan).
// Dua-duanya dibuat dari SNAPSHOT yang sedang tampil, jadi isinya selalu sama dengan dashboard.
import { FUNCTIONS, PHASES, PRODUCTS } from "./config.js";
import { phasesFor, buildConversions, overallConversions, summarize, methodNotes, metricText, stateNote, conversionText, hasValue, compareFunctions, conversion } from "./model.js";
import { escapeHtml as esc, formatDate } from "./text.js";

// --- CSV ---
function cell(value) {
  let s = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@]/.test(s)) s = "'" + s; // cegah formula injection di Excel
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const row = (...cols) => cols.map(cell).join(",");

export function reportTitle(snapshot) {
  return `AIESEC Performance Report ${snapshot.meta.entityName} ${snapshot.meta.start} to ${snapshot.meta.end}`;
}
export function reportFilename(snapshot) {
  return `aiesec-performance-${snapshot.meta.entityId}-${snapshot.meta.start}_to_${snapshot.meta.end}.csv`;
}
const sourceText = (meta) => meta.sources.map((s) => `${s.label} [${s.state}]`).join("; ");

export function buildReportCsv(snapshot) {
  const m = snapshot.meta;
  const L = [
    row("AIESEC Performance Report"),
    row("Entity", `${m.entityName} (${m.entityId})`),
    row("Reporting period", `${m.start} to ${m.end}`),
    row("Data mode", m.mode === "demo" ? "DEMO DATA (not real EXPA data)" : m.mode === "snapshot" ? `EXPA snapshot (fetched ${m.fetchedAt})` : "LIVE (EXPA)"),
    ...(m.coverage ? [row("Months counted", `${m.coverage.start} to ${m.coverage.end}`)] : []),
    row("Data sources", sourceText(m)),
    row("Generated at", m.generatedAt),
    "", row("SUMMARY"),
  ];
  for (const fn of Object.keys(FUNCTIONS)) for (const line of summarize(snapshot, fn)) L.push(row(FUNCTIONS[fn].label, line));

  L.push("", row("PHASE COUNTS"), row("Function", "Phase", "Label", "Count", "Status"));
  for (const fn of Object.keys(FUNCTIONS)) {
    const d = snapshot[fn];
    L.push(row(FUNCTIONS[fn].label, "OPEN", "Open", hasValue(d.open) ? d.open.value : "", d.open.state));
    // Semua fase dicantumkan (termasuk iCX Sign Up = not_applicable), supaya tidak ada yang hilang diam-diam
    for (const p of PHASES) {
      const x = d.phases[p.key];
      L.push(row(FUNCTIONS[fn].label, p.key, p.label, hasValue(x) ? x.value : "", x.state));
    }
  }

  L.push("", row("PRODUCT BREAKDOWN (Analytics API phases)"), row("Function", "Phase", ...Object.values(PRODUCTS)));
  for (const fn of Object.keys(FUNCTIONS)) {
    for (const p of PHASES.filter((x) => x.source === "analytics")) {
      const bp = snapshot[fn].phases[p.key].byProduct || {};
      L.push(row(FUNCTIONS[fn].label, p.key, ...Object.keys(PRODUCTS).map((id) => (typeof bp[id] === "number" ? bp[id] : ""))));
    }
  }

  L.push("", row("CONVERSION RATES (ratios of period-based counts, not cohorts)"), row("Function", "From", "To", "Rate", "Note"));
  for (const fn of Object.keys(FUNCTIONS)) {
    const d = snapshot[fn];
    for (const c of [...buildConversions(d, fn), ...overallConversions(d, fn).map((o) => ({ ...o, overall: true }))]) {
      L.push(row(FUNCTIONS[fn].label, c.from, c.to, c.rate !== null ? c.rate.toFixed(1) + "%" : "", c.overall ? `Overall: ${c.label}` : c.rate === null ? c.reason : ""));
    }
  }

  L.push("", row("NOTES"));
  for (const n of methodNotes(m)) L.push(row(n));
  for (const w of m.warnings) L.push(row("Warning: " + w));
  return L.join("\n");
}

export function downloadCsv(filename, csvText) {
  const blob = new Blob(["\uFEFF" + csvText], { type: "text/csv;charset=utf-8" }); // BOM biar Excel baca UTF-8
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.hidden = true;
  document.body.appendChild(a); // beberapa browser butuh elemen ada di DOM
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // revoke langsung bisa membatalkan download

}

// --- Laporan cetak (HTML) ---
export function buildPrintableHtml(snapshot) {
  const m = snapshot.meta;
  const demo = m.mode === "demo";
  const sections = Object.keys(FUNCTIONS).map((fn) => {
    const d = snapshot[fn];
    const convByTo = Object.fromEntries(buildConversions(d, fn).map((c) => [c.to, c]));
    const rows = phasesFor(fn).map((p) => {
      const x = d.phases[p.key];
      const note = stateNote(x);
      return `<tr><td>${esc(p.key)}</td><td>${esc(p.label)}</td><td class="num">${esc(metricText(x))}</td><td class="num">${convByTo[p.key] ? esc(conversionText(convByTo[p.key])) : "—"}</td><td>${esc(note)}</td></tr>`;
    }).join("");
    const overall = overallConversions(d, fn).map((o) => `<li>${esc(o.label)}: <strong>${esc(conversionText(o))}</strong></li>`).join("");
    return `<section class="rp-section"><h2>${esc(FUNCTIONS[fn].label)} <small>${esc(FUNCTIONS[fn].full)}</small></h2>
      <ul class="rp-summary">${summarize(snapshot, fn).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
      <table><thead><tr><th>Phase</th><th>Name</th><th class="num">Count</th><th class="num">From previous</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="rp-open">Open opportunities: <strong>${esc(metricText(d.open))}</strong></p>
      <h3>Overall conversion</h3><ul>${overall}</ul></section>`;
  }).join("");

  const cmp = compareFunctions(snapshot).rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${esc(metricText(r.ogx))}</td><td class="num">${esc(metricText(r.icx))}</td></tr>`).join("");
  const ratio = (fn) => esc(conversionText(conversion(snapshot[fn].phases.APP, snapshot[fn].phases.RE)));
  const comparison = `<section class="rp-section"><h2>oGX vs iCX <small>same period</small></h2>
      <table><thead><tr><th>Phase</th><th class="num">oGX</th><th class="num">iCX</th></tr></thead><tbody>${cmp}
      <tr><td>Applied → Realized</td><td class="num">${ratio("ogx")}</td><td class="num">${ratio("icx")}</td></tr></tbody></table></section>`;

  return `<article class="rp">
    <header><h1>AIESEC Performance Report</h1>
      <p class="rp-sub">${esc(m.entityName)} (${esc(m.entityId)}) · ${esc(formatDate(m.start))} – ${esc(formatDate(m.end))}</p>
      ${demo ? '<p class="rp-demo">DEMO DATA: illustrative numbers, not real EXPA data.</p>' : ""}
      <p class="rp-meta">Data sources: ${esc(sourceText(m))}<br>Generated: ${esc(m.generatedAt)}</p></header>
    ${comparison}
    ${sections}
    <section class="rp-section"><h2>Notes</h2><ul>${[...methodNotes(m), ...m.warnings.map((w) => "Warning: " + w)].map((n) => `<li>${esc(n)}</li>`).join("")}</ul></section>
  </article>`;
}
