'use client';
import { canExport } from '../lib/log';
import { useMemo, useState } from 'react';
import { saveExcel } from '../lib/excel';

const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const idOk = (v) => /^\d{9}$/.test(v || '') && !/^(\d)\1+$/.test(v);

// مجموعات السجلات المتكررة: حسب الهوية (رب الأسرة أو الزوج/ة) أو حسب الاسم الكامل
function duplicates(families, by) {
  const map = new Map();
  families.forEach((f) => {
    const keys = by === 'id' ? new Set([f.idNo, f.spouseId].filter(idOk)) : new Set([norm(f.headName)].filter((n) => n.split(' ').length > 2));
    keys.forEach((k) => (map.get(k) || map.set(k, []).get(k)).push(f));
  });
  return [...map].filter(([, l]) => l.length > 1).map(([key, list]) => ({ key, list, cross: new Set(list.map((f) => f.siteId)).size > 1 }))
    .sort((a, b) => b.cross - a.cross);
}

export default function FindFamilies({ families, ready, onNeed, onOpen, onTerm }) {
  const [term, setTerm] = useState('');
  const [mode, setMode] = useState(''); // '' | id | name
  const [limit, setLimit] = useState(30);
  const q = norm(term);
  const groups = useMemo(() => (ready && mode ? duplicates(families, mode) : []), [families, ready, mode]);
  const found = useMemo(() => (ready && q.length > 1 ? families.filter((f) => norm(`${f.headName} ${f.spouseName} ${f.idNo} ${f.spouseId} ${f.mobile}`).includes(q)) : []), [families, ready, q]);
  const sitesOf = (f) => new Set(families.filter((x) => (idOk(f.idNo) && (x.idNo === f.idNo || x.spouseId === f.idNo)) || norm(x.headName) === norm(f.headName)).map((x) => x.siteId)).size;
  const row = (f, i, badge) => (
    <button type="button" key={f._id + i} className="findRow" onClick={() => onOpen(f.siteId, f.idNo || f.headName)}>
      <b>{f.headName}</b><span dir="ltr">{f.idNo || '—'}</span><span dir="ltr">{f.mobile}</span><em>{f.siteName}</em>{badge && <i>في {badge} مواقع</i>}
    </button>);
  const toggle = (m) => { onNeed(); setMode(mode === m ? '' : m); setLimit(30); };
  const exportDup = () => saveExcel('السجلات المكررة.xlsx', [{ name: 'المكرر', head: ['#', 'رب الأسرة', 'رقم الهوية', 'الجوال', 'الموقع', 'أين التكرار'],
    rows: groups.flatMap((g, n) => g.list.map((f) => [n + 1, f.headName, f.idNo, f.mobile, f.siteName, g.cross ? 'بين مواقع' : 'نفس الموقع'])) }]).catch((e) => alert('تعذّر التصدير: ' + e.message));
  return (
    <section className="finder" aria-label="البحث عن الأسر">
      <h3>البحث</h3>
      <input type="search" aria-label="اسم أو هوية أو جوال" placeholder="اسم شخص أو اسم موقع أو رقم هوية أو جوال…" value={term} onFocus={onNeed} onChange={(e) => { onTerm(e.target.value); setTerm(e.target.value); setMode(''); setLimit(30); }} />
      <div className="row">
        <button type="button" className={'chipBtn' + (mode === 'id' ? ' on' : '')} onClick={() => { setTerm(''); onTerm(''); toggle('id'); }}>المكرر برقم الهوية</button>
        <button type="button" className={'chipBtn' + (mode === 'name' ? ' on' : '')} onClick={() => { setTerm(''); onTerm(''); toggle('name'); }}>المكرر بالاسم</button>
        {canExport() && groups.length > 0 && <button type="button" className="chipBtn" onClick={exportDup}>تصدير المكرر Excel</button>}
      </div>
      {!ready && (q || mode) && <p className="note">جارٍ تحميل كل السجلات…</p>}
      {ready && q.length > 1 && <><p className="note">النتائج: {found.length}</p>{found.slice(0, limit).map((f, i) => { const n = sitesOf(f); return row(f, i, n > 1 ? n : 0); })}</>}
      {ready && mode && <><p className="note">الحالات المكررة: {groups.length}، منها بين مواقع مختلفة: {groups.filter((g) => g.cross).length}</p>
        {groups.slice(0, limit).map((g) => <div key={g.key} className={'dupGroup' + (g.cross ? ' cross' : '')}><small>{g.cross ? 'متكرر بين مواقع' : 'متكرر في نفس الموقع'}</small>{g.list.map((f, i) => row(f, i))}</div>)}</>}
      {ready && (mode ? groups.length : found.length) > limit && <button type="button" className="chipBtn" onClick={() => setLimit(limit + 50)}>عرض المزيد</button>}
    </section>);
}
