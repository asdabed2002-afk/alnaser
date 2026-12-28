'use client';
import { useState } from 'react';
import { Icon } from './Icons';
import { siteIdOf } from '../lib/importer';
const n = (v) => (Number.isFinite(v) ? v : 0);
const fmt = (v) => Number(v).toLocaleString('en');

export default function SitesGrid({ sites, onOpen, actions, finder, canDelete, canAdd }) {
  const [query, setQuery] = useState('');
  const total = (k) => sites.reduce((a, s) => a + n(s.stats ? s.stats[k] : k === 'families' ? s.list.length : k === 'people' ? s.list.reduce((x, f) => x + n(f.members), 0) : s.list.filter((f) => f.needsReview).length), 0);
  async function add() {
    const t = prompt('اسم الموقع الجديد')?.replace(/\s+/g, ' ').trim(); if (!t) return;
    if (sites.some((s) => s.name === t)) return actions.notify('هذا الموقع موجود', true);
    try { await actions.addSite(t, sites.some((s) => s.id === siteIdOf(t))); actions.notify('تمت إضافة الموقع ✓'); } catch { actions.notify('تعذّرت الإضافة', true); }
  }
  async function del(s) {
    if (prompt(`سيتم حذف «${s.name}» مع كل أسره نهائياً. للتأكيد اكتب: حذف`) !== 'حذف') return;
    try { await actions.deleteSite(s.id, s.name); actions.notify('تم حذف الموقع ✓'); } catch (e) { actions.notify('تعذّر الحذف: ' + (e.code || e.message), true); }
  }
  // خانة واحدة: إذا طابق النص اسم موقع نعرضه، وإلا تبقى كل المواقع (البحث عن شخص)
  const match = sites.filter((s) => s.name.includes(query.trim()));
  const visible = match.length ? match : sites;
  return (<>
    <div className="pageHead"><h2>المواقع <span className="count">{sites.length}</span></h2>
      {canAdd && <button type="button" className="btn" onClick={add}><Icon n="plus" s={16} /> إضافة موقع</button>}</div>
    {!sites.length && <p className="note">لا توجد مواقع بعد. أضف موقعاً أو استورد ملف Excel.</p>}
    {sites.length > 0 && <>
      <div className="sitesHero">{[['موقع', sites.length], ['أسرة', total('families')], ['فرد', total('people')], ['للمراجعة', total('review')]].map(([l, v]) => <div key={l}><b>{fmt(v)}</b><span>{l}</span></div>)}</div>
      {finder(setQuery)}
    </>}
    <div className="grid">
      {[...visible].sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((s, i) => {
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
          {canDelete && <button className="iconBtn dangerI delSite" onClick={() => del(s)} title="حذف الموقع"><Icon n="trash" s={16} /></button>}
        </div>);
      })}
    </div>
  </>);
}
