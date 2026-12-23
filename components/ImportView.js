'use client';
import { useState } from 'react';
import { collection, doc, getDocs, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { prepare, siteIdOf } from '../lib/importer';

export default function ImportView({ existing, ready, onDone }) {
  const [prep, setPrep] = useState(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  async function pick(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setMsg(''); setBusy(true);
    try { setPrep(await prepare(file, new Set(existing.map((f) => f.idNo)))); }
    catch { setMsg('تعذّرت قراءة الملف. تأكد أنه .xlsx بنفس أعمدة النموذج.'); setPrep(null); }
    setBusy(false);
  }
  async function save() {
    setBusy(true); setMsg('');
    try {
      const batchId = Date.now().toString(36); const ops = [];
      // ربط الأسماء بالمواقع الموجودة (قد يكون اسم موقع قد عُدّل)
      const found = (await getDocs(collection(db, 'sites'))).docs.map((d) => ({ id: d.id, name: d.data().name }));
      const idOf = (name) => found.find((s) => s.name === name)?.id || siteIdOf(found.some((s) => s.id === siteIdOf(name)) ? name + '#2' : name);
      prep.sites.forEach((name) => ops.push({ ref: doc(db, 'sites', idOf(name)), data: { name, stats: null, updatedAt: serverTimestamp() }, merge: true }));
      prep.fams.forEach((f) => ops.push({ ref: doc(collection(db, 'families')), data: { ...f, siteId: idOf(f.siteName || 'غير محدد'), importBatch: batchId, createdAt: serverTimestamp() } }));
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(db);
        ops.slice(i, i + 400).forEach((o) => (o.merge ? b.set(o.ref, o.data, { merge: true }) : b.set(o.ref, o.data)));
        await b.commit();
      }
      onDone();
    } catch (e) { setMsg('فشل الحفظ: ' + (e.code || e.message)); }
    setBusy(false);
  }
  return (<>
    <div className="pageHead"><h2>استيراد من Excel</h2></div>
    <div className="drop"><p><b>اختر ملف Excel للموقع</b> (نفس نموذج المواقع)</p><input type="file" accept=".xlsx" onChange={pick} disabled={!ready} />
      {!ready && <p className="note">جارٍ تجهيز فحص التكرار (تحميل الهويات الحالية)…</p>}
      <p className="note">تُستورد كل السجلات. الناقص والمكرر يدخل ويُعلَّم «مراجعة» ولا يُحذف شيء. لا تستورد الملف نفسه مرتين.</p></div>
    {busy && <p className="note">جارٍ المعالجة…</p>}{msg && <div className="err">{msg}</div>}
    {prep && (<>
      <div className="stats">
        <div className="stat"><b>{prep.total}</b><span>أسرة في الملف</span></div>
        <div className="stat"><b>{prep.individuals.toLocaleString('en')}</b><span>فرد</span></div>
        <div className="stat warn"><b>{prep.review}</b><span>بحاجة مراجعة</span></div>
        <div className="stat warn"><b>{prep.dupes}</b><span>هويات مكررة</span></div>
      </div>
      <p className="note">المواقع في الملف: {prep.sites.join('، ')}</p>
      <button className="btn" disabled={busy} onClick={save}>حفظ {prep.total} أسرة في النظام</button>
    </>)}
  </>);
}
