'use client';
import { useState } from 'react';
import { collection, doc, getDocs, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { prepare, siteIdOf } from '../lib/importer';

export default function ImportView({ existing, ready, onDone }) {
  const [prep, setPrep] = useState(null); const [extra, setExtra] = useState([]); /* أسطر مكررة اختار المستخدم استيرادها */ const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  async function pick(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setMsg(''); setBusy(true);
    try { setExtra([]); setPrep(await prepare(file, new Set(existing.map((f) => f.idNo)))); }
    catch { setMsg('تعذّرت قراءة الملف. تأكد أنه .xlsx بنفس أعمدة النموذج.'); setPrep(null); }
    setBusy(false);
  }
  // التكرار حسب رقم الهوية فقط: موجود بالنظام، أو ورد قبل ذلك في نفس الملف
  const inDb = new Map(existing.filter((f) => f.idNo).map((f) => [f.idNo, f]));
  const first = new Map(); const dups = [];
  (prep?.fams || []).forEach((f) => {
    if (!f.idNo) return;
    const old = inDb.get(f.idNo), prev = first.get(f.idNo);
    if (old) dups.push({ f, where: `موجود بالنظام: ${old.headName} (${old.siteName || 'بدون موقع'})` });
    else if (prev) dups.push({ f, where: `مكرر بالملف مع السطر ${prev.sourceLine}: ${prev.headName}` });
    if (!prev) first.set(f.idNo, f);
  });
  const skip = new Set(dups.map((d) => d.f.sourceLine).filter((l) => !extra.includes(l)));
  const kept = (prep?.fams || []).filter((f) => !skip.has(f.sourceLine));
  const count = {}; kept.forEach((f) => { count[f.idNo] = (count[f.idNo] || 0) + 1; });
  const fams = kept.map((f) => {
    const flags = count[f.idNo] > 1 ? f.flags : f.flags.filter((x) => x !== 'idDupFile');
    return { ...f, flags, needsReview: flags.length > 0 };
  });
  async function save() {
    setBusy(true); setMsg('');
    try {
      const batchId = Date.now().toString(36); const ops = [];
      // ربط الأسماء بالمواقع الموجودة (قد يكون اسم موقع قد عُدّل)
      const found = (await getDocs(collection(db, 'sites'))).docs.map((d) => ({ id: d.id, name: d.data().name }));
      const idOf = (name) => found.find((s) => s.name === name)?.id || siteIdOf(found.some((s) => s.id === siteIdOf(name)) ? name + '#2' : name);
      [...new Set(fams.map((f) => f.siteName).filter(Boolean))].forEach((name) => ops.push({ ref: doc(db, 'sites', idOf(name)), data: { name, stats: null, updatedAt: serverTimestamp() }, merge: true }));
      fams.forEach((f) => ops.push({ ref: doc(collection(db, 'families')), data: { ...f, siteId: idOf(f.siteName || 'غير محدد'), importBatch: batchId, createdAt: serverTimestamp() } }));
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
      <p className="note">تُستورد كل السجلات. الناقص يدخل ويُعلَّم «مراجعة». المكرر برقم الهوية يُعرض عليك ولا يدخل إلا إذا اخترته.</p></div>
    {busy && <p className="note">جارٍ المعالجة…</p>}{msg && <div className="err">{msg}</div>}
    {prep && (<>
      <div className="stats">
        <div className="stat"><b>{prep.total}</b><span>أسرة في الملف</span></div>
        <div className="stat"><b>{prep.individuals.toLocaleString('en')}</b><span>فرد</span></div>
        <div className="stat warn"><b>{prep.review}</b><span>بحاجة مراجعة</span></div>
        <div className="stat warn"><b>{prep.dupes}</b><span>هويات مكررة</span></div>
      </div>
      <p className="note">المواقع في الملف: {prep.sites.join('، ')}</p>
      {dups.length > 0 && (<div className="recList" style={{ marginBottom: 14 }}>
        <p className="err">{dups.length} أسرة مكررة برقم الهوية. لن تُستورد إلا إذا علّمت عليها.</p>
        {dups.map(({ f, where }) => (<label key={f.sourceLine} className="rec">
          <input type="checkbox" checked={extra.includes(f.sourceLine)} onChange={(e) => setExtra(e.target.checked ? [...extra, f.sourceLine] : extra.filter((l) => l !== f.sourceLine))} />{' '}
          <b>{f.headName}</b> • <span dir="ltr">{f.idNo}</span> • سطر {f.sourceLine} — {where}
        </label>))}
      </div>)}
      <button className="btn" disabled={busy || !fams.length} onClick={save}>حفظ {fams.length} أسرة في النظام</button>
    </>)}
  </>);
}
