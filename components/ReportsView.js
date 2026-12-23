'use client';
import { saveExcel } from '../lib/excel';
import { exportForma } from '../lib/forma';

const HEAD = ['الموقع', 'الأسر', 'الأفراد', 'تعيلها امرأة', 'ذوو الإعاقة', 'أمراض مزمنة', 'للمراجعة'];
const n = (v) => (Number.isFinite(v) ? v : 0);
const row = (name, l) => { const s = (k) => l.reduce((a, f) => a + n(f[k]), 0); return [name, l.length, s('members'), l.filter((f) => f.womanHeaded === 1).length, s('disabled'), s('chronic'), l.filter((f) => f.needsReview).length]; };

export default function ReportsView({ sites, ready }) {
  if (!ready) return <p className="note">جارٍ تحميل كل السجلات…</p>;
  const sorted = [...sites].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const rows = sorted.map((s) => row(s.name, s.list));
  const total = row('الإجمالي', sorted.flatMap((s) => s.list));
  function download() {
    saveExcel('تقرير المواقع.xlsx', [{ name: 'الملخص', head: HEAD, rows: [...rows, total] },
      ...sorted.map((s, i) => ({ name: `${i + 1}- ${s.name}`, title: s.name, head: ['#', 'اسم رب الأسرة', 'رقم الهوية', 'الجوال', 'عدد الأفراد', 'مقيم/نازح'],
        rows: s.list.map((f, j) => [j + 1, f.headName, f.idNo, f.mobile, f.members, f.residency]) }))]).catch((e) => alert('تعذّر التصدير: ' + e.message));
  }
  return (<>
    <div className="pageHead"><h2>التقارير</h2><button className="btn" onClick={() => exportForma(sorted.flatMap((s) => s.list), 'كشف كل المواقع.xlsx').catch((e) => alert('تعذّر التصدير: ' + e.message))}>كشف المؤسسة (كل المواقع)</button>
      <button className="btn" onClick={download}>تصدير Excel (ورقة لكل موقع)</button></div>
    <div className="card" style={{ overflowX: 'auto' }}><table className="org">
      <thead><tr>{HEAD.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{[...rows, total].map((r) => <tr key={r[0]}>{r.map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody>
    </table></div>
  </>);
}
