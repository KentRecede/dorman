// Downloads a table as a .csv file that opens cleanly in Excel / Google Sheets.
export function downloadCsv(filename, rows) {
  const cell = (value) => {
    let s = String(value ?? '');
    // A leading = + - @ makes spreadsheets treat text as a formula; neutralise it.
    if (typeof value === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((row) => row.map(cell).join(',')).join('\r\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
