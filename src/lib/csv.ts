type Cell = string | number | null | undefined;

export function encodeCsv(rows: readonly (readonly Cell[])[]): string {
  return rows.map((row) => row.map((value) => {
    const cell = String(value ?? '');
    const safe = typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(cell)
      && !/^-?\d+(?:\.\d+)?$/.test(cell) ? "'" + cell : cell;
    return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
  }).join(',')).join('\r\n');
}

export function downloadCsv(filename: string, rows: readonly (readonly Cell[])[]): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF', encodeCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
