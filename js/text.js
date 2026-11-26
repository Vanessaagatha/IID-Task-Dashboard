// text.js: helper kecil untuk teks. escapeHtml PENTING: semua teks dinamis yang masuk innerHTML harus lewat sini.
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
export const formatNumber = (n) => Number(n).toLocaleString("en-US");
export const formatPercent = (rate) => rate.toFixed(1) + "%";
export function formatDate(iso) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
