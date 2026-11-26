// Tes untuk js/expa.js: format EXPA -> angka dashboard, dan file snapshot -> rentang tanggal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeAnalytics, monthsBetween, aggregateSnapshot, signupVariables, SIGNUPS_QUERY } from "../js/expa.js";
import { validateSnapshot } from "../js/model.js";

// Potongan kecil dengan format yang sama seperti sample-response.json di Developer Guides
const RAW = {
  o_applied_7: { doc_count: 10, applicants: { value: 9 } }, o_applied_8: { doc_count: 5, applicants: { value: 5 } }, o_applied_9: { doc_count: 0, applicants: { value: 0 } },
  i_applied_7: { doc_count: 3, applicants: { value: 3 } }, i_applied_8: { doc_count: 2, applicants: { value: 2 } }, i_applied_9: { doc_count: 1, applicants: { value: 1 } },
  o_realized_7: { doc_count: 2, applicants: { value: 2 } },
  open_ogx: { doc_count: 40 }, open_icx: { doc_count: 7, total_openings: { value: 12 } },
  1551: { o_applied_7: { doc_count: 999 } }, // sub-office: harus diabaikan
};

test("normalizeAnalytics: oGX dari o_, iCX dari i_, nol asli tetap 0, sebagian = partial, tidak ada = unavailable", () => {
  const n = normalizeAnalytics(RAW);
  assert.deepEqual(n.ogx.phases.APP, { value: 15, state: "ok", byProduct: { 7: 10, 8: 5, 9: 0 } });
  assert.equal(n.icx.phases.APP.value, 6);
  assert.equal(n.ogx.phases.RE.state, "partial");
  assert.equal(n.ogx.phases.CO.state, "unavailable");
  assert.equal(n.ogx.phases.CO.value, null);
  assert.deepEqual(n.ogx.open, { value: 40, state: "ok" });
  assert.ok(!JSON.stringify(n).includes("999"));
  assert.throws(() => normalizeAnalytics({ foo: 1 }), /none of the expected keys/);
});

test("GraphQL Sign Up: hanya minta jumlah, office & tanggal benar", () => {
  assert.match(SIGNUPS_QUERY, /per_page: 1/);
  assert.match(SIGNUPS_QUERY, /total_items/);
  assert.deepEqual(signupVariables(2871, "2026-02-01", "2026-02-28").filters, {
    home_committee: [2871], registered: { from: "2026-02-01T00:00:00.000Z", to: "2026-02-28T23:59:59.999Z" },
  });
});

test("monthsBetween: bulan penuh, bulan berjalan dipotong di hari ini (partial)", () => {
  const m = monthsBetween("2026-02-01", "2027-01-31", "2026-04-10");
  assert.deepEqual(m.map((x) => [x.month, x.start, x.end, x.partial]), [
    ["2026-02", "2026-02-01", "2026-02-28", false],
    ["2026-03", "2026-03-01", "2026-03-31", false],
    ["2026-04", "2026-04-01", "2026-04-10", true],
  ]);
});

// File snapshot kecil buatan sendiri
const metric = (v, bp) => ({ value: v, state: "ok", byProduct: bp });
const fnData = (app, su) => ({
  open: { value: 5, state: "ok" },
  phases: {
    SU: su === undefined ? { value: null, state: "not_applicable" } : { value: su, state: "ok" },
    APP: metric(app, { 7: app, 8: 0, 9: 0 }), ACH: metric(1, { 7: 1, 8: 0, 9: 0 }), ACC: metric(1, { 7: 1, 8: 0, 9: 0 }),
    APD: metric(1, { 7: 1, 8: 0, 9: 0 }), RE: metric(1, { 7: 1, 8: 0, 9: 0 }), FI: metric(0, { 7: 0, 8: 0, 9: 0 }), CO: metric(0, { 7: 0, 8: 0, 9: 0 }),
  },
});
const FILE = {
  format: 1, entityId: 2871, entityName: "BINUS", fetchedAt: "2026-04-10T05:00:00.000Z", sources: { analytics: "ok", graphql: "ok" },
  term: { start: "2026-02-01", end: "2026-04-10", ogx: fnData(100, 300), icx: fnData(40) },
  months: [
    { month: "2026-02", start: "2026-02-01", end: "2026-02-28", partial: false, ogx: fnData(30, 90), icx: fnData(10) },
    { month: "2026-03", start: "2026-03-01", end: "2026-03-31", partial: false, ogx: fnData(50, 150), icx: fnData(20) },
    { month: "2026-04", start: "2026-04-01", end: "2026-04-10", partial: true, ogx: fnData(20, 60), icx: fnData(10) },
  ],
};

