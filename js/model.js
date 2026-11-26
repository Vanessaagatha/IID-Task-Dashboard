// model.js: logika murni (input -> output), tanpa DOM. Gampang dites.
// Satu angka ("metric") bentuknya: { value: number|null, state, byProduct? }
//   state: "ok" | "partial" | "unavailable" | "error" | "not_applicable"
//   value null artinya TIDAK ADA DATA. Itu beda dengan value 0 (nol yang asli).
import { PHASES, FUNCTIONS } from "./config.js";
import { formatNumber, formatPercent } from "./text.js";

const VALUE_STATES = new Set(["ok", "partial"]);
const ALL_STATES = new Set(["ok", "partial", "unavailable", "error", "not_applicable"]);

export const hasValue = (m) => !!m && VALUE_STATES.has(m.state) && typeof m.value === "number";

export const phasesFor = (fn) => PHASES.filter((p) => !p.onlyFor || p.onlyFor === fn);

/** Tampilan angka: nomor, "N/A" (tidak relevan), atau "—" (tidak tersedia) */
export function metricText(m) {
  if (hasValue(m)) return formatNumber(m.value);
  return m && m.state === "not_applicable" ? "N/A" : "—";
}

export function stateNote(m) {
  switch (m && m.state) {
    case "partial": return "Some products are missing, so this total may be incomplete.";
    case "unavailable": return "Not available from the data source.";
    case "error": return "Could not be loaded (see notes).";
    case "not_applicable": return "Not applicable for iCX.";
    default: return "";
  }
}

/** Conversion = (fase tujuan / fase asal) x 100. Fase asal 0 atau data tidak ada -> tidak dihitung (bukan NaN) */
export function conversion(from, to) {
  if (!hasValue(from) || !hasValue(to)) return { rate: null, reason: "unavailable" };
  if (from.value === 0) return { rate: null, reason: "no_base" };
  return { rate: (to.value / from.value) * 100, reason: null };
}

export function conversionText(c) {
  if (c.rate !== null) return formatPercent(c.rate);
  return c.reason === "no_base" ? "n/a (no base)" : "—";
}

export function buildConversions(fnData, fn) {
  const list = phasesFor(fn);
  const out = [];
  for (let i = 0; i < list.length - 1; i++) {
    const [a, b] = [list[i], list[i + 1]];
    out.push({ from: a.key, to: b.key, fromLabel: a.label, toLabel: b.label, ...conversion(fnData.phases[a.key], fnData.phases[b.key]) });
  }
  return out;
}

export function overallConversions(fnData, fn) {
  const pairs = [];
  if (fn === "ogx") pairs.push(["SU", "APP"]);
  pairs.push(["APP", "RE"], ["APP", "CO"]);
  const label = (k) => PHASES.find((p) => p.key === k).label;
  return pairs.map(([a, b]) => ({ from: a, to: b, label: `${label(a)} → ${label(b)}`, ...conversion(fnData.phases[a], fnData.phases[b]) }));
}

/**
 * Perbandingan oGX vs iCX per fase. SU tidak diikutkan karena iCX tidak punya Sign Up.
 * `max` = angka terbesar dari kedua fungsi, supaya kedua bar pakai skala yang SAMA.
 */
export function compareFunctions(snapshot) {
  const rows = PHASES.filter((p) => !p.onlyFor).map((p) => ({
    key: p.key,
    label: p.label,
    ogx: snapshot.ogx.phases[p.key],
    icx: snapshot.icx.phases[p.key],
  }));
  const values = rows.flatMap((r) => [r.ogx, r.icx]).filter(hasValue).map((m) => m.value);
  return { rows, max: Math.max(1, ...values) };
}

/** Pesan untuk periode tanpa aktivitas. Di mode demo, jelaskan bahwa demo hanya mencakup LC term. */
export function emptyPeriodMessage(mode) {
  return mode === "demo"
    ? "No activity in this period. The demo data only covers the LC term (1 Feb 2026 – 31 Jan 2027)."
    : "No activity was recorded in this period. These are real zeros, not missing data.";
}

/** Periode "kosong" = ada data, dan semuanya benar-benar nol. (Beda dengan data tidak tersedia.) */
export function isEmptyPeriod(fnData, fn) {
  const metrics = phasesFor(fn).map((p) => fnData.phases[p.key]).filter(hasValue);
  return metrics.length > 0 && metrics.every((m) => m.value === 0);
}

