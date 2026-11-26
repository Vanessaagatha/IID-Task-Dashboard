// main.js = orkestrator: ambil data -> simpan di state -> render. Plus pasang semua event.
import { DEFAULT_START, DEFAULT_END } from "./config.js";
import { fetchSnapshot } from "./dataService.js";
import { validateRange, PRESETS, presetRange, matchPreset, localIsoDate } from "./filters.js";
import { canExport, isEmptyPeriod, emptyPeriodMessage } from "./model.js";
import { buildReportCsv, buildPrintableHtml, downloadCsv, reportFilename, reportTitle } from "./report.js";
import * as ui from "./ui.js";

const startInput = document.getElementById("start-date");
const endInput = document.getElementById("end-date");

// State aplikasi. status: "loading" | "ready" | "error"
const state = { fn: "ogx", status: "loading", snapshot: null, reqId: 0 };

const inputs = () => ({ start: startInput.value, end: endInput.value });

// Tombol export HANYA nyala kalau data siap DAN cocok dengan tanggal di filter.
function refreshExport() {
  ui.setExportEnabled(canExport({ status: state.status, snapshot: state.snapshot, inputs: inputs() }));
}

function render() {
  const s = state.snapshot;
  ui.setContentState({ visible: !!s, busy: state.status === "loading" });
  ui.setSegment(state.fn);
  if (s) {
    const d = s[state.fn];
    ui.renderHeader(s.meta);
    ui.renderKpis(d, state.fn);
    ui.renderFunnel(d, state.fn);
    ui.renderConversions(d, state.fn);
    ui.renderComparison(s);
    ui.renderProducts(d);
    ui.renderNotes(s.meta);
    if (state.status === "loading") ui.setPeriodUpdating();
    if (state.status === "ready") {
      if (s.meta.warnings.length) ui.setStatus("warn", s.meta.warnings.join(" "));
      else if (isEmptyPeriod(d, state.fn)) ui.setStatus("info", emptyPeriodMessage(s.meta.mode));
      else ui.setStatus(null);
    }
  }
  refreshExport();
}

async function load() {
  const range = inputs();
  const id = ++state.reqId; // buat ngabaikan respons lama kalau user ganti tanggal cepat-cepat
  state.status = "loading";
  ui.setStatus("loading", "Loading data…");
  render();
  try {
    const snapshot = await fetchSnapshot(range);
    if (id !== state.reqId) return;
    state.snapshot = snapshot;
    state.status = "ready";
  } catch (err) {
    if (id !== state.reqId) return;
    state.snapshot = null; // jangan tampilkan angka lama kalau request gagal
    state.status = "error";
    ui.setStatus("error", err.message, { retry: true });
  }
  render();
}

const today = () => localIsoDate(new Date());

function onDateChange() {
  ui.setPreset(matchPreset(startInput.value, endInput.value, today()));
  const error = validateRange(startInput.value, endInput.value);
  if (error) { ui.setStatus("error", error); refreshExport(); return; }
  load();
}

function reset() {
  startInput.value = DEFAULT_START;
  endInput.value = DEFAULT_END;
  ui.setPreset("term");
  load();
}

function onPresetChange(e) {
  const range = presetRange(e.target.value, today());
  if (!range) return; // "Custom range": biarkan user isi tanggal sendiri
  startInput.value = range.start;
  endInput.value = range.end;
  onDateChange();
}

function exportCsv() {
  if (!canExport({ status: state.status, snapshot: state.snapshot, inputs: inputs() })) return;
  downloadCsv(reportFilename(state.snapshot), buildReportCsv(state.snapshot));
}

function printReport() {
  if (!canExport({ status: state.status, snapshot: state.snapshot, inputs: inputs() })) return;
  document.getElementById("print-report").innerHTML = buildPrintableHtml(state.snapshot);
  const previousTitle = document.title;
  document.title = reportTitle(state.snapshot); // jadi nama file default saat "Save as PDF"
  window.addEventListener("afterprint", () => { document.title = previousTitle; }, { once: true });
  window.print();
}

// ----- Pasang event -----
document.querySelectorAll(".seg").forEach((b) => b.addEventListener("click", () => { state.fn = b.dataset.fn; render(); }));
[startInput, endInput].forEach((el) => {
  el.addEventListener("input", refreshExport); // begitu tanggal diubah, export langsung dimatikan
  el.addEventListener("change", onDateChange);
});
document.getElementById("preset").addEventListener("change", onPresetChange);
document.getElementById("reset-btn").addEventListener("click", reset);
document.getElementById("export-csv").addEventListener("click", exportCsv);
document.getElementById("export-pdf").addEventListener("click", printReport);
document.getElementById("status").addEventListener("click", (e) => {
  if (e.target.dataset.action === "retry") {
    if (validateRange(startInput.value, endInput.value)) reset(); else load();
  }
});

// ----- Start -----
ui.renderPresetOptions(PRESETS);
ui.setupNavHighlight();
reset();
