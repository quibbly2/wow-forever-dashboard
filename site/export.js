// ---------- CSV download ----------
// A "CSV" button above each main table saves the rows it shows right now (after filters, sort and
// "show more") as a .csv file that Excel, Google Sheets or Numbers can open. Cells are saved as they read
// on screen, so prices stay in gold/silver/copper ("1g 50s").
const CSV_TABLES = {
  "price-table": "prices", "spread-table": "flips", "gap-table": "faction-gaps", "craft-table": "crafting",
  "invest-table": "invest", "riser-table": "steady-risers", "sec-table": "sectors", "pn-table": "patch-notes",
  "tr-log-table": "trade-log",
};
// Sort arrows, stars and other marks that are buttons or decoration, not data.
const CSV_STRIP = /[▲▼▴▾▸◂►◄★☆⤓↗↘]/g;

function csvCell(el) {
  const t = (el.innerText || "").replace(CSV_STRIP, "").replace(/\s+/g, " ").trim();
  return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) && !/^[-+]?\d/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
function csvRows(table) {
  return [...table.querySelectorAll("tr")]
    .filter(tr => !tr.hidden && tr.offsetParent !== null && tr.cells.length > 1)
    .map(tr => [...tr.cells].map(csvCell).join(","));
}
function csvDownload(id) {
  const table = document.getElementById(id);
  const rows = table ? csvRows(table) : [];
  if (rows.length < 2) { alertCsv(table, "Nothing to save: the table has no rows right now."); return; }
  const day = new Date().toISOString().slice(0, 10);
  // The byte-order mark makes Excel read the file as UTF-8 (item names, "·", "–").
  const blob = new Blob(["﻿" + rows.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `wf-ah-${CSV_TABLES[id]}-${day}.csv` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
// A short note next to the button instead of a browser alert box.
function alertCsv(table, msg) {
  const bar = table?.closest(".scroll")?.previousElementSibling;
  const note = bar?.querySelector(".csv-msg");
  if (!note) return;
  note.textContent = msg;
  setTimeout(() => { note.textContent = ""; }, 4000);
}

for (const id of Object.keys(CSV_TABLES)) {
  const wrap = document.getElementById(id)?.closest(".scroll");
  if (!wrap) continue;
  const bar = document.createElement("div");
  bar.className = "csv-bar";
  bar.innerHTML = `<span class="csv-msg dim" role="status"></span><button type="button" class="fk csv-btn"
    title="Save the rows shown in this table as a CSV file (opens in Excel or Google Sheets)">CSV</button>`;
  bar.querySelector("button").addEventListener("click", () => csvDownload(id));
  wrap.before(bar);
}
