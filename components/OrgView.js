'use client';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, getDocsFromCache, serverTimestamp, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { COMMITTEES, ROLES, parseOrg, exportMembers, memberId } from '../lib/org';
import { Icon } from './Icons';

const EMPTY = { committee: COMMITTEES[0], name: '', role: 'عضو', idNo: '', phone: '', qualification: '', age: '', sex: 'ذكر', residenceNow: '', residenceOrigin: '', residency: 'مقيم' };
const FIELDS = [['name', 'الاسم رباعي'], ['idNo', 'رقم الهوية'], ['phone', 'الجوال / واتساب'], ['qualification', 'المؤهل العلمي'], ['age', 'العمر'], ['residenceNow', 'السكن الحالي'], ['residenceOrigin', 'السكن الأصلي']];

export default function OrgView({ notify, initialQ }) {
  const [list, setList] = useState([]); const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(initialQ || ''); const [form, setForm] = useState(null); const [prep, setPrep] = useState(null); const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ref = collection(db, 'committeeMembers'); const map = (s) => s.docs.map((d) => ({ _id: d.id, ...d.data() }));
    (async () => {
      try { const c = await getDocsFromCache(ref); if (c.docs.length) { setList(map(c)); setLoading(false); } } catch {}
      try { setList(map(await getDocs(ref))); } catch (e) { notify('تعذّر تحميل الهيكل: ' + (e.code || e.message), true); }
      setLoading(false);
    })();
  }, [notify]);

  const groups = useMemo(() => {
    const ok = (m) => !q || `${m.name} ${m.idNo} ${m.phone} ${m.committee}`.includes(q.trim());
    const names = [...COMMITTEES, ...new Set(list.map((m) => m.committee).filter((c) => !COMMITTEES.includes(c)))];
    return names.map((c) => ({ name: c, members: list.filter((m) => m.committee === c && ok(m)).sort((a, b) => (a.role === 'ممثل اللجنة' ? -1 : 0) - (b.role === 'ممثل اللجنة' ? -1 : 0)) }));
  }, [list, q]);
  const women = list.filter((m) => m.sex === 'انثى').length;

  async function pick(e) {
    const f = e.target.files?.[0]; if (!f) return;
    try { setPrep(await parseOrg(f)); } catch { notify('تعذّرت قراءة الملف', true); }
    e.target.value = '';
  }
  async function importAll() {
    setBusy(true);
    try {
      for (let i = 0; i < prep.length; i += 400) {
        const b = writeBatch(db);
        prep.slice(i, i + 400).forEach((m) => b.set(doc(db, 'committeeMembers', m.idNo ? memberId(m.idNo) : doc(collection(db, 'committeeMembers')).id), { ...m, updatedAt: serverTimestamp() }, { merge: true }));
        await b.commit();
      }
      setList((l) => { const ids = new Set(prep.map((m) => memberId(m.idNo))); return [...l.filter((x) => !ids.has(x._id)), ...prep.map((m) => ({ _id: memberId(m.idNo), ...m }))]; });
      notify(`تم استيراد ${prep.length} عضو ✓`); setPrep(null);
    } catch (e) { notify('فشل الاستيراد: ' + (e.code || e.message), true); }
    setBusy(false);
  }
  function save() {
    const m = { ...form, name: form.name.trim(), idNo: form.idNo.replace(/\D/g, ''), age: form.age === '' ? null : Number(form.age) };
    if (!m.name) return notify('اكتب اسم العضو', true);
    const id = form._id || (m.idNo ? memberId(m.idNo) : doc(collection(db, 'committeeMembers')).id);
    const { _id, ...data } = m;
    setList((l) => [...l.filter((x) => x._id !== id), { _id: id, ...data }]);
    setDoc(doc(db, 'committeeMembers', id), { ...data, updatedAt: serverTimestamp() }, { merge: true }).catch((e) => notify('تعذّر الحفظ: ' + (e.code || e.message), true));
    notify('تم الحفظ بنجاح ✓'); setForm(null);
  }
  function del(m) {
    if (!confirm(`حذف «${m.name}» من ${m.committee}؟`)) return;
    setList((l) => l.filter((x) => x._id !== m._id));
    deleteDoc(doc(db, 'committeeMembers', m._id)).catch((e) => notify('تعذّر الحذف: ' + (e.code || e.message), true)); notify('تم الحذف بنجاح');
  }

  return (<>
    <div className="pageHead"><div><h2>الهيكل التنظيمي للجان</h2><p className="note">{COMMITTEES.length} لجنة • {list.length} عضو • {women} من النساء</p></div>
      <div className="row">
        <label className="btn ghost sm filebtn">استيراد من Excel<input type="file" accept=".xlsx" hidden onChange={pick} /></label>
        <button className="btn ghost sm" disabled={!list.length} onClick={() => exportMembers(list)}>تصدير Excel</button>
        <button className="btn" onClick={() => setForm({ ...EMPTY })}><Icon n="plus" s={16} /> إضافة عضو</button></div></div>

    {prep && <div className="card"><b>سيتم استيراد {prep.length} عضو في {new Set(prep.map((m) => m.committee)).size} لجنة.</b>
      <p className="note">الأعضاء الموجودون (بنفس رقم الهوية) يُحدَّثون ولا يتكررون. لا تُستورد خانتا الديانة وحالة الإعاقة.</p>
      <div className="row"><button className="btn" disabled={busy} onClick={importAll}>{busy ? 'جارٍ الحفظ…' : 'تأكيد الاستيراد'}</button><button className="btn ghost" onClick={() => setPrep(null)}>إلغاء</button></div></div>}

    <input className="search" style={{ marginBottom: 16, width: '100%', maxWidth: 380 }} placeholder="بحث بالاسم أو الهوية أو الجوال" value={q} onChange={(e) => setQ(e.target.value)} />
    {loading && <p className="note">جارٍ التحميل…</p>}
    {!loading && !list.length && <p className="note">لا يوجد أعضاء بعد. اضغط «استيراد من Excel» واختر ملف الهيكل التنظيمي.</p>}
    <div className="orgGrid">{groups.filter((g) => g.members.length || !q).map((g) => (
      <div className="card org" key={g.name}>
        <div className="commHead"><h3>{g.name}</h3><span className="pill ok">{g.members.length} عضو</span></div>
        {!g.members.length && <p className="note">لا يوجد أعضاء.</p>}
        {g.members.map((m) => (<div className="mem" key={m._id}>
          <div className="memInfo"><b>{m.name}</b> {m.role === 'ممثل اللجنة' && <span className="tag">ممثل اللجنة</span>}
            <div className="note">{[m.qualification, m.age && `${m.age} سنة`, m.residency].filter(Boolean).join(' • ')}</div>
            {m.phone && <a className="wa" href={`https://wa.me/972${m.phone.replace(/^0/, '')}`} target="_blank" rel="noreferrer" dir="ltr">{m.phone}</a>}</div>
          <div className="acts"><button className="iconBtn" title="تعديل" onClick={() => setForm({ ...m, age: m.age ?? '' })}><Icon n="edit" s={15} /></button>
            <button className="iconBtn dangerI" title="حذف" onClick={() => del(m)}><Icon n="trash" s={15} /></button></div>
        </div>))}
      </div>))}</div>

    {form && <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}><div className="modal">
      <header><h3>{form._id ? 'تعديل عضو' : 'إضافة عضو'}</h3><button className="x" onClick={() => setForm(null)}>×</button></header>
      <div className="formGrid">
        <label>اللجنة<select value={form.committee} onChange={(e) => setForm({ ...form, committee: e.target.value })}>{COMMITTEES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>الصفة<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{ROLES.map((c) => <option key={c}>{c}</option>)}</select></label>
        {FIELDS.map(([k, l]) => <label key={k}>{l}<input value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}
        <label>الجنس<select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}><option>ذكر</option><option>انثى</option></select></label>
        <label>مقيم / نازح<select value={form.residency} onChange={(e) => setForm({ ...form, residency: e.target.value })}><option>مقيم</option><option>نازح</option></select></label>
      </div>
      <footer><span style={{ flex: 1 }} /><button className="btn ghost" onClick={() => setForm(null)}>إلغاء</button><button className="btn" onClick={save}>حفظ</button></footer>
    </div></div>}
  </>);
}
