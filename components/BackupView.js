'use client';
import { useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { saveExcel } from '../lib/excel';
import { logAction } from '../lib/log';

const NAMES = ['sites', 'families', 'requests', 'delegates', 'committees', 'meetings', 'equipment', 'nominations', 'nominationRequests', 'users', 'auditLog'];

export default function BackupView({ notify }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [lastAt, setLastAt] = useState(() => { try { return localStorage.getItem('lastBackup') || ''; } catch { return ''; } });
  async function run() {
    setBusy(true); setResult(null);
    const data = {}; const failed = [];
    for (const n of NAMES) {
      try { data[n] = (await getDocs(collection(db, n))).docs.map((d) => ({ id: d.id, ...d.data() })); } catch { failed.push(n); }
    }
    try {
      const day = new Date().toLocaleDateString('en-CA');
      const json = JSON.stringify({ createdAt: new Date().toISOString(), failed, data }, null, 1);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `نسخة احتياطية ${day}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      if (data.families?.length) await saveExcel(`الأسر ${day}.xlsx`, [{ name: 'الأسر', head: ['الموقع', 'رب الأسرة', 'رقم الهوية', 'الزوج/ة', 'هوية الزوج/ة', 'الجوال', 'عدد الأفراد', 'الإقامة'],
        rows: data.families.map((f) => [f.siteName, f.headName, f.idNo, f.spouseName, f.spouseId, f.mobile, f.members, f.residency]) }]);
      const now = new Date().toLocaleString('ar-EG'); setLastAt(now); try { localStorage.setItem('lastBackup', now); } catch {}
      setResult({ counts: Object.entries(data).map(([n, l]) => `${n}: ${l.length}`), failed });
      logAction('نسخة احتياطية', `${data.families?.length || 0} أسرة`);
    } catch (e) { notify('تعذّرت النسخة: ' + e.message, true); }
    setBusy(false);
  }
  return (<>
    <div className="pageHead"><h2>النسخ الاحتياطي</h2><div className="orgActions"><button type="button" className="btn" disabled={busy} onClick={run}>{busy ? 'جارٍ التجهيز…' : 'تنزيل نسخة الآن'}</button></div></div>
    <p className="note">ينزل ملفان: نسخة كاملة (JSON) وكشف الأسر (Excel). احفظهما في مكان آمن ولا تشاركهما، فيهما بيانات الأسر.</p>
    <p className="note">آخر نسخة من هذا الجهاز: {lastAt || 'لا يوجد'}</p>
    {result && <div className="card"><p dir="ltr">{result.counts.join(' • ')}</p>
      {result.failed.length > 0 && <p className="err">لم تُنسخ (لا صلاحية أو خطأ): {result.failed.join('، ')}</p>}</div>}
  </>);
}
