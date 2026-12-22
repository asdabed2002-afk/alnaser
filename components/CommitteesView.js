'use client';
import { useEffect, useState } from 'react';
import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db } from '../lib/firebase';

const COLS = [['name', 'الاسم'], ['role', 'التمثيل'], ['idNo', 'رقم الهوية'], ['mobile', 'واتساب'], ['degree', 'المؤهل'], ['age', 'العمر'], ['sex', 'الجنس'], ['home', 'السكن الحالي'], ['origin', 'السكن الأصلي'], ['disability', 'إعاقة'], ['residency', 'مقيم/نازح']];
const t = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

// أعمدة ملف الهيكل: # ، اللجنة، الاسم، الهوية، الواتساب، التمثيل، المؤهل، العمر، الجنس، السكن، الأصلي، الديانة (لا تُخزَّن)، الإعاقة، مقيم/نازح
async function parse(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const map = new Map();
  rows.filter((r) => Number(r[0]) && t(r[1]) && t(r[2])).forEach((r) => {
    const c = t(r[1]).replace(/^اللجنة الصحة$/, 'لجنة الصحة');
    if (!map.has(c)) map.set(c, []);
    map.get(c).push({ name: t(r[2]), idNo: t(r[3]), mobile: t(r[4]), role: t(r[5]), degree: t(r[6]), age: t(r[7]), sex: t(r[8]), home: t(r[9]), origin: t(r[10]), disability: t(r[12]), residency: t(r[13]) });
  });
  return [...map].map(([name, members], order) => ({ name, members, order }));
}

export default function CommitteesView({ canEdit, notify }) {
  const [list, setList] = useState(null);
  const load = async () => {
    try { const sn = await getDocs(collection(db, 'committees')); setList(sn.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.order - b.order)); }
    catch (e) { setList([]); notify('تعذّر تحميل اللجان: ' + (e.code || e.message), true); }
  };
  useEffect(() => { load(); }, []);
  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    try {
      const data = await parse(file);
      if (!data.length) return notify('لم يُعثر على أعضاء في الملف', true);
      if (!confirm(`سيتم استبدال الهيكل الحالي بـ ${data.length} لجنة. متابعة؟`)) return;
      const b = writeBatch(db);
      (list || []).forEach((c) => b.delete(doc(db, 'committees', c.id)));
      data.forEach((c) => b.set(doc(db, 'committees', 'c' + c.order), c));
      await b.commit(); notify('تم حفظ الهيكل ✓'); load();
    } catch (x) { notify('تعذّر الاستيراد: ' + (x.code || x.message), true); }
  }
  return (<>
    <div className="pageHead"><h2>الهيكل الإداري {list && <span className="count">{list.length}</span>}</h2>
      {canEdit && <label className="btn">رفع ملف الهيكل (Excel)<input type="file" accept=".xlsx" hidden onChange={pick} /></label>}</div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !list.length && <p className="note">لا توجد لجان بعد. يرفع مدير المنطقة ملف Excel من زر «رفع ملف الهيكل».</p>}
    {[...(list || [])].sort((a, b) => b.name.includes('الادارية') - a.name.includes('الادارية')).map((c) => (
      <details key={c.id} open={c.name.includes('الادارية')} className="card" style={{ marginBottom: 10, padding: 14 }}>
        <summary><b>{c.name}</b> <span className="count">{c.members.length}</span> <span className="note">{c.members.filter((m) => /ممثل|مدير/.test(m.role)).map((m) => `${m.role}: ${m.name}`).join(' • ')}</span></summary>
        <div style={{ overflowX: 'auto' }}><table className="org"><thead><tr>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
          <tbody>{c.members.map((m, i) => <tr key={i}>{COLS.map(([k]) => <td key={k}>{m[k]}</td>)}</tr>)}</tbody></table></div>
      </details>))}
  </>);
}
