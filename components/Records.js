'use client';
import { canExport } from '../lib/log';
import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { saveExcel } from '../lib/excel';

// [المفتاح، العنوان، النوع، مطلوب]
const KINDS = {
  meetings: {
    title: 'محاضر الاجتماعات والزيارات', add: 'إضافة محضر', col: 'meetings', head: 'title', sub: 'type',
    fields: [['type', 'النوع', ['اجتماع مع مؤسسة أكتد', 'اجتماع مع اللجان', 'زيارة موقع', 'أخرى'], 1], ['title', 'الموضوع', 'text', 1], ['date', 'التاريخ', 'date', 1], ['time', 'الساعة', 'time'], ['venue', 'مكان الاجتماع', 'text'],
      ['place', 'المواقع التي شملتها الزيارة', 'sites'], ['attendees', 'أسماء الحضور', 'people'], ['count', 'عدد الحضور', 'count'], ['notes', 'ما تم نقاشه / الملاحظات', 'area'], ['decisions', 'القرارات والتوصيات', 'area'], ['followUp', 'المتابعة (المسؤول والموعد)', 'area']],
  },
  // مجموعة equipment لها قواعد أمان جاهزة
  equipment: {
    title: 'العهد والتعهدات', add: 'إضافة عهدة', col: 'equipment', head: 'name', sub: 'place',
    fields: [['name', 'اسم العهدة', 'text', 1], ['items', 'محتويات العهدة (كل صنف في سطر مع الكمية)', 'area', 1], ['date', 'تاريخ الاستلام', 'date', 1],
      ['receiver', 'الشخص المستلم', 'text', 1], ['role', 'صفته', 'text', 1], ['place', 'مكان العهدة', 'site', 1]],
  },
};
// أثناء التعديل: كل اسم في سطر. عند الحفظ: مفصولة بفواصل
const lines = (v) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean);
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export default function Records({ kind, canEdit, siteId, sites = [], notify }) {
  const k = KINDS[kind];
  const [list, setList] = useState(null);
  const [term, setTerm] = useState('');
  const [type, setType] = useState('');
  const [form, setForm] = useState(null);
  const [people, setPeople] = useState([]); // [اسم اللجنة، أسماء الأعضاء]
  useEffect(() => {
    if (kind !== 'meetings') return;
    getDocs(collection(db, 'committees'))
      .then((sn) => setPeople(sn.docs.map((d) => d.data()).sort((a, b) => a.order - b.order).map((c) => [c.name, (c.members || []).map((m) => m.name)])))
      .catch((e) => notify('تعذّر تحميل الهيكل الإداري: ' + (e.code || e.message), true));
  }, [kind]);
  const edit = (r) => setForm({ ...r, ...Object.fromEntries(k.fields.filter((f) => f[2] === 'sites' || f[2] === 'people').map(([f]) => [f, String(r[f] || '').split(/\n|،/).map((x) => x.trim()).filter(Boolean).join('\n')])) });
  const load = async () => {
    try {
      const c = collection(db, k.col);
      const sn = await getDocs(siteId ? query(c, where('siteId', '==', siteId)) : c);
      setList(sn.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.date).localeCompare(String(a.date))));
    } catch (e) { setList([]); notify('تعذّر التحميل: ' + (e.code || e.message), true); }
  };
  useEffect(() => { load(); }, [kind, siteId]);
  async function save(e) {
    e.preventDefault();
    const { id, createdAt, ...data } = form;
    if (kind === 'meetings') {
      data.count = lines(data.attendees).length || '';
      data.attendees = lines(data.attendees).join('، ');
      data.place = lines(data.place).join('، ');
    }
    data.siteId = sites.find((s) => s.name === data.place)?.id || '';
    try {
      if (id) await updateDoc(doc(db, k.col, id), { ...data, updatedAt: serverTimestamp() });
      else await addDoc(collection(db, k.col), { ...data, createdAt: serverTimestamp() });
      setForm(null); notify('تم الحفظ ✓'); await load();
    } catch (x) { notify('تعذّر الحفظ: ' + (x.code || x.message), true); }
  }
  async function del(r) {
    if (!confirm(`حذف «${r[k.head]}» نهائياً؟`)) return;
    try { await deleteDoc(doc(db, k.col, r.id)); notify('تم الحذف ✓'); await load(); } catch (x) { notify('تعذّر الحذف: ' + (x.code || x.message), true); }
  }
  function print(r) {
    const w = window.open('', '_blank'); if (!w) return notify('اسمح بالنوافذ المنبثقة للطباعة', true);
    const custody = kind === 'equipment';
    w.document.write(`<html dir="rtl" lang="ar"><meta charset="utf-8"><title>${esc(r[k.head])}</title><style>body{font-family:Tahoma,sans-serif;padding:32px;line-height:1.8}h2,h3{text-align:center}table{width:100%;border-collapse:collapse}td{border:1px solid #777;padding:8px 12px;vertical-align:top;white-space:pre-wrap}td:first-child{width:28%;font-weight:bold}.sign{display:flex;justify-content:space-between;margin-top:56px}</style>
<h3>لجنة النصر الغربي - اكتد</h3><h2>${custody ? 'تعهد استلام عهدة' : 'محضر ' + esc(r.type)}</h2><table>${k.fields.map(([f, l]) => `<tr><td>${esc(l.split(' (')[0])}</td><td>${esc(r[f])}</td></tr>`).join('')}</table>
${custody ? '<p>أتعهد أنا المستلم المذكور أعلاه بالمحافظة على محتويات العهدة واستخدامها في العمل فقط، وإعادتها عند الطلب.</p><div class="sign"><span>توقيع المستلم: ............</span><span>توقيع المسلِّم: ............</span><span>اعتماد اللجنة: ............</span></div>' : '<div class="sign"><span>معدّ المحضر: ............</span><span>اعتماد اللجنة: ............</span></div>'}</html>`);
    w.document.close(); w.focus(); w.print();
  }
  const shown = (list || []).filter((r) => (!type || r.type === type) && k.fields.some(([f]) => String(r[f] ?? '').includes(term.trim())));
  const exportXlsx = () => saveExcel(`${k.title}.xlsx`, [{ name: k.title.slice(0, 31), head: k.fields.map((f) => f[1]), rows: shown.map((r) => k.fields.map(([f]) => r[f])) }]).catch((e) => notify('تعذّر التصدير: ' + e.message, true));
  return (<>
    <div className="pageHead"><h2>{k.title} {list && <span className="count">{list.length}</span>}</h2>
      <div className="orgActions">
        {canExport() && shown.length > 0 && <button type="button" className="btn" onClick={exportXlsx}>تصدير Excel</button>}
        {canEdit && <button type="button" className="btn" onClick={() => setForm({ type: kind === 'meetings' ? k.fields[0][2][0] : '', date: new Date().toLocaleDateString('en-CA') })}>{k.add}</button>}
      </div></div>
    <div className="recFilters">
      <input type="search" aria-label="بحث" placeholder="ابحث…" value={term} onChange={(e) => setTerm(e.target.value)} />
      {kind === 'meetings' && ['', ...k.fields[0][2]].map((t) => <button type="button" key={t} className={'chipBtn' + (type === t ? ' on' : '')} onClick={() => setType(t)}>{t || 'الكل'}</button>)}
    </div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !shown.length && <p className="note">{list.length ? 'لا توجد نتائج مطابقة.' : 'لا توجد سجلات بعد.'}</p>}
    <div className="recList">{shown.map((r) => (
      <details key={r.id} className="rec">
        <summary><b>{r[k.head]}</b><span>{r[k.sub]}</span><time dir="ltr">{r.date}</time></summary>
        <dl>{k.fields.filter(([f]) => r[f] && f !== k.head).map(([f, l]) => <div key={f}><dt>{l.split(' (')[0]}</dt><dd>{r[f]}</dd></div>)}</dl>
        <div className="orgTools"><button type="button" onClick={() => print(r)}>{kind === 'equipment' ? 'طباعة التعهد' : 'طباعة المحضر'}</button>
          {canEdit && canExport() && <><button type="button" onClick={() => edit(r)}>تعديل</button><button type="button" className="danger" onClick={() => del(r)}>حذف</button></>}</div>
      </details>))}</div>
    {form && (<div className="orgModal" role="dialog" aria-modal="true" aria-label={k.add}><div>
      <h3>{form.id ? 'تعديل' : k.add}</h3>
      <form onSubmit={save}>
        <div className="orgFields">{k.fields.map(([f, l, t, req]) => {
          const p = { value: form[f] || '', required: !!req, onChange: (e) => setForm({ ...form, [f]: e.target.value }) };
          if (t === 'count') return <label key={f}>{l}<input readOnly value={lines(form.attendees).length} /></label>;
          if (t === 'sites' || t === 'people') {
            const groups = t === 'sites' ? [['', sites.map((s) => s.name)]] : people;
            const names = groups.flatMap((g) => g[1]);
            const picked = String(form[f] || '').split('\n');
            const put = (a) => setForm({ ...form, [f]: a.join('\n') });
            return (<fieldset key={f} className="wide sitePick"><legend>{l} (اختر واحداً أو أكثر)</legend>
              {t === 'people' && !names.length && <p className="note">لا توجد أسماء في الهيكل الإداري.</p>}
              {groups.map(([g, list]) => <div key={g}>{g && <strong>{g}</strong>}{list.map((n) => <label key={n}><input type="checkbox" checked={picked.includes(n)} onChange={(e) => put(e.target.checked ? [...picked.filter(Boolean), n] : picked.filter((x) => x !== n))} />{n}</label>)}</div>)}
              <textarea rows={2} aria-label="إضافة من خارج القائمة" placeholder={t === 'people' ? 'حضور من خارج الهيكل (مثل موظفي أكتد): كل اسم في سطر' : 'مكان آخر: كل مكان في سطر'} value={picked.filter((x) => !names.includes(x)).join('\n')} onChange={(e) => put([...picked.filter((x) => names.includes(x)), e.target.value])} />
            </fieldset>);
          }
          return (<label key={f} className={t === 'area' ? 'wide' : ''}>{l}{req ? ' *' : ''}
            {t === 'area' ? <textarea rows={3} {...p} /> : Array.isArray(t) ? <select {...p}>{t.map((o) => <option key={o}>{o}</option>)}</select>
              : <><input type={t === 'date' || t === 'time' ? t : 'text'} list={t === 'site' ? 'recSites' : undefined} {...p} /></>}
          </label>);
        })}</div>
        <datalist id="recSites">{sites.map((s) => <option key={s.id} value={s.name} />)}</datalist>
        <div className="orgActions"><button className="btn">حفظ</button><button type="button" className="orgCancel" onClick={() => setForm(null)}>إلغاء</button></div>
      </form></div></div>)}
  </>);
}
