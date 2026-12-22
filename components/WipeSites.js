'use client';
import { useState } from 'react';
import { collection, getDocsFromServer, writeBatch } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db } from '../lib/firebase';

export default function WipeSites({ onDone }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  async function wipe() {
    if (prompt('سيتم حذف كل المواقع وكل الأسر نهائياً. للتأكيد اكتب: حذف') !== 'حذف') return;
    setBusy(true); setMsg('');
    try {
      // من الخادم مباشرة حتى لا تبقى سجلات غير محمّلة
      const [fams, sites] = await Promise.all(['families', 'sites'].map((c) => getDocsFromServer(collection(db, c))));
      if (fams.size) {
        const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fams.docs.map((d) => {
          const { createdAt, updatedAt, ...f } = d.data();
          return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v && typeof v === 'object' ? JSON.stringify(v) : v]));
        })), 'نسخة احتياطية');
        XLSX.writeFile(wb, `نسخة احتياطية قبل الحذف ${new Date().toISOString().slice(0, 10)}.xlsx`);
      }
      const refs = [...fams.docs, ...sites.docs].map((d) => d.ref);
      for (let i = 0; i < refs.length; i += 400) {
        const b = writeBatch(db); refs.slice(i, i + 400).forEach((r) => b.delete(r)); await b.commit();
      }
      await onDone();
    } catch (e) { setMsg('لم يكتمل الحذف: ' + (e.code || e.message)); }
    setBusy(false);
  }
  return (
    <div className="drop" style={{ marginTop: 24, borderColor: '#e8b4b8' }}>
      <p><b>حذف كل المواقع والأسر</b> (قبل إعادة استيراد البيانات الصحيحة)</p>
      <p className="note">تُنزَّل نسخة احتياطية Excel من الأسر أولاً. الهيكل الإداري وحسابات المستخدمين لا تتأثر.</p>
      <button type="button" className="btn" style={{ background: '#b3202a' }} disabled={busy} onClick={wipe}>{busy ? 'جارٍ الحذف…' : 'حذف الكل'}</button>
      {msg && <div className="err">{msg}</div>}
    </div>);
}
