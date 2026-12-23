// تعبئة فورمة المؤسسة (public/forma.xlsx) كما هي: نفس العناوين والأعمدة والتنسيق
import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { download } from './excel';

const AREA = 'النصر الغربي';
const key = (v) => String(v ?? '').replace(/\s+/g, '');
const num = (v) => (Number.isFinite(v) ? v : '');
const sum = (a, keys) => (keys.some((k) => Number.isFinite(a?.[k])) ? keys.reduce((t, k) => t + (a[k] || 0), 0) : '');
const M = ['m0_2', 'm2_6', 'm6_11', 'm11_18', 'm18_60', 'm60'];
const F = M.map((k) => 'f' + k.slice(1));

export async function fillForma(buffer, list, codes = {}) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  const styles = Array.from({ length: 30 }, (_, i) => ({ ...ws.getRow(2).getCell(i + 1).style }));
  const sorted = [...list].sort((a, b) => (a.siteName || '').localeCompare(b.siteName || '', 'ar') || (a.headName || '').localeCompare(b.headName || '', 'ar'));
  sorted.forEach((f, i) => {
    const a = f.ages;
    // الأعمدة التي لا يخزنها النظام (أقل من 5 و3 سنوات، تاريخ النزوح) تبقى فارغة
    const values = [i + 1, AREA, f.siteName, codes[key(f.siteName)] || '', f.headName, f.idNo, f.sex, f.marital, f.spouseName, f.spouseId,
      num(f.womanHeaded), num(f.childHeaded), f.mobile, f.mobile2, f.origin, num(f.members), sum(a, M), sum(a, F),
      num(f.disabled), num(f.injured), sum(a, ['m60', 'f60']), num(f.chronic), '', '', num(f.unaccompanied), sum(a, ['f18_60', 'f60']),
      num(f.pregnant), '', f.shelter, f.residency];
    const row = ws.getRow(i + 2);
    values.forEach((v, c) => { const cell = row.getCell(c + 1); cell.value = v ?? ''; cell.style = styles[c]; });
  });
  return wb.xlsx.writeBuffer();
}

export async function exportForma(list, filename) {
  const res = await fetch('/forma.xlsx');
  if (!res.ok) throw new Error('ملف الفورمة غير موجود');
  const codes = {};
  try { (await getDocs(collection(db, 'delegates'))).forEach((d) => (codes[key(d.data().name)] = d.data().code)); } catch {}
  download(await fillForma(await res.arrayBuffer(), list, codes), filename);
}
