'use client';
import { useEffect, useState } from 'react';
import { collection, doc, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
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
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null); // {cid, index (-1 = إضافة), title, m}
  const [busy, setBusy] = useState(false);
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
  async function write(cid, members, msg) {
    setBusy(true);
    try { await updateDoc(doc(db, 'committees', cid), { members }); notify(msg); setForm(null); await load(); }
    catch (x) { notify('تعذّر الحفظ: ' + (x.code || x.message), true); }
    setBusy(false);
  }
  function save() {
    const c = list.find((x) => x.id === form.cid);
    const m = Object.fromEntries(COLS.map(([k]) => [k, t(form.m[k])]));
    if (!m.name || !m.role) return notify('الاسم والتمثيل مطلوبان', true);
    const members = [...c.members];
    if (form.index < 0) members.push(m); else members[form.index] = m;
    write(c.id, members, 'تم الحفظ ✓');
  }
  function remove(c, i) {
    if (confirm(`حذف «${c.members[i].name}» من ${c.name}؟`)) write(c.id, c.members.filter((_, n) => n !== i), 'تم الحذف ✓');
  }
  // نفس ترتيب أعمدة ملف الرفع، حتى يمكن إعادة رفع الملف المصدَّر
  function exportXlsx() {
    let n = 0;
    const head = ['#', 'اسم اللجنة', 'الاسم', 'رقم الهوية', 'واتساب', 'التمثيل', 'المؤهل', 'العمر', 'الجنس', 'السكن الحالي', 'السكن الأصلي', 'الديانة', 'إعاقة', 'مقيم / نازح'];
    const rows = list.flatMap((c) => c.members.map((m) => [++n, c.name, m.name, m.idNo, m.mobile, m.role, m.degree, m.age, m.sex, m.home, m.origin, '', m.disability, m.residency]));
    const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
    ws['!cols'] = head.map((_, i) => ({ wch: i === 1 || i === 2 ? 30 : 15 }));
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, 'الهيكل الإداري');
    XLSX.writeFile(wb, 'الهيكل الإداري.xlsx');
  }
  const all = list || [];
  const admin = all.find((c) => c.name.includes('الادارية') || c.name.includes('الإدارية'));
  const dataC = all.find((c) => c.name.includes('البيانات'));
  const lead = [
    ['ممثل المنطقة', admin?.members.find((m) => m.role.includes('ممثل المنطقة'))],
    ['نائبة مدير المنطقة', admin?.members.find((m) => m.role.includes('نائب'))],
    ['ممثل لجنة البيانات', dataC?.members.find((m) => m.role.includes('ممثل'))],
  ].filter(([, m]) => m);
  const others = all;
  const shown = others.find((c) => c.id === open);
  return (<>
    <div className="pageHead"><h2>الهيكل الإداري {list && <span className="count">{list.length}</span>}</h2>
      <div className="orgActions">
        {all.length > 0 && <button type="button" className="btn" onClick={exportXlsx}>تصدير Excel</button>}
        {canEdit && <label className="btn">رفع ملف الهيكل (Excel)<input type="file" accept=".xlsx" hidden onChange={pick} /></label>}
      </div></div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !list.length && <p className="note">لا توجد لجان بعد. يرفع مدير المنطقة ملف Excel من زر «رفع ملف الهيكل».</p>}
    {lead.length > 0 && (
      <section className="orgLead" aria-label="الإدارة">
        {lead.map(([title, m]) => (
          <div key={title} className="orgBoss"><small>{title}</small><b>{m.name}</b>{m.mobile && <a href={'tel:' + m.mobile} dir="ltr">{m.mobile}</a>}</div>
        ))}
      </section>)}
    <div className="orgGrid">
      {others.map((c) => {
        const head = c.members.find((m) => m.role.includes('ممثل'));
        return (
          <button key={c.id} type="button" className="orgCard" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
            <b>{c.name}</b><span>{head ? head.name : 'بدون ممثل'}</span><small>عدد الأعضاء: {c.members.length}</small>
          </button>);
      })}
    </div>
    {shown && (
      <section className="orgPanel">
        <h3>{shown.name}</h3>
        {canEdit && <button type="button" className="btn" onClick={() => setForm({ cid: shown.id, index: -1, title: 'إضافة عضو', m: { role: 'عضو' } })}>إضافة عضو</button>}
        {shown.members.map((m, i) => (
          <article key={i}>
            <header><b>{m.name}</b><em>{m.role}</em>
              {canEdit && <span className="orgTools">
                <button type="button" onClick={() => setForm({ cid: shown.id, index: i, title: 'تعديل ' + m.name, m: { ...m } })}>تعديل</button>
                <button type="button" onClick={() => setForm({ cid: shown.id, index: i, title: 'استبدال ' + m.name, m: { role: m.role } })}>استبدال</button>
                <button type="button" className="danger" disabled={busy} onClick={() => remove(shown, i)}>حذف</button>
              </span>}
            </header>
            <dl>{COLS.slice(2).filter(([k]) => m[k]).map(([k, l]) => <div key={k}><dt>{l}</dt><dd>{m[k]}</dd></div>)}</dl>
          </article>))}
      </section>)}
    {form && (
      <div className="orgModal" role="dialog" aria-modal="true" aria-label={form.title}>
        <div>
          <h3>{form.title}</h3>
          <div className="orgFields">{COLS.map(([k, l]) => (
            <label key={k}>{l}<input value={form.m[k] || ''} list={k === 'role' ? 'roles' : undefined} onChange={(e) => setForm({ ...form, m: { ...form.m, [k]: e.target.value } })} /></label>))}</div>
          <datalist id="roles">{['ممثل المنطقة', 'نائبة مدير منطقة', 'ممثل اللجنة', 'عضو'].map((r) => <option key={r} value={r} />)}</datalist>
          <div className="orgActions"><button type="button" className="btn" disabled={busy} onClick={save}>حفظ</button><button type="button" className="orgCancel" onClick={() => setForm(null)}>إلغاء</button></div>
        </div>
      </div>)}
  </>);
}
