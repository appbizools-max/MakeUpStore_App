/**
 * Unified Report Export Engine
 * Supports Excel (.xlsx), CSV (CWE-1236 formula-sanitized), and PDF (clean printable report).
 */
import * as XLSX from 'xlsx';

/**
 * CWE-1236: Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR)
 */
export function sanitizeExportCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  const str = String(val);
  if (/^[=+\-@\t\r]/.test(str.trim())) {
    return `'${str}`;
  }
  return str;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportReportToExcel({ title, fileName, columns, rows, metadata = {} }) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { success: false, message: 'No rows available to export for the current filters.' };
  }

  const sheetRows = rows.map(row => {
    const out = {};
    columns.forEach(col => {
      const rawVal = typeof col.exportValue === 'function' ? col.exportValue(row) : row[col.key];
      out[col.label] = sanitizeExportCell(rawVal);
    });
    return out;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  ws['!cols'] = columns.map(col => ({ wch: Math.max(14, (col.label?.length || 12) + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, (title || 'Report').slice(0, 31));

  if (Object.keys(metadata).length > 0) {
    const metaRows = Object.entries(metadata).map(([k, v]) => ({
      Parameter: sanitizeExportCell(k),
      Value: sanitizeExportCell(v)
    }));
    const metaWs = XLSX.utils.json_to_sheet(metaRows);
    metaWs['!cols'] = [{ wch: 24 }, { wch: 44 }];
    XLSX.utils.book_append_sheet(wb, metaWs, 'Report_Filters');
  }

  const safeName = `${fileName || 'Salbeau_Report'}_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(wb, safeName);
  return { success: true, fileName: safeName, count: rows.length };
}

export function exportReportToCSV({ fileName, columns, rows }) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { success: false, message: 'No rows available to export for the current filters.' };
  }

  const headerLine = columns.map(c => `"${String(c.label).replace(/"/g, '""')}"`).join(',');
  const dataLines = rows.map(row =>
    columns.map(col => {
      const rawVal = typeof col.exportValue === 'function' ? col.exportValue(row) : row[col.key];
      const safe = String(sanitizeExportCell(rawVal)).replace(/"/g, '""');
      return `"${safe}"`;
    }).join(',')
  );

  const csvContent = '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = `${fileName || 'Salbeau_Report'}_${new Date().toISOString().split('T')[0]}.csv`;
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { success: true, fileName: safeName, count: rows.length };
}

export function exportReportToPDF({ title, subtitle = '', columns, rows, summary = [] }) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { success: false, message: 'No rows available to export for the current filters.' };
  }

  const win = typeof window !== 'undefined' ? window.open('', '_blank', 'width=1100,height=800') : null;
  if (!win) {
    return { success: false, message: 'Pop-up blocked. Please allow pop-ups to generate PDF.' };
  }

  const summaryHtml = summary.length > 0
    ? `<div class="summary">${summary.map(s => `<div class="sum-item"><div class="sum-lbl">${escapeHtml(s.label)}</div><div class="sum-val">${escapeHtml(s.value)}</div></div>`).join('')}</div>`
    : '';

  const theadHtml = `<tr>${columns.map(c => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr>`;
  const tbodyHtml = rows.slice(0, 1500).map(row =>
    `<tr>${columns.map(col => {
      const val = typeof col.exportValue === 'function' ? col.exportValue(row) : row[col.key];
      return `<td>${escapeHtml(val ?? '')}</td>`;
    }).join('')}</tr>`
  ).join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #111827; font-size: 11px; margin: 0; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 12px; }
    .hdr h1 { margin: 0; font-size: 16px; }
    .hdr p { margin: 2px 0 0; color: #4B5563; font-size: 11px; }
    .summary { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
    .sum-item { border: 1px solid #E5E7EB; border-radius: 6px; padding: 6px 10px; min-width: 110px; }
    .sum-lbl { font-size: 9px; text-transform: uppercase; color: #6B7280; font-weight: bold; }
    .sum-val { font-size: 13px; font-weight: bold; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #E5E7EB; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #F9FAFB; font-weight: bold; font-size: 10px; text-transform: uppercase; }
    tr:nth-child(even) td { background: #FCFCFD; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>Salbeau Cosmetics — ${escapeHtml(title)}</h1>
      <p>${escapeHtml(subtitle)}</p>
    </div>
    <div>Generated: ${escapeHtml(new Date().toLocaleString('en-IN'))} | Rows: ${rows.length}</div>
  </div>
  ${summaryHtml}
  <table><thead>${theadHtml}</thead><tbody>${tbodyHtml}</tbody></table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
  win.document.close();

  return { success: true, count: rows.length };
}
