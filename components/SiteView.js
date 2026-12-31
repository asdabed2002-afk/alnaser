'use client';
import { useEffect, useMemo, useState } from 'react';
import { FLAGS } from '../lib/importer';
import { exportPdf } from '../lib/exporter';
import { Icon } from './Icons';
import FamilyForm from './FamilyForm';
import { exportForma } from '../lib/forma';

const n = (v) => (Number.isFinite(v) ? v : 0);
const fmt = (v) => Number(v).toLocaleString('en');
const PAGE = 50;
const BANDS = [
  ['من 0 إلى 5', ['m0_2', 'm2_6'], ['f0_2', 'f2_6']], ['من 6 إلى 17', ['m6_11', 'm11_18'], ['f6_11', 'f11_18']],
  ['من 18 إلى 59', ['m18_60'], ['f18_60']], ['60 فأكثر', ['m60'], ['f60']],
];

function computeStats(list) {
  const sum = (k) => list.reduce((t, f) => t + n(f[k]), 0);
  const count = (fn) => list.filter(fn).length;
  const agesIn = list.filter((f) => f.ages && Object.values(f.ages).some((v) => v !== null && v !== undefined));
  const ageSum = (keys) => agesIn.reduce((t, f) => t + keys.reduce((s, k) => s + n(f.ages[k]), 0), 0);
  const group = (key) => Object.entries(list.reduce((m, f) => { const v = f[key] || 'غير مسجّل'; m[v] = (m[v] || 0) + 1; return m; }, {}));
  return {
    families: list.length, people: sum('members'), review: count((f) => f.needsReview),
    womanHeaded: count((f) => f.womanHeaded === 1), childHeaded: count((f) => f.childHeaded === 1),
    disabled: sum('disabled'), chronic: sum('chronic'), injured: sum('injured'), pregnant: sum('pregnant'),
    bands: BANDS.map(([label, m, f]) => ({ label, m: ageSum(m), f: ageSum(f) })), ageFamilies: agesIn.length,
    residency: group('residency'), marital: group('marital'),
  };
}

import { canExport } from '../lib/log';

