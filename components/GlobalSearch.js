'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

const norm = (v) => String(v ?? '').toLocaleLowerCase('ar').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();

export default function GlobalSearch({ profile, role, onChoose }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); setTimeout(() => inputRef.current?.focus(), 30); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    if (!open || norm(term).length < 2 || data || error) return;
    const timer = setTimeout(async () => {
      if (loading) return;
      setLoading(true); setError('');
      try {
        const familyQuery = role === 'site'
          ? query(collection(db, 'families'), where('siteId', '==', profile?.siteId || '__none__'))
          : collection(db, 'families');
        const mine = profile?.siteIds || [];
        const getFamilies = role === 'data'
          ? Promise.all(mine.map((id) => getDocs(query(collection(db, 'families'), where('siteId', '==', id))))).then((l) => ({ docs: l.flatMap((x) => x.docs) }))
          : getDocs(familyQuery);
        const tasks = [getFamilies, getDocs(collection(db, 'sites')).then((x) => (role === 'data' ? { docs: x.docs.filter((d) => mine.includes(d.id)) } : x))];
        if (role === 'admin' || role === 'data' || role === 'datahead') tasks.push(role === 'data' ? Promise.resolve({ docs: [] }) : getDocs(collection(db, 'committees')), getDocs(collection(db, 'delegates')));
        const [familiesSnap, sitesSnap, committeesSnap, delegatesSnap] = await Promise.all(tasks);
        setData({
          families: familiesSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          sites: sitesSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          committees: committeesSnap ? committeesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [],
          delegates: delegatesSnap ? delegatesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [],
        });
      } catch (e) { setError(e.code === 'permission-denied' ? 'لا تملك صلاحية البحث في بعض الأقسام.' : 'تعذّر تحميل نتائج البحث. تحقق من الاتصال ثم أعد المحاولة.'); }
      finally { setLoading(false); }
    }, 220);
    return () => clearTimeout(timer);
  }, [open, term, data, role, profile?.siteId, loading, error]);

  const results = useMemo(() => {
    const q = norm(term); if (!data || q.length < 2) return [];
    const out = [];
    data.families.forEach((f) => {
      const text = [f.headName, f.idNo, f.mobile, f.mobile2, f.spouseName, f.spouseId, f.siteName].join(' ');
      if (norm(text).includes(q)) out.push({ type: 'family', id: f.id, siteId: f.siteId, title: f.headName || 'أسرة بدون اسم', detail: `${f.siteName || 'موقع غير محدد'} · هوية ${f.idNo || '—'} · جوال ${f.mobile || '—'}` });
    });
    data.sites.forEach((s) => { if (norm(s.name).includes(q)) out.push({ type: 'site', id: s.id, title: s.name, detail: 'موقع' }); });
    data.committees.forEach((c) => {
      if (norm(c.name).includes(q)) out.push({ type: 'committee', id: c.id, title: c.name, detail: 'لجنة إدارية' });
      (c.members || []).forEach((m, i) => { if (norm([m.name, m.idNo, m.mobile, m.role, c.name].join(' ')).includes(q)) out.push({ type: 'committee', id: c.id, title: m.name, detail: `${c.name} · ${m.role || 'عضو'}${m.mobile ? ' · ' + m.mobile : ''}` }); });
    });
    data.delegates.forEach((d) => { if (norm([d.name, d.en, d.code, d.delegate, d.mobile].join(' ')).includes(q)) out.push({ type: 'delegate', id: d.id, title: d.name || d.en || d.code, detail: `مندوب المواقع${d.delegate ? ' · ' + d.delegate : ''}${d.mobile ? ' · ' + d.mobile : ''}` }); });
    return out.slice(0, 30);
  }, [data, term]);

  function choose(item) { onChoose({ ...item, searchTerm: term }); setOpen(false); setTerm(''); }
  return <>
    <button type="button" className="globalSearchTrigger" onClick={() => { setOpen(true); setTimeout(() => inputRef.current?.focus(), 30); }}>
      <span className="gsIcon">⌕</span><span>ابحث في جميع أقسام الموقع...</span><kbd>Ctrl K</kbd>
    </button>
    {open && <div className="gsOverlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <section className="gsDialog" role="dialog" aria-modal="true" aria-label="البحث الشامل">
        <div className="gsInputWrap"><span>⌕</span><input ref={inputRef} autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="اكتب اسماً أو رقم هوية أو جوال أو اسم موقع..." /><button type="button" onClick={() => setOpen(false)} aria-label="إغلاق">×</button></div>
        <div className="gsResults">
          {norm(term).length < 2 && <div className="gsHint">اكتب حرفين على الأقل للبحث في الأسر والمواقع{role !== 'site' ? ' واللجان والمندوبين' : ''}.</div>}
          {loading && <div className="gsHint">جارٍ تحميل بيانات البحث...</div>}
          {error && <div className="gsHint gsError">{error} <button type="button" onClick={() => { setData(null); setError(''); }}>إعادة المحاولة</button></div>}
          {data && norm(term).length >= 2 && !loading && !error && !results.length && <div className="gsHint">لا توجد نتائج مطابقة لـ «{term}».</div>}
          {results.map((r, i) => <button type="button" className="gsResult" key={`${r.type}-${r.id}-${i}`} onClick={() => choose(r)}><span className={'gsType ' + r.type}>{r.type === 'family' ? 'أسرة' : r.type === 'site' ? 'موقع' : r.type === 'committee' ? 'هيكل' : 'مندوب'}</span><span className="gsResultText"><b>{r.title}</b><small>{r.detail}</small></span><span className="gsArrow">←</span></button>)}
          {results.length === 30 && <div className="gsHint">يتم عرض أول 30 نتيجة. حدّد البحث أكثر للوصول إلى نتيجة أدق.</div>}
        </div>
        <footer className="gsFooter">البحث يشمل البيانات المسموح لك بالوصول إليها فقط · Esc للإغلاق</footer>
      </section>
    </div>}
  </>;
}
