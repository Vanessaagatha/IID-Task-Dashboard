import { test } from "node:test";
import assert from "node:assert/strict";
import { conversion, conversionText, buildConversions, overallConversions, isEmptyPeriod, summarize, canExport, validateSnapshot, metricText, phasesFor } from "../js/model.js";
import { getMockSnapshot } from "../js/mockData.js";
import { validateRange } from "../js/filters.js";
import { buildReportCsv, buildPrintableHtml } from "../js/report.js";
import { escapeHtml } from "../js/text.js";
import { PHASES } from "../js/config.js";

const FULL = ["2026-02-01", "2027-01-31"];
const ok = (value) => ({ value, state: "ok" });

test("conversion: hitung benar, dan bedakan 'tidak ada data' vs 'basis nol'", () => {
  assert.equal(conversion(ok(120), ok(96)).rate, 80);
  assert.deepEqual(conversion(ok(0), ok(5)), { rate: null, reason: "no_base" });
  assert.deepEqual(conversion({ value: null, state: "unavailable" }, ok(5)), { rate: null, reason: "unavailable" });
  assert.equal(conversionText({ rate: null, reason: "no_base" }), "n/a (no base)");
  assert.equal(conversionText({ rate: null, reason: "unavailable" }), "—");
  assert.equal(conversion(ok(10), ok(15)).rate, 150); // tidak dipotong 100%: ini rasio periode, bukan kohort
});

test("metricText: nol yang asli tetap '0', data hilang jadi '—', iCX SU jadi 'N/A'", () => {
  assert.equal(metricText(ok(0)), "0");
  assert.equal(metricText({ value: null, state: "unavailable" }), "—");
  assert.equal(metricText({ value: null, state: "error" }), "—");
  assert.equal(metricText({ value: null, state: "not_applicable" }), "N/A");
});

test("mock: bentuk valid, SU hanya untuk oGX, funnel menurun, total = jumlah produk", () => {
  const s = validateSnapshot(getMockSnapshot(...FULL));
  assert.equal(s.meta.mode, "demo");
  assert.equal(s.ogx.phases.SU.state, "ok");
  assert.equal(s.icx.phases.SU.state, "not_applicable");
  const analytics = PHASES.filter((p) => p.source === "analytics");
  for (const fn of ["ogx", "icx"]) {
    for (let i = 0; i < analytics.length - 1; i++) {
      assert.ok(s[fn].phases[analytics[i].key].value >= s[fn].phases[analytics[i + 1].key].value);
    }
    for (const p of analytics) {
      const m = s[fn].phases[p.key];
      assert.equal(m.value, Object.values(m.byProduct).reduce((a, b) => a + b, 0));
    }
  }
});

test("mock: periode di luar jendela demo = nol yang ASLI (state ok), bukan data hilang", () => {
  const s = getMockSnapshot("2020-01-01", "2020-01-31");
  assert.equal(s.ogx.phases.APP.value, 0);
  assert.equal(s.ogx.phases.APP.state, "ok");
  assert.equal(isEmptyPeriod(s.ogx, "ogx"), true);
  assert.equal(isEmptyPeriod(getMockSnapshot(...FULL).ogx, "ogx"), false);
});

test("mock: rentang sempit lebih kecil dari rentang penuh", () => {
  const full = getMockSnapshot(...FULL).ogx.phases.APP.value;
  const small = getMockSnapshot("2026-02-01", "2026-03-31").ogx.phases.APP.value;
  assert.ok(small > 0 && small < full);
});

test("mock partial: SU error, fase lain tetap ada, ada warning", () => {
  const s = validateSnapshot(getMockSnapshot(...FULL, { partial: true }));
  assert.equal(s.ogx.phases.SU.state, "error");
  assert.equal(s.ogx.phases.SU.value, null);
  assert.ok(s.ogx.phases.APP.value > 0);
  assert.equal(s.meta.warnings.length, 1);
  assert.equal(overallConversions(s.ogx, "ogx")[0].rate, null); // SU -> APP tidak bisa dihitung
});

test("conversions: iCX tidak punya langkah SU, oGX punya", () => {
  const s = getMockSnapshot(...FULL);
  assert.equal(buildConversions(s.ogx, "ogx")[0].from, "SU");
  assert.equal(buildConversions(s.icx, "icx")[0].from, "APP");
  assert.equal(phasesFor("icx").some((p) => p.key === "SU"), false);
});

test("validateSnapshot: menolak bentuk yang rusak", () => {
  assert.throws(() => validateSnapshot(null), /Unexpected data format/);
  const bad = getMockSnapshot(...FULL);
  bad.ogx.phases.APP = { value: null, state: "ok" }; // 'ok' tapi tanpa angka
  assert.throws(() => validateSnapshot(bad), /ogx.APP/);
  const bad2 = getMockSnapshot(...FULL);
  bad2.icx.phases.RE = { value: 0, state: "unavailable" }; // data hilang tidak boleh berisi 0
  assert.throws(() => validateSnapshot(bad2), /icx.RE/);
});

test("canExport: hanya saat ready DAN tanggal filter cocok dengan data yang tampil", () => {
  const snapshot = getMockSnapshot(...FULL);
  const inputs = { start: FULL[0], end: FULL[1] };
  assert.equal(canExport({ status: "ready", snapshot, inputs }), true);
  assert.equal(canExport({ status: "loading", snapshot, inputs }), false);
  assert.equal(canExport({ status: "error", snapshot: null, inputs }), false);
  assert.equal(canExport({ status: "ready", snapshot, inputs: { start: "2026-03-01", end: FULL[1] } }), false); // data usang
  assert.equal(canExport({ status: "ready", snapshot, inputs: { start: "", end: "" } }), false);
});

