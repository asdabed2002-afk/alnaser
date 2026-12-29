'use client';
import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { STAT_KEYS } from '../lib/stats';
import { Icon } from './Icons';
import CountUp from './CountUp';

const fmt = (v) => Number(v || 0).toLocaleString('en');
const ROLE = { datahead: 'مسؤول ملف البيانات', deputy: 'نائبة مدير المنطقة', admin: 'مدير المنطقة', data: 'عضو بيانات' };

function Donut({ parts, center, label }) {
  const total = parts.reduce((t, p) => t + p.v, 0); const R = 42; const C = 2 * Math.PI * R; let off = 0;
  return (<div className="donutWrap">
    <svg viewBox="0 0 100 100" className="donut" role="img" aria-label={label}>
      <circle cx="50" cy="50" r={R} fill="none" stroke="#e8eeeb" strokeWidth="13" />
      {total > 0 && parts.map((p) => { const len = (p.v / total) * C; const el = <circle key={p.l} cx="50" cy="50" r={R} fill="none" stroke={p.c} strokeWidth="13" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 50 50)" />; off += len; return el; })}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="dText">{center}</text>
    </svg>
    <ul className="legend">{parts.map((p) => <li key={p.l}><i style={{ background: p.c }} />{p.l}<b>{fmt(p.v)}</b></li>)}</ul>
  </div>);
}

export default function Dashboard({ sites, role, onOpenSite, onNav, onSearch }) {
  const [org, setOrg] = useState(null);
  const [reps, setReps] = useState(null);
  useEffect(() => {
    getDocs(collection(db, 'committees')).then((s) => setOrg({ n: s.size, members: s.docs.reduce((t, d) => t + (d.data().members?.length || 0), 0) })).catch(() => {});
    getDocs(collection(db, 'delegates')).then((s) => setReps(s.docs.filter((d) => d.data().delegate).length)).catch(() => {});
  }, []);

  const ok = useMemo(() => sites.filter((s) => s.stats && s.stats.v === 2), [sites]);
  const T = useMemo(() => Object.fromEntries(STAT_KEYS.map((k) => [k, ok.reduce((t, s) => t + (s.stats[k] || 0), 0)])), [ok]);
  const pending = sites.length - ok.length;
  const bars = useMemo(() => [...ok].sort((a, b) => b.stats.families - a.stats.families), [ok]);
  const max = Math.max(1, ...bars.map((s) => s.stats.families));
  const attention = useMemo(() => ok.filter((s) => s.stats.review > 0).sort((a, b) => b.stats.review - a.stats.review).slice(0, 6), [ok]);
  const h = new Date().getHours();
  const date = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const KPIS = [
    ['الأسر', fmt(T.families), 'home', '#2e7d5b', () => onNav('sites')],
    ['الأفراد', fmt(T.people), 'committees', '#c9a24d'],
    ['المواقع', fmt(sites.length), 'sites', '#3b6fb6', () => onNav('sites')],
    ['أعضاء اللجان', org ? fmt(org.members) : '—', 'users', '#7a5aa6', () => onNav('committees'), org ? `${org.n} لجنة` : ''],
    ['سجلات بحاجة مراجعة', fmt(T.review), 'alert', '#b45309', () => onNav('sites'), T.families ? `${Math.round((T.review / T.families) * 100)}% من الأسر` : ''],
    ['المندوبون', reps === null ? '—' : fmt(reps), 'delegates', '#8a9a94', () => onNav('delegates')],
  ];
  const TILES = [['أسر تعيلها امرأة', 'womanHeaded', 'heart'], ['أسر يعيلها طفل', 'childHeaded', 'alert'], ['ذوو الإعاقة', 'disabled', 'users'],
    ['أمراض مزمنة', 'chronic', 'heart'], ['حوامل ومرضعات', 'pregnant', 'heart'], ['مصابون', 'injured', 'alert']];

  return (<>
    <div className="heroDash">
      <div>
        <span className="live">مركز المتابعة المباشر</span>
        <h2>{h < 12 ? 'صباح الخير' : 'مساء الخير'}، {ROLE[role]}</h2><p>{date}</p>
        <div className="row">
          <button type="button" onClick={onSearch}><Icon n="search" s={15} /> بحث شامل</button>
          <button type="button" onClick={() => onNav('import')}><Icon n="import" s={15} /> استيراد</button>
          <button type="button" onClick={() => onNav('sites')}><Icon n="sites" s={15} /> المواقع والمكرر</button>
        </div>
      </div>
      <div className="heroNums"><div><b><CountUp value={T.families} /></b><span>أسرة مسجلة</span></div><div><b><CountUp value={T.people} /></b><span>فرد</span></div></div>
    </div>

    {!sites.length && <div className="card emptyBox"><Icon n="sites" s={38} /><h3>لا توجد مواقع بعد</h3><p className="note">ابدأ باستيراد ملف Excel لموقع، أو أضف موقعاً من صفحة المواقع.</p>
      <button className="btn" onClick={() => onNav('import')}>استيراد من Excel</button></div>}

    {pending > 0 && sites.length > 0 && <div className="calcBar"><span>جارٍ حساب إحصائيات المواقع في الخلفية… {ok.length} من {sites.length}</span><i style={{ width: (ok.length / sites.length) * 100 + '%' }} /></div>}

    {sites.length > 0 && <>
      <div className="kpis">{KPIS.map(([l, v, ic, c, go, sub]) => (
        <button key={l} className={'kpi' + (go ? '' : ' dis')} style={{ '--c': c }} onClick={go || undefined} disabled={!go}>
          <span className="kIcon"><Icon n={ic} s={22} /></span>
          <span className="kBody"><small>{l}</small><b>{typeof v === 'string' && /^[\d,]+$/.test(v) ? <CountUp value={Number(v.replace(/,/g, ''))} /> : v}</b>{sub && <em>{sub}</em>}</span></button>))}</div>

      <div className="dashGrid">
        <div className="card c8"><h4>الأسر حسب الموقع</h4>
          {!bars.length ? <div className="skeleton" style={{ height: 160 }} /> : <div className="bars">{bars.map((s) => {
            const w = (s.stats.families / max) * 100; const rv = s.stats.families ? (s.stats.review / s.stats.families) * 100 : 0;
            return (<button key={s.id} className="barRow" onClick={() => onOpenSite(s.id)} title="فتح الموقع">
              <span className="bn">{s.name}</span>
              <span className="bt"><span className="bf" style={{ width: w + '%' }}><i style={{ width: 100 - rv + '%' }} /><u style={{ width: rv + '%' }} /></span></span>
              <b>{fmt(s.stats.families)}</b></button>);
          })}<p className="note"><span className="dot g" /> سجلات سليمة <span className="dot a" /> بحاجة مراجعة</p></div>}
        </div>

        <div className="card c4"><h4>جودة البيانات</h4>
          <Donut label="جودة البيانات" center={T.families ? Math.round(((T.families - T.review) / T.families) * 100) + '%' : '—'}
            parts={[{ l: 'سليمة', v: T.families - T.review, c: '#2e7d5b' }, { l: 'بحاجة مراجعة', v: T.review, c: '#e0a23a' }]} /></div>

        <div className="card c8"><h4>مؤشرات الفئات الأكثر احتياجاً</h4>
          <div className="tiles">{TILES.map(([l, k, ic]) => (<div className="tile" key={k}><span><Icon n={ic} s={18} /></span><b>{fmt(T[k])}</b><small>{l}</small>{T[k] === 0 && ['disabled', 'chronic', 'injured', 'pregnant'].includes(k) && <em>لم تُسجَّل بعد</em>}</div>))}</div></div>

        <div className="card c4"><h4>الإقامة</h4>
          <Donut label="الإقامة" center={fmt(T.resident + T.displaced)} parts={[{ l: 'مقيم', v: T.resident, c: '#3b6fb6' }, { l: 'نازح', v: T.displaced, c: '#c9a24d' }]} /></div>

        <div className="card c12"><h4>مواقع تحتاج انتباهاً</h4>
          {!attention.length ? <p className="note">{pending ? 'جارٍ الحساب…' : 'لا توجد سجلات بحاجة مراجعة. عمل ممتاز ✓'}</p> :
            <div className="attn">{attention.map((s) => (<div key={s.id} className="attnItem">
              <div><b>{s.name}</b><small>{fmt(s.stats.review)} من {fmt(s.stats.families)} سجل ({Math.round((s.stats.review / s.stats.families) * 100)}%)</small>
                <span className="mini"><i style={{ width: (s.stats.review / s.stats.families) * 100 + '%' }} /></span></div>
              <button className="btn warnBtn sm" onClick={() => onOpenSite(s.id)}>مراجعة</button></div>))}</div>}
        </div>
      </div>
    </>}
  </>);
}
