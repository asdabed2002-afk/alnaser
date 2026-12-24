'use client';
import { useEffect, useState } from 'react';
import { collection, doc, deleteDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db } from '../lib/firebase';
import { saveExcel } from '../lib/excel';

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

// توحيد الهمزات والتاء المربوطة والأرقام العربية لتسهيل البحث
const norm = (v) => t(v).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

export default function CommitteesView({ canEdit, notify, initialSearch = '' }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null); // {cid, index (-1 = إضافة), title, m}
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const load = async () => {
    try { const sn = await getDocs(collection(db, 'committees')); setList(sn.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.order - b.order)); }
    catch (e) { setList([]); notify('تعذّر تحميل اللجان: ' + (e.code || e.message), true); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (initialSearch) setQuery(initialSearch); }, [initialSearch]);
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
    const target = list.find((x) => x.id === form.to);
    if (form.index >= 0 && target && target.id !== c.id) {
      // النقل يُحفظ في اللجنتين معاً أو لا يُحفظ
      members.splice(form.index, 1);
      const b = writeBatch(db);
      b.update(doc(db, 'committees', c.id), { members });
      b.update(doc(db, 'committees', target.id), { members: [...target.members, m] });
      setBusy(true);
      run(async () => { await b.commit(); setForm(null); }, `تم نقل «${m.name}» إلى ${target.name} ✓`).finally(() => setBusy(false));
      return;
    }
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
    saveExcel('الهيكل الإداري.xlsx', [{ name: 'الهيكل الإداري', head, rows }]).catch((e) => notify('تعذّر التصدير: ' + e.message, true));
  }
  async function run(action, msg) {
    try { await action(); notify(msg); await load(); }
    catch (x) { notify('تعذّر الحفظ: ' + (x.code || x.message), true); }
  }
  function askName(title, current = '') {
    const name = t(prompt(title, current));
    if (!name || name === current) return null;
    if (list.some((c) => c.name === name)) { notify('توجد لجنة بهذا الاسم', true); return null; }
    return name;
  }
  function addCommittee() {
    const name = askName('اسم اللجنة الجديدة'); if (!name) return;
    const id = 'c' + Date.now(), order = Math.max(-1, ...list.map((c) => c.order)) + 1;
    run(async () => { await setDoc(doc(db, 'committees', id), { name, order, members: [] }); setOpen(id); }, 'تمت إضافة اللجنة ✓');
  }
  function renameCommittee(c) {
    const name = askName('الاسم الجديد للجنة', c.name);
    if (name) run(() => updateDoc(doc(db, 'committees', c.id), { name }), 'تم تعديل الاسم ✓');
  }
  function removeCommittee(c) {
    if (confirm(`حذف «${c.name}» مع أعضائها (${c.members.length})؟ لا يمكن التراجع.`)) run(async () => { await deleteDoc(doc(db, 'committees', c.id)); setOpen(null); }, 'تم حذف اللجنة ✓');
  }
  const all = list || [];
  // رقم سجل متسلسل لكل عضو، بنفس ترتيب ملف التصدير
  let serial = 0;
  const records = all.flatMap((c) => c.members.map((m, i) => ({ c, m, i, no: ++serial })));
  const q = norm(query);
  const found = q ? records.filter((r) => norm([r.m.name, r.m.idNo, r.m.mobile, r.m.role, r.c.name].join(' ')).includes(q)) : [];
  const admin = all.find((c) => c.name.includes('الادارية') || c.name.includes('الإدارية'));
  const dataC = all.find((c) => c.name.includes('البيانات'));
  const lead = [
    ['ممثل المنطقة', admin?.members.find((m) => m.role.includes('ممثل المنطقة'))],
    ['نائبة مدير المنطقة', admin?.members.find((m) => m.role.includes('نائب'))],
    ['ممثل لجنة البيانات', dataC?.members.find((m) => m.role.includes('ممثل'))],
  ].filter(([, m]) => m);
  const others = all;
  const shown = others.find((c) => c.id === open);
  const card = ({ c, m, i, no }) => (
          <article key={c.id + i}>
            <header><span className="orgNo">{no}</span><b>{m.name}</b><em>{m.role}</em>{q && <em>{c.name}</em>}
              {canEdit && <span className="orgTools">
                <button type="button" onClick={() => setForm({ cid: c.id, index: i, title: 'تعديل ' + m.name, m: { ...m } })}>تعديل</button>
                <button type="button" onClick={() => setForm({ cid: c.id, index: i, title: 'استبدال ' + m.name, m: { role: m.role } })}>استبدال</button>
                <button type="button" className="danger" disabled={busy} onClick={() => remove(c, i)}>حذف</button>
              </span>}
            </header>
            <dl>{COLS.slice(2).filter(([k]) => m[k]).map(([k, l]) => <div key={k}><dt>{l}</dt><dd>{m[k]}</dd></div>)}</dl>
          </article>);
  return (<>
    <div className="pageHead"><h2>الهيكل الإداري {list && <span className="count">{list.length}</span>}</h2>
      <div className="orgActions">
        {all.length > 0 && <button type="button" className="btn" onClick={exportXlsx}>تصدير Excel</button>}
        {canEdit && list && <button type="button" className="btn" onClick={addCommittee}>إضافة لجنة</button>}
        {canEdit && <label className="btn">رفع ملف الهيكل (Excel)<input type="file" accept=".xlsx" hidden onChange={pick} /></label>}
      </div></div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !list.length && <p className="note">لا توجد لجان بعد. يرفع مدير المنطقة ملف Excel من زر «رفع ملف الهيكل».</p>}
    {all.length > 0 && <input type="search" className="orgSearch" aria-label="بحث عن عضو" placeholder={`ابحث بالاسم أو الهوية أو الجوال… (${records.length} سجل)`} value={query} onChange={(e) => setQuery(e.target.value)} />}
    {q && <section className="orgPanel"><h3>نتائج البحث: {found.length}</h3>{found.map(card)}</section>}
    {!q && lead.length > 0 && (
      <section className="orgLead" aria-label="الإدارة">
        {lead.map(([title, m]) => (
          <div key={title} className="orgBoss"><span className="avatar">{m.name.charAt(0)}</span><small>{title}</small><b>{m.name}</b>{m.mobile && <a href={'tel:' + m.mobile} dir="ltr">{m.mobile}</a>}</div>
        ))}
      </section>)}
    {!q && <div className="orgGrid">
      {others.map((c) => {
        const head = c.members.find((m) => m.role.includes('ممثل'));
        return (
          <button key={c.id} type="button" className="orgCard" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
            <i>{others.indexOf(c) + 1}</i><b>{c.name}</b><span>{head ? head.name : 'بدون ممثل'}</span><small>عدد الأعضاء: {c.members.length}</small>
          </button>);
      })}
    </div>}
    {!q && shown && (
      <section className="orgPanel">
        <h3>{shown.name}</h3>
        {canEdit && <button type="button" className="btn" onClick={() => setForm({ cid: shown.id, index: -1, title: 'إضافة عضو', m: { role: 'عضو' } })}>إضافة عضو</button>}
        {canEdit && <span className="orgTools">
          <button type="button" onClick={() => renameCommittee(shown)}>تعديل اسم اللجنة</button>
          <button type="button" className="danger" onClick={() => removeCommittee(shown)}>حذف اللجنة</button>
        </span>}
        {records.filter((r) => r.c.id === shown.id).map(card)}
      </section>)}
    {form && (
      <div className="orgModal" role="dialog" aria-modal="true" aria-label={form.title}>
        <div>
          <h3>{form.title}</h3>
          <div className="orgFields">{form.index >= 0 && (
            <label>اللجنة (غيّرها لنقل العضو)<select value={form.to || form.cid} onChange={(e) => setForm({ ...form, to: e.target.value })}>{all.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>)}{COLS.map(([k, l]) => (
            <label key={k}>{l}<input value={form.m[k] || ''} list={k === 'role' ? 'roles' : undefined} onChange={(e) => setForm({ ...form, m: { ...form.m, [k]: e.target.value } })} /></label>))}</div>
          <datalist id="roles">{['ممثل المنطقة', 'نائبة مدير منطقة', 'ممثل اللجنة', 'عضو'].map((r) => <option key={r} value={r} />)}</datalist>
          <div className="orgActions"><button type="button" className="btn" disabled={busy} onClick={save}>حفظ</button><button type="button" className="orgCancel" onClick={() => setForm(null)}>إلغاء</button></div>
        </div>
      </div>)}
  </>);
}