test("aggregateSnapshot: term penuh = angka term (tepat, termasuk Open), mode snapshot, valid", () => {
  const s = validateSnapshot(aggregateSnapshot(FILE, "2026-02-01", "2027-01-31"));
  assert.equal(s.meta.mode, "snapshot");
  assert.equal(s.ogx.phases.APP.value, 100);
  assert.equal(s.ogx.open.value, 5);
  assert.equal(s.icx.phases.SU.state, "not_applicable");
  assert.ok(s.meta.warnings.some((w) => /fetched on/.test(w))); // rentang lewat tanggal fetch
});

test("aggregateSnapshot: bulan dijumlahkan, oGX & iCX terpisah, bulan tidak penuh dilewati + peringatan", () => {
  const s = validateSnapshot(aggregateSnapshot(FILE, "2026-02-15", "2026-03-31"));
  assert.equal(s.ogx.phases.APP.value, 50); // hanya Maret
  assert.equal(s.icx.phases.APP.value, 20);
  assert.equal(s.ogx.phases.SU.value, 150);
  assert.equal(s.ogx.open.state, "unavailable"); // Open tidak dijumlahkan
  assert.deepEqual(s.meta.coverage, { start: "2026-03-01", end: "2026-03-31" });
  assert.ok(s.meta.warnings.some((w) => /whole months/.test(w)));

  const two = aggregateSnapshot(FILE, "2026-02-01", "2026-03-31");
  assert.equal(two.ogx.phases.APP.value, 80);
  assert.deepEqual(two.ogx.phases.APP.byProduct, { 7: 80, 8: 0, 9: 0 });
  assert.ok(!two.meta.warnings.some((w) => /whole months/.test(w)));
});

test("aggregateSnapshot: tidak ada bulan penuh = unavailable (BUKAN nol) + peringatan", () => {
  const s = validateSnapshot(aggregateSnapshot(FILE, "2026-03-05", "2026-03-20"));
  assert.equal(s.ogx.phases.APP.value, null);
  assert.equal(s.ogx.phases.APP.state, "unavailable");
  assert.ok(s.meta.warnings.some((w) => /no full month/.test(w)));
});

test("aggregateSnapshot: menolak file yang formatnya salah", () => {
  assert.throws(() => aggregateSnapshot({ format: 2 }, "2026-02-01", "2026-03-01"), /Unexpected snapshot/);
});

test("normalizeAnalytics reads the EXPA v4 wrapped format { response: {...} }", () => {
  const out = normalizeAnalytics({ is_cached_response: null, cached_at: null, response: { o_matched_7: { doc_count: 4 }, o_matched_8: { doc_count: 1 }, o_matched_9: { doc_count: 0 }, i_realized_7: 3, o_matched_1: { doc_count: 99 } } });
  assert.equal(out.ogx.phases.ACH.value, 5);
  assert.equal(out.ogx.phases.ACH.state, "ok");
  assert.equal(out.icx.phases.RE.value, 3);
  assert.equal(out.icx.phases.RE.state, "partial");
  assert.equal(out.ogx.phases.APP.state, "unavailable");
});

test("normalizeAnalytics refuses keys whose values are not numbers", () => {
  assert.throws(() => normalizeAnalytics({ response: { o_matched_7: { foo: 1 } } }), /none of their values/);
});