export default function SiteView({ site, all, onBack, actions, loading, canRename, canDelete, canEdit, initialSearch = '' }) {
  const [q, setQ] = useState(''); const [filter, setFilter] = useState('all'); const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null); // { family, mode, queue }
  const s = useMemo(() => computeStats(site.list), [site.list]);
  useEffect(() => setPage(0), [q, filter]);
  useEffect(() => { if (initialSearch) setQ(initialSearch); }, [initialSearch, site.id]);

  const shown = useMemo(() => site.list
    .filter((f) => (filter === 'all' || (filter === 'review' ? f.needsReview : !f.needsReview)) && (!q || `${f.headName} ${f.idNo} ${f.mobile} ${f.mobile2} ${f.spouseName} ${f.spouseId} ${f.siteName}`.includes(q.trim())))
    .sort((a, b) => (a.headName || '').localeCompare(b.headName || '', 'ar')), [site.list, q, filter]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const rows = shown.slice(page * PAGE, page * PAGE + PAGE);

  async function rename() {
    const name = prompt('الاسم الجديد للموقع', site.name)?.replace(/\s+/g, ' ').trim();
    if (!name || name === site.name) return;
    try { await actions.renameSite(site.id, site.name, name); actions.notify('تم تعديل اسم الموقع ✓'); } catch (e) { actions.notify('تعذّر التعديل: ' + (e.code || e.message), true); }
  }
  const openEdit = (f) => setEditing({ family: f, mode: f.needsReview ? 'review' : 'full', queue: f.needsReview ? shown.filter((x) => x.needsReview).map((x) => x._id) : [] });
  const openNew = () => setEditing({ family: { siteId: site.id, siteName: site.name, ages: {}, flags: [] }, mode: 'full', queue: [] });

  function advance(rec) {
    const { queue } = editing; const idx = queue.indexOf(rec._id);
    const byId = Object.fromEntries(site.list.map((f) => [f._id, f]));
    const next = idx >= 0 ? queue.slice(idx + 1).find((id) => byId[id]?.needsReview) : null;
    setEditing(next ? { family: byId[next], mode: 'review', queue } : null);
  }
  function saved(rec) {
    actions.notify(actions.pending ? 'تم إرسال الطلب لعضو البيانات ✓' : rec.needsReview ? 'تم الحفظ — بقيت ملاحظات على السجل' : 'تم الحفظ بنجاح ✓');
    if (!rec.needsReview || editing.mode === 'full') advance(rec);
  }
  async function del(f) {
    if (!confirm(actions.pending ? 'إرسال طلب حذف هذه الأسرة؟' : `حذف أسرة «${f.headName || 'بدون اسم'}»؟ لا يمكن التراجع عن الحذف.`)) return;
    try { await actions.remove(f._id); actions.notify(actions.pending ? 'تم إرسال طلب الحذف ✓' : 'تم الحذف بنجاح'); } catch { actions.notify('تعذّر الحذف', true); }
  }
  const startReview = () => { const q2 = site.list.filter((f) => f.needsReview); if (q2.length) setEditing({ family: q2[0], mode: 'review', queue: q2.map((x) => x._id) }); };

  return (<div className="siteView">
    <div className="pageHead">
      <div>{onBack && <button className="link" onClick={onBack}><Icon n="back" s={16} /> كل المواقع</button>}<h2>{site.name}</h2>{canRename && <button type="button" className="renameBtn" onClick={rename}><Icon n="edit" s={14} /> تعديل اسم الموقع</button>}</div>
      <div className="row">
        {s.review > 0 && <button className="btn warnBtn" onClick={startReview}><Icon n="alert" s={16} /> ابدأ مراجعة {fmt(s.review)} سجل</button>}
        <button className="btn" onClick={openNew}><Icon n="plus" s={16} /> إضافة أسرة</button>
      </div>
    </div>

    {loading && <p className="note">{site.list.length ? 'يتم تحديث البيانات…' : 'جارٍ تحميل أسر الموقع…'}</p>}
    <div className="stats">
      {[['أسرة', s.families], ['فرد', s.people], ['تعيلها امرأة', s.womanHeaded], ['يعيلها طفل', s.childHeaded], ['ذوو إعاقة', s.disabled], ['أمراض مزمنة', s.chronic], ['حوامل ومرضعات', s.pregnant], ['مصابون', s.injured]]
        .map(([l, v]) => <div className="stat" key={l}><b>{fmt(v)}</b><span>{l}</span></div>)}
      <div className={'stat ' + (s.review ? 'warn' : 'good')}><b>{fmt(s.review)}</b><span>بحاجة مراجعة</span></div>
    </div>

    <div className="two">
      <div className="card"><h4>الفئات العمرية</h4><table>
        <thead><tr><th>الفئة</th><th>ذكور</th><th>إناث</th><th>المجموع</th></tr></thead>
        <tbody>{s.bands.map((b) => <tr key={b.label}><td>{b.label}</td><td>{fmt(b.m)}</td><td>{fmt(b.f)}</td><td>{fmt(b.m + b.f)}</td></tr>)}</tbody>
      </table><p className="note">محسوبة من {fmt(s.ageFamilies)} أسرة من أصل {fmt(s.families)}.</p></div>
      <div className="card"><h4>الإقامة والحالة الاجتماعية</h4><table><tbody>
        {s.residency.map(([k, v]) => <tr key={'r' + k}><td>{k}</td><td>{fmt(v)}</td></tr>)}
        {s.marital.map(([k, v]) => <tr key={'m' + k}><td>{k}</td><td>{fmt(v)}</td></tr>)}
      </tbody></table></div>
    </div>

    <div className="card">
      <div className="bar">
        <input className="search" placeholder="بحث بالاسم أو الهوية أو الجوال" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {[['all', 'الكل'], ['review', 'بحاجة مراجعة'], ['ok', 'سليم']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
        <span style={{ flex: 1 }} />
        {canExport() && <button className="btn ghost sm" disabled={!shown.length} onClick={() => exportForma(shown, `${site.name}.xlsx`).catch((e) => actions.notify('تعذّر التصدير: ' + e.message, true))}>Excel (فورمة المؤسسة)</button>}
        <button className="btn ghost sm" disabled={!shown.length} onClick={() => exportPdf(shown, `كشف أسر ${site.name}`)}>PDF</button>
      </div>
      <div className="tbl"><table>
        <thead><tr><th>ربّ الأسرة</th><th>الهوية</th><th>الجوال</th><th>الأفراد</th><th>الحالة</th><th></th></tr></thead>
        <tbody>
          {!rows.length && <tr><td colSpan="6" className="empty">لا توجد سجلات.</td></tr>}
          {rows.map((f) => (<tr key={f._id} className={f.needsReview ? 'rowWarn' : ''}>
            <td><b>{f.headName || '— بدون اسم —'}</b>{f.needsReview && <div className="flags">{f.flags.map((k) => FLAGS[k]).join(' • ')}</div>}</td>
            <td>{f.idNo}</td><td>{f.mobile}</td><td>{f.members ?? '—'}</td>
            <td><span className={'tag' + (f.needsReview ? '' : ' ok')}>{f.needsReview ? 'مراجعة' : 'سليم'}</span></td>
            <td className="acts">
              {canEdit && <button className={'iconBtn' + (f.needsReview ? ' warnI' : '')} title={f.needsReview ? 'إصلاح' : 'تعديل'} onClick={() => openEdit(f)}><Icon n="edit" s={16} />{f.needsReview ? ' إصلاح' : ' تعديل'}</button>}
              {canDelete && <button className="iconBtn dangerI" title="حذف" onClick={() => del(f)}><Icon n="trash" s={16} /></button>}
            </td>
          </tr>))}
        </tbody>
      </table></div>
      {pages > 1 && <div className="pager"><button className="btn ghost sm" disabled={page === 0} onClick={() => setPage(page - 1)}>السابق</button>
        <span>صفحة {page + 1} من {pages} • {fmt(shown.length)} سجل</span>
        <button className="btn ghost sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>التالي</button></div>}
    </div>

    {editing && <FamilyForm key={editing.family._id || 'new'} family={editing.family} all={all} mode={editing.mode}
      onSave={actions.save} onSaved={saved} onNext={advance} onClose={() => setEditing(null)} />}
  </div>);
}
