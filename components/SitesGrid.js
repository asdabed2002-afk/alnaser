'use client';
import { useState } from 'react';
import { Icon } from './Icons';
import { siteIdOf } from '../lib/importer';
const n = (v) => (Number.isFinite(v) ? v : 0);
const fmt = (v) => Number(v).toLocaleString('en');

export default function SitesGrid({ sites, onOpen, actions , finder }) {
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const total = (k) => sites.reduce((a, s) => a + n(s.stats ? s.stats[k] : k === 'families' ? s.list.length : k === 'people' ? s.list.reduce((x, f) => x + n(f.members), 0) : s.list.filter((f) => f.needsReview).length), 0);
  async function add(e) {
    e.preventDefault(); const t = name.trim(); if (!t) return;
    if (sites.some((s) => s.name === t)) return actions.notify('هذا الموقع موجود', true);
    try { await actions.addSite(t, sites.some((s) => s.id === siteIdOf(t))); setName(''); actions.notify('تمت إضافة الموقع ✓'); } catch { actions.notify('تعذّرت الإضافة', true); }
  }
  async function del(s) {
    if (!confirm(`حذف الموقع «${s.name}»؟`)) return;
    try { await actions.removeSite(s.id); actions.notify('تم حذف الموقع'); } catch { actions.notify('تعذّر الحذف', true); }
  }
  return (<>
    <div className="pageHead"><h2>المواقع <span className="count">{sites.length}</span></h2>
      <form className="row" onSubmit={add}><input className="search" placeholder="اسم موقع جديد" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn"><Icon n="plus" s={16} /> إضافة موقع</button></form></div>
    {!sites.length && <p className="note">لا توجد مواقع بعد. أضف موقعاً أو استورد ملف Excel.</p>}
    {sites.length > 0 && <>
      <div className="sitesHero">{[['موقع', sites.length], ['أسرة', total('families')], ['فرد', total('people')], ['للمراجعة', total('review')]].map(([l, v]) => <div key={l}><b>{fmt(v)}</b><span>{l}</span></div>)}</div>
      {finder}
      <input type="search" className="orgSearch" aria-label="بحث عن موقع" placeholder="ابحث عن موقع…" value={query} onChange={(e) => setQuery(e.target.value)} />
    </>}
    <div className="grid">
      {sites.filter((s) => s.name.includes(query.trim())).sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((s, i) => {
        const st = s.stats || (s.list.length ? { families: s.list.length, people: s.list.reduce((t, f) => t + n(f.members), 0), review: s.list.filter((f) => f.needsReview).length } : null);
        const total = st ? st.families : 0; const people = st ? st.people : 0; const review = st ? st.review : 0;
        const pct = total ? Math.round(((total - review) / total) * 100) : 0;
        return (<div key={s.id} className="siteCard lux">
          <button className="scBody" onClick={() => onOpen(s.id)}>
            <div className="scHead"><span className="av">{i + 1}</span><strong>{s.name}</strong></div>
            <div className="metrics"><div><b>{st ? fmt(total) : '—'}</b><span>أسرة</span></div><div><b>{st ? fmt(people) : '—'}</b><span>فرد</span></div></div>
            {!st ? <div className="meterTxt"><span>جارٍ حساب الإحصائيات…</span></div> : total > 0 ? (<><div className="meter"><i style={{ width: pct + '%' }} /></div>
              <div className="meterTxt"><span>{pct}% سجلات سليمة</span>{review > 0 ? <span className="pill">{fmt(review)} للمراجعة</span> : <span className="pill ok">مكتمل ✓</span>}</div></>)
              : <div className="meterTxt"><span>لا توجد أسر بعد</span></div>}
          </button>
          {st && total === 0 && <button className="iconBtn dangerI delSite" onClick={() => del(s)} title="حذف الموقع"><Icon n="trash" s={16} /></button>}
        </div>);
      })}
    </div>
  </>);
}