/** Ringkasan performa (kalimat) dibuat dari angka, tanpa mengarang. */
export function summarize(snapshot, fn) {
  const d = snapshot[fn];
  const label = FUNCTIONS[fn].label;
  const lines = [];
  const { APP, RE } = d.phases;
  const overall = conversion(APP, RE);
  if (hasValue(APP) && hasValue(RE)) {
    lines.push(`${label} recorded ${formatNumber(APP.value)} applications and ${formatNumber(RE.value)} realizations in the period` +
      (overall.rate !== null ? ` (realizations are ${formatPercent(overall.rate)} of applications, a ratio of period counts).` : "."));
  } else {
    lines.push(`${label}: Applied and Realized are not both available, so the overall ratio is not shown.`);
  }
  const steps = buildConversions(d, fn).filter((c) => c.rate !== null);
  if (steps.length >= 2) {
    const low = steps.reduce((a, b) => (b.rate < a.rate ? b : a));
    const high = steps.reduce((a, b) => (b.rate > a.rate ? b : a));
    lines.push(`The lowest step ratio is ${low.fromLabel} → ${low.toLabel} (${formatPercent(low.rate)}); the highest is ${high.fromLabel} → ${high.toLabel} (${formatPercent(high.rate)}).`);
  }
  const missing = phasesFor(fn).filter((p) => !hasValue(d.phases[p.key]));
  if (missing.length) lines.push(`Not available in this report: ${missing.map((p) => p.label).join(", ")}.`);
  return lines;
}

export function methodNotes(meta) {
  const notes = [
    "Conversion rates compare period-based counts (events inside the selected period). They are not cohort conversions: people counted in a later phase may have entered the funnel before the period started, so a ratio can exceed 100%.",
    "Applied to Completed come from the AIESEC Analytics API (REST). Sign Up comes from the AIESEC GraphQL API and applies to oGX only. The GraphQL schema has no date filter for Finished or Completed, which is why the Analytics API is needed for those phases.",
    "How EXPA assigns each phase to a date (for example whether Applied uses the application creation date) has not been verified for this dashboard.",
    "A dash means the number is unavailable and is never shown as zero. A zero is a real count of zero.",
  ];
  if (meta.mode === "demo") notes.unshift("DEMO DATA: illustrative numbers generated in the browser. They are not real EXPA data.");
  if (meta.mode === "snapshot") {
    notes[1] = "Applied to Completed come from the EXPA Analytics API. Sign Up comes from the AIESEC GraphQL API (people registered in the period) and applies to oGX only.";
    notes.unshift(`EXPA DATA: real numbers fetched from EXPA on ${meta.fetchedAt.slice(0, 10)} and saved as a snapshot. They are not live; they change only when the snapshot is fetched again. The snapshot is stored per month.`);
  }
  return notes;
}

/** Export hanya boleh kalau data sudah selesai dimuat DAN cocok dengan tanggal yang tampil di filter. */
export function canExport({ status, snapshot, inputs }) {
  return status === "ready" && !!snapshot && inputs.start === snapshot.meta.start && inputs.end === snapshot.meta.end;
}

/** Cek bentuk data dari server/mock. Kalau ada yang aneh, lempar error yang jelas. */
export function validateSnapshot(s) {
  const fail = (what) => { throw new Error(`Unexpected data format (${what}).`); };
  if (!s || typeof s !== "object") fail("not an object");
  if (!s.meta || !s.meta.start || !s.meta.end || !Array.isArray(s.meta.sources)) fail("meta");
  if (!Array.isArray(s.meta.warnings)) fail("meta.warnings");
  for (const fn of Object.keys(FUNCTIONS)) {
    const d = s[fn];
    if (!d || !d.phases || !d.open) fail(fn);
    const check = (m, name) => {
      if (!m || !ALL_STATES.has(m.state)) fail(name);
      if (VALUE_STATES.has(m.state) ? typeof m.value !== "number" : m.value !== null) fail(`${name} value`);
    };
    check(d.open, `${fn}.open`);
    for (const p of phasesFor(fn)) check(d.phases[p.key], `${fn}.${p.key}`);
  }
  return s;
}
