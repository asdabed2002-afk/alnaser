'use client';
import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function LogView({ siteId, notify }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    const c = collection(db, 'auditLog');
    getDocs(siteId ? query(c, where('siteId', '==', siteId)) : query(c, orderBy('at', 'desc'), limit(300)))
      .then((s) => setList(s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)).slice(0, 300)))
      .catch((e) => { setList([]); notify('تعذّر تحميل السجل: ' + (e.code || e.message), true); });
  }, [siteId]);
  return (<>
    <div className="pageHead"><h2>سجل الدخول والعمليات</h2></div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !list.length && <p className="note">لا توجد عمليات مسجّلة بعد.</p>}
    <div className="recList">{(list || []).map((r) => (
      <div key={r.id} className="rec logRow"><b>{r.action}</b><span>{r.detail}</span><span dir="ltr">{r.email}</span>
        <time>{r.at?.seconds ? new Date(r.at.seconds * 1000).toLocaleString('ar-EG') : ''}</time></div>))}</div>
  </>);
}
