// تصدير Excel منسق: عنوان، ترويسة ملونة، حدود، صفوف متناوبة، تثبيت وفلترة، وإعداد للطباعة
export async function saveExcel(filename, sheets) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const line = { style: 'thin', color: { argb: 'FFC9BFA8' } };
  const used = new Set();
  for (const { name, title, head, rows } of sheets) {
    const base = name.replace(/[\\/?*:[\]]/g, ' ').slice(0, 28) || 'ورقة';
    let tab = base; for (let i = 2; used.has(tab); i++) tab = `${base} ${i}`; used.add(tab);
    const ws = wb.addWorksheet(tab, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:2' } });
    ws.addRow([`لجنة النصر الغربي - اكتد — ${title || name} (${new Date().toLocaleDateString('en-GB')})`]);
    ws.mergeCells(1, 1, 1, head.length);
    ws.addRow(head);
    rows.forEach((r) => ws.addRow(r.map((v) => v ?? '')));
    ws.eachRow((row, n) => {
      row.height = n === 1 ? 32 : n === 2 ? 26 : 20;
      for (let c = 1; c <= head.length; c++) {
        const cell = row.getCell(c);
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: n === 2, readingOrder: 'rtl' };
        cell.border = { top: line, bottom: line, left: line, right: line };
        cell.font = { name: 'Arial', size: n === 1 ? 15 : 11, bold: n <= 2, color: { argb: n <= 2 ? 'FFFFFFFF' : 'FF14241D' } };
        if (n === 1) cell.fill = fill('FF17362A'); else if (n === 2) cell.fill = fill('FF8A6A2F'); else if (n % 2 === 0) cell.fill = fill('FFF6F1E6');
      }
    });
    head.forEach((h, i) => { ws.getColumn(i + 1).width = Math.min(45, Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length)) + 5); });
    ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: head.length } };
  }
  download(await wb.xlsx.writeBuffer(), filename);
}

export function download(data, filename) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
