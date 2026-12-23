import { saveExcel } from './excel';
import { FLAGS } from './importer';

export function exportFamilies(list, filename = 'الأسر.xlsx') {
  const rows = list.map((f, i) => ({
    '#': i + 1,
    'الموقع': f.siteName, 'اسم ربّ الأسرة': f.headName, 'رقم الهوية': f.idNo, 'الجنس': f.sex,
    'الحالة الاجتماعية': f.marital, 'اسم الزوجة': f.spouseName, 'هوية الزوجة': f.spouseId,
    'الجوال': f.mobile, 'جوال بديل': f.mobile2, 'المكان الأصلي': f.origin,
    'عدد الأفراد': f.members, 'ذوو الإعاقة': f.disabled, 'أمراض مزمنة': f.chronic,
    'مقيم/نازح': f.residency, 'الحالة': f.needsReview ? 'مراجعة' : 'سليم',
    'الملاحظات': (f.flags || []).map((k) => FLAGS[k]).join(' | '),
  }));
  if (!rows.length) return;
  saveExcel(filename, [{ name: 'الأسر', title: filename.replace('.xlsx', ''), head: Object.keys(rows[0]), rows: rows.map(Object.values) }])
    .catch((e) => alert('تعذّر التصدير: ' + e.message));
}

// PDF: نفتح نافذة طباعة بترويسة رسمية، والمتصفح يحفظها PDF بخط عربي سليم
export function exportPdf(list, title = 'كشف الأسر') {
  const w = window.open('', '_blank');
  const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const body = list.map((f, i) => `<tr><td>${i + 1}</td><td>${esc(f.headName)}</td><td>${esc(f.idNo)}</td><td>${esc(f.mobile)}</td><td>${f.members ?? ''}</td><td>${esc(f.siteName)}</td></tr>`).join('');
  w.document.write(`<html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${title}</title>
  <style>body{font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;padding:24px}h1{margin:0}p{color:#555;margin:4px 0 16px}
  table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #999;padding:5px 7px;text-align:right}th{background:#eee}</style></head>
  <body><h1>لجنة النصر الغربي - اكتد</h1><p>${title} — تاريخ الإصدار ${new Date().toLocaleDateString('ar-EG')} — العدد ${list.length}</p>
  <table><thead><tr><th>#</th><th>ربّ الأسرة</th><th>الهوية</th><th>الجوال</th><th>الأفراد</th><th>الموقع</th></tr></thead><tbody>${body}</tbody></table>
  <script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
}
