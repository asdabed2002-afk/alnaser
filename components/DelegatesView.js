'use client';
import { canExport } from '../lib/log';
import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db } from '../lib/firebase';
import { phone } from '../lib/importer';
import { saveExcel } from '../lib/excel';

// [المفتاح، العنوان في الواجهة، عنوان العمود في ملف Excel]
const COLS = [['name', 'اسم الموقع', 'Site name Arabic'], ['en', 'الاسم بالإنجليزية', 'Site name in Eng'], ['code', 'رمز الموقع', 'Site Code'], ['delegate', 'المندوب', 'FP name'], ['mobile', 'الجوال', 'phone FP'], ['hhs', 'الأسر', 'HHs'], ['people', 'الأفراد', 'Individuals'], ['type', 'نوع الموقع', 'Site Type'], ['status', 'الحالة', 'Ste status'], ['location', 'الإحداثيات', 'Location']];
// أسماء عربية مقترحة حسب رمز الموقع (قابلة للتعديل)
const AR = { GZA5410: 'حي النصر', GZA5317: 'زهور أسلم', GZA6045: 'نادي التوفيق', GZA5287: 'الشباب والرياضة', GZA3492: 'إيواء شهداء الشاطئ', GZA5672: 'مخيم الأمل', GZA5691: 'مخيم المدينة - الشاطئ', GZA5700: 'مخيم الصفا (1)', GZA5701: 'مخيم الصفا ( 2 )', GZA5806: 'مخيم حسن سلامة', GZA5807: 'مخيم ابن سينا', GZA5777: 'مخيم اسليم', GZA5699: 'الصداقة' };
const t = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

async function parse(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const h = rows.findIndex((r) => r.some((c) => t(c) === 'FP name'));
  if (h < 0) return [];
  const head = rows[h].map(t);
  return rows.slice(h + 1).map((r) => Object.fromEntries(COLS.map(([k, , x]) => [k, t(r[head.indexOf(x)])])))
    .filter((d) => d.code || d.en || d.name)
    .map((d, order) => ({ ...d, name: d.name || AR[d.code] || d.en, mobile: phone(d.mobile), order }));
}

export default function DelegatesView({ canEdit, notify, initialSearch = '' }) {
  const [list, setList] = useState(null);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(null);
  const load = async () => {
    try { const sn = await getDocs(collection(db, 'delegates')); setList(sn.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order)); }
    catch (e) { setList([]); notify('تعذّر التحميل: ' + (e.code || e.message), true); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (initialSearch) setQuery(initialSearch); }, [initialSearch]);
  async function run(action, msg) {
    try { await action(); setForm(null); notify(msg); await load(); }
    catch (e) { notify('تعذّر الحفظ: ' + (e.code || e.message), true); }
  }
  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    let data = [];
    try { data = await parse(file); } catch {}
    if (!data.length) return notify('لم يُعثر على مواقع في الملف', true);
    if (!confirm(`سيتم استبدال القائمة الحالية بـ ${data.length} موقعاً. متابعة؟`)) return;
    run(() => {
      const b = writeBatch(db);
      list.forEach((x) => b.delete(doc(db, 'delegates', x.id)));
      data.forEach((d) => b.set(doc(db, 'delegates', 'd' + d.order), d));
      return b.commit();
    }, 'تم حفظ القائمة ✓');
  }
  function save() {
    const { id, ...m } = form;
    if (!t(m.name)) return notify('اسم الموقع مطلوب', true);
    m.mobile = phone(m.mobile);
    m.order = m.order ?? Math.max(-1, ...list.map((x) => x.order)) + 1;
    run(() => setDoc(doc(db, 'delegates', id || 'd' + Date.now()), m), 'تم الحفظ ✓');
  }
  function exportXlsx() {
    saveExcel('مندوبو المواقع.xlsx', [{ name: 'مندوبو المواقع', head: COLS.map((c) => c[2]), rows: list.map((d) => COLS.map(([k]) => d[k])) }]).catch((e) => notify('تعذّر التصدير: ' + e.message, true));
  }
  const all = list || [];
  const shown = all.map((d, i) => ({ ...d, no: i + 1 })).filter((d) => `${d.name} ${d.en} ${d.code} ${d.delegate} ${d.mobile}`.toLowerCase().includes(query.trim().toLowerCase()));
  const sum = (k) => all.reduce((a, d) => a + (Number(d[k]) || 0), 0).toLocaleString('en');
  return (<>
    <div className="pageHead"><h2>مندوبو المواقع {list && <span className="count">{all.length}</span>}</h2>
      <div className="orgActions">
        {canExport() && all.length > 0 && <button type="button" className="btn" onClick={exportXlsx}>تصدير Excel</button>}
        {canEdit && list && <><button type="button" className="btn" onClick={() => setForm({})}>إضافة موقع</button>
          <label className="btn">رفع الملف<input type="file" accept=".xlsx" hidden onChange={pick} /></label></>}
      </div></div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !all.length && <p className="note">القائمة فارغة. يرفع مدير المنطقة ملف «أسماء المواقع ومندوبها» من زر «رفع الملف».</p>}
    {all.length > 0 && <>
      <input type="search" className="orgSearch" aria-label="بحث" placeholder="ابحث باسم الموقع أو المندوب أو الجوال…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p className="note">إجمالي الأسر: {sum('hhs')}، إجمالي الأفراد: {sum('people')}</p>
      <div className="orgGrid">{shown.map((d) => (
        <article key={d.id} className="siteRep">
          <header><span className="avatar">{(d.delegate || d.name || '؟').trim().charAt(0)}</span><div><b>{d.name}</b><small>{d.code}</small></div></header>
          <p>{d.delegate || 'لا يوجد مندوب'}</p>
          {d.mobile && <div className="contact"><a href={'tel:' + d.mobile} dir="ltr">{d.mobile}</a><a className="wa" href={'https://wa.me/972' + d.mobile.replace(/^0/, '')} target="_blank" rel="noreferrer">واتساب</a></div>}
          <small>الأسر: {d.hhs || '—'}، الأفراد: {d.people || '—'}</small>
          <div className="orgTools">
            {d.location && <a href={'https://maps.google.com/?q=' + encodeURIComponent(d.location)} target="_blank" rel="noreferrer">الخريطة</a>}
            {canEdit && <><button type="button" onClick={() => { const { no, ...rest } = d; setForm(rest); }}>تعديل</button>
              <button type="button" className="danger" onClick={() => confirm(`حذف «${d.name}» من القائمة؟`) && run(() => deleteDoc(doc(db, 'delegates', d.id)), 'تم الحذف ✓')}>حذف</button></>}
          </div>
        </article>))}
      </div></>}
    {form && (
      <div className="orgModal" role="dialog" aria-modal="true" aria-label="بيانات الموقع">
        <div><h3>{form.id ? 'تعديل الموقع' : 'إضافة موقع'}</h3>
          <div className="orgFields">{COLS.map(([k, l]) => <label key={k}>{l}<input value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}</div>
          <div className="orgActions"><button type="button" className="btn" onClick={save}>حفظ</button><button type="button" className="orgCancel" onClick={() => setForm(null)}>إلغاء</button></div>
        </div>
      </div>)}
  </>);
}
