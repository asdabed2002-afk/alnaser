'use client';
import { useMemo, useState } from 'react';
import { FIELDS, AGE_LABELS, FLAG_FIELDS } from '../lib/fields';
import { FLAGS, AGE_KEYS, normalizeForm, recheck } from '../lib/importer';

const str = (v) => (v === null || v === undefined ? '' : String(v));

// mode = 'review': يعرض الحقول التي فيها مشكلة فقط، mode = 'full': كل الحقول
export default function FamilyForm({ family, all, mode, onSave, onSaved, onNext, onClose }) {
  const isNew = !family._id;
  const [v, setV] = useState(() => {
    const o = {}; FIELDS.forEach((f) => (o[f.k] = str(family[f.k])));
    o.ages = {}; AGE_KEYS.forEach((k) => (o.ages[k] = str(family.ages?.[k])));
    return o;
  });
  const [flags, setFlags] = useState(family.flags || []);
  const [showAll, setShowAll] = useState(mode === 'full');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  const focus = useMemo(() => {
    const s = new Set();
    flags.forEach((fl) => (FLAG_FIELDS[fl] || []).forEach((k) => s.add(k)));
    if (flags.includes('missing')) FIELDS.filter((f) => f.req && !str(v[f.k]).trim()).forEach((f) => s.add(f.k));
    return s;
  }, [flags, v]);

  const set = (k, val) => setV((o) => ({ ...o, [k]: val }));
  const show = (k) => showAll || focus.has(k);

  async function save() {
    setBusy(true); setErr('');
    try {
      const rec = recheck({ ...family, ...normalizeForm(v) }, all);
      rec._id = (await onSave(rec)) || rec._id;
      setFlags(rec.flags);
      onSaved(rec);
    } catch (e) { setErr('تعذّر الحفظ: ' + (e.code || e.message)); }
    setBusy(false);
  }

  const none = !showAll && focus.size === 0;
  return (<div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="modal" role="dialog" aria-modal="true">
      <header><div>
        <h3>{isNew ? 'إضافة أسرة جديدة' : (mode === 'review' && !showAll ? 'إصلاح سجل' : 'تعديل أسرة')}</h3>
        <small>{family.siteName}{!isNew && ` • ${family.headName || 'بدون اسم'}`}</small>
      </div><button className="x" onClick={onClose} aria-label="إغلاق">×</button></header>

      {flags.length > 0 && <div className="issues">
        <b>ملاحظات المراجعة:</b> {flags.map((k) => FLAGS[k]).join(' • ')}
      </div>}
      {flags.length === 0 && !isNew && <div className="issues ok">السجل سليم ✓</div>}

      <div className="formGrid">
        {FIELDS.filter((f) => show(f.k)).map((f) => (
          <label key={f.k} className={focus.has(f.k) ? 'bad' : ''}>{f.l}{f.req ? ' *' : ''}
            {f.t === 'sel' && <select value={v[f.k]} onChange={(e) => set(f.k, e.target.value)}><option value="">—</option>{f.o.map((o) => <option key={o}>{o}</option>)}</select>}
            {f.t === 'sel2' && <select value={v[f.k]} onChange={(e) => set(f.k, e.target.value)}>{f.o.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}</select>}
            {(f.t === 'text' || f.t === 'num') && <input inputMode={f.t === 'num' || f.k.match(/id|mobile/i) ? 'numeric' : 'text'} value={v[f.k]} onChange={(e) => set(f.k, e.target.value)} />}
          </label>))}
      </div>

      {show('ages') && <><h4>الفئات العمرية</h4><div className="formGrid ages">
        {AGE_KEYS.map((k) => (<label key={k} className={focus.has('ages') ? 'bad' : ''}>{AGE_LABELS[k]}
          <input inputMode="numeric" value={v.ages[k]} onChange={(e) => setV((o) => ({ ...o, ages: { ...o.ages, [k]: e.target.value } }))} /></label>))}
      </div></>}

      {none && <p className="note">لا توجد حقول محددة للإصلاح. اضغط «عرض كل الحقول».</p>}
      {err && <div className="err">{err}</div>}
      <footer>
        {!showAll && <button className="btn ghost" onClick={() => setShowAll(true)}>عرض كل الحقول</button>}
        <span style={{ flex: 1 }} />
        {mode === 'review' && !isNew && flags.length > 0 && <button className="btn ghost" onClick={() => onNext(family)}>تخطي ←</button>}
        <button className="btn ghost" onClick={onClose}>إغلاق</button>
        <button className="btn" disabled={busy} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
      </footer>
    </div>
  </div>);
}
