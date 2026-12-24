'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, getDocsFromCache } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Icon } from './Icons';
import { buildIndex, runSearch } from '../lib/search';

const TYPES = { site: ['موقع', 'sites'], family: ['أسرة', 'committees'], member: ['عضو لجنة', 'users'] };

export default function GlobalSearch({ open, onClose, onPick, families, sites, staff, ready }) {
  const [q, setQ] = useState(''); const [act, setAct] = useState(0); const [members, setMembers] = useState([]);
  const loaded = useRef(false); const input = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQ(''); setAct(0); setTimeout(() => input.current?.focus(), 30);
    if (staff && !loaded.current) {
      loaded.current = true; const ref = collection(db, 'committeeMembers'); const map = (s) => s.docs.map((d) => ({ _id: d.id, ...d.data() }));
      (async () => {
        try { const c = await getDocsFromCache(ref); if (c.docs.length) setMembers(map(c)); } catch {}
        try { setMembers(map(await getDocs(ref))); } catch {}
      })();
    }
  }, [open, staff]);

  const index = useMemo(() => buildIndex({ sites, families, members }), [sites, families, members]);
  const results = useMemo(() => runSearch(index, q), [index, q]);
  useEffect(() => setAct(0), [q]);
  useEffect(() => { document.querySelector('.sres .on')?.scrollIntoView({ block: 'nearest' }); }, [act]);
  if (!open) return null;

  function key(e) {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAct((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && results[act]) onPick(results[act]);
  }
  return (<div className="overlay top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="sbox" role="dialog" aria-modal="true" aria-label="بحث شامل">
      <div className="sin"><Icon n="search" s={20} />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="ابحث عن اسم أو رقم هوية أو رقم هاتف أو موقع…" />
        <kbd onClick={onClose}>Esc</kbd></div>
      <div className="sres">
        {q.trim().length < 2 && <p className="sempty">اكتب حرفين على الأقل. يكفي جزء من الاسم.</p>}
        {q.trim().length >= 2 && !results.length && <p className="sempty">{ready || !staff ? 'لا توجد نتائج مطابقة.' : 'جارٍ تجهيز البحث في كل المواقع…'}</p>}
        {results.map((r, i) => (<button key={r.type + r.id} className={i === act ? 'on' : ''} onMouseEnter={() => setAct(i)} onClick={() => onPick(r)}>
          <span className="si"><Icon n={TYPES[r.type][1]} s={18} /></span>
          <span className="st"><b>{r.title}</b><small>{r.sub}</small></span>
          <span className={'tag sk-' + r.type}>{TYPES[r.type][0]}</span></button>))}
      </div>
      <div className="sfoot"><span>↑↓ تنقّل • Enter فتح • Esc إغلاق</span>{staff && !ready && <span className="warnTxt">جارٍ تحميل كل السجلات للبحث الشامل…</span>}</div>
    </div></div>);
}