test("validateRange: valid, kosong, urutan, tanggal palsu, terlalu panjang", () => {
  assert.equal(validateRange(...FULL), null);
  assert.match(validateRange("", FULL[1]), /fill in/);
  assert.match(validateRange("2027-02-01", "2027-01-31"), /cannot be after/);
  assert.match(validateRange("2026-02-31", "2027-01-31"), /not valid/);
  assert.match(validateRange("2024-01-01", "2026-01-01"), /at most/);
});

test("summarize: kalimat dibuat dari angka & menyebut fase yang tidak tersedia", () => {
  const s = getMockSnapshot(...FULL, { partial: true });
  const lines = summarize(s, "ogx");
  assert.ok(lines[0].includes("oGX recorded"));
  assert.ok(lines.some((l) => l.includes("Not available in this report: Sign Up")));
});

test("report CSV: entity, periode, mode DEMO, bagian-bagian laporan, catatan kohort", () => {
  const csv = buildReportCsv(getMockSnapshot(...FULL));
  for (const part of ["BINUS (2871)", "2026-02-01 to 2027-01-31", "DEMO DATA", "SUMMARY", "PHASE COUNTS", "PRODUCT BREAKDOWN", "CONVERSION RATES", "NOTES", "not cohort conversions"]) {
    assert.ok(csv.includes(part), `CSV harus memuat: ${part}`);
  }
  assert.match(csv, /oGX,SU,Sign Up,\d+,ok/);
  assert.match(csv, /iCX,SU,Sign Up,,not_applicable/);
});

test("report CSV: data tidak tersedia = sel kosong + status, bukan 0", () => {
  const csv = buildReportCsv(getMockSnapshot(...FULL, { partial: true }));
  assert.match(csv, /oGX,SU,Sign Up,,error/);
});

test("report HTML: teks di-escape (anti XSS)", () => {
  const s = getMockSnapshot(...FULL);
  s.meta.entityName = '<img src=x onerror=alert(1)>';
  const html = buildPrintableHtml(s);
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;img src=x"));
  assert.equal(escapeHtml(`"&'<>`), "&quot;&amp;&#39;&lt;&gt;");
});

// ----- Tambahan: preset tanggal, perbandingan oGX vs iCX, pesan periode kosong -----
import { presetRange, matchPreset, localIsoDate, PRESETS } from "../js/filters.js";
import { compareFunctions, emptyPeriodMessage } from "../js/model.js";
import { DEFAULT_START, DEFAULT_END } from "../js/config.js";

test("presetRange: term, term-to-date, last-30/90 (termasuk lintas bulan), custom = null", () => {
  assert.deepEqual(presetRange("term", "2026-11-26"), { start: DEFAULT_START, end: DEFAULT_END });
  assert.deepEqual(presetRange("term-to-date", "2026-11-26"), { start: DEFAULT_START, end: "2026-11-26" });
  assert.deepEqual(presetRange("term-to-date", "2027-06-01"), { start: DEFAULT_START, end: DEFAULT_END }); // di luar term
  assert.deepEqual(presetRange("last-30", "2026-03-01"), { start: "2026-01-31", end: "2026-03-01" });
  assert.deepEqual(presetRange("last-90", "2026-11-26"), { start: "2026-08-29", end: "2026-11-26" });
  assert.equal(presetRange("custom", "2026-11-26"), null);
  for (const p of PRESETS) {
    const r = presetRange(p.id, "2026-11-26");
    if (r) assert.equal(validateRange(r.start, r.end), null, p.id); // semua preset harus valid
  }
});

test("matchPreset & localIsoDate", () => {
  assert.equal(matchPreset(DEFAULT_START, DEFAULT_END, "2026-11-26"), "term");
  assert.equal(matchPreset("2026-08-29", "2026-11-26", "2026-11-26"), "last-90");
  assert.equal(matchPreset("2026-05-01", "2026-05-02", "2026-11-26"), "custom");
  assert.equal(localIsoDate(new Date(2026, 0, 5)), "2026-01-05");
});

test("compareFunctions: tanpa SU, oGX & iCX dari data masing-masing, skala bersama", () => {
  const s = getMockSnapshot(DEFAULT_START, DEFAULT_END);
  const { rows, max } = compareFunctions(s);
  assert.deepEqual(rows.map((r) => r.key), ["APP", "ACH", "ACC", "APD", "RE", "FI", "CO"]);
  for (const r of rows) {
    assert.equal(r.ogx, s.ogx.phases[r.key]);
    assert.equal(r.icx, s.icx.phases[r.key]);
  }
  assert.equal(max, Math.max(...rows.flatMap((r) => [r.ogx.value, r.icx.value])));
  assert.notEqual(s.ogx.phases.APP.value, s.icx.phases.APP.value); // demo oGX & iCX memang berbeda
});

test("emptyPeriodMessage: demo menyebut cakupan demo, live menyebut nol asli", () => {
  assert.match(emptyPeriodMessage("demo"), /demo data only covers/);
  assert.match(emptyPeriodMessage("live"), /real zeros/);
});

test("report HTML: ada bagian oGX vs iCX", () => {
  const html = buildPrintableHtml(getMockSnapshot(DEFAULT_START, DEFAULT_END));
  assert.match(html, /oGX vs iCX/);
});
