'use client';
import { useState } from 'react';
import { Icon } from './Icons';
const n = (v) => (Number.isFinite(v) ? v : 0);
const fmt = (v) => Number(v).toLocaleString('en');

export default function SitesGrid({ sites, onOpen, actions }) {
  const [name, setName] = useState('');
  async function add(e) {
    e.preventDefault(); const t = name.trim(); if (!t) return;
    if (sites.some((s) => s.name === t)) return actions.notify('هذا الموقع موجود', true);
    try { await actions.addSite(t); setName(''); actions.notify('تمت إضافة الموقع ✓'); } catch { actions.notify('تعذّرت الإضافة', true); }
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
    <div className="grid">
      {[...sites].sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((s) => {
        const people = s.list.reduce((t, f) => t + n(f.members), 0); const review = s.list.filter((f) => f.needsReview).length;
        return (<div key={s.id} className="site">
          <button className="siteMain" onClick={() => onOpen(s.id)}>
            <strong>{s.name}</strong>
            <div className="siteNums"><span><b>{fmt(s.list.length)}</b> أسرة</span><span><b>{fmt(people)}</b> فرد</span></div>
            {s.list.length > 0 && <span className={'tag ' + (review ? '' : 'ok')}>{review ? `${fmt(review)} بحاجة مراجعة` : 'كل السجلات سليمة'}</span>}
          </button>
          {s.list.length === 0 && <button className="iconBtn dangerI delSite" onClick={() => del(s)} title="حذف الموقع"><Icon n="trash" s={16} /></button>}
        </div>);
      })}
    </div>
  </>);
}
