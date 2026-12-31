'use client';
import { useEffect, useState } from 'react';
import { collection, doc, getDocs, query, serverTimestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { FIELDS } from '../lib/fields';
import { logAction } from '../lib/log';
import FamilyForm from './FamilyForm';

const STATUS = { pendingMember: 'بانتظار عضو البيانات', pendingHead: 'بانتظار مسؤول ملف البيانات', approved: 'معتمد', rejected: 'مرفوض' };
const ACTION = { create: 'إضافة أسرة', update: 'تعديل أسرة', delete: 'حذف أسرة' };
const show = (v) => (v && typeof v === 'object' ? Object.values(v).filter(Boolean).join(' / ') : String(v ?? ''));
const differs = (a, b) => JSON.stringify(a ?? '') !== JSON.stringify(b ?? '');

export default function Requests({ role, siteIds, families, notify, onApplied }) {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const full = role === 'admin' || role === 'datahead';
  const load = async () => {
    try {
      const c = collection(db, 'requests');
      const qs = full ? [c] : siteIds.map((id) => query(c, where('siteId', '==', id)));
      const snaps = await Promise.all(qs.map((q) => getDocs(q)));
      setList(snaps.flatMap((s) => s.docs.map((d) => ({ ...d.data(), id: d.id }))).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    } catch (e) { setList([]); notify('تعذّر تحميل الطلبات: ' + (e.code || e.message), true); }
  };
  useEffect(() => { load(); }, []);
  const canAct = (r) => (role === 'data' && r.status === 'pendingMember') || (full && r.status === 'pendingHead');

  async function run(job, msg) {
    setBusy(true);
    try { await job(); notify(msg); await load(); } catch (e) { notify('تعذّر التنفيذ: ' + (e.code || e.message), true); }
    setBusy(false);
  }
  const by = () => ({ [role === 'data' ? 'memberBy' : 'headBy']: auth.currentUser.email, updatedAt: serverTimestamp() });
  const approve = (r) => run(() => approveOne(r), 'تمت الموافقة ✓');
  const approveAll = () => {
    const todo = list.filter(canAct);
    if (confirm(`الموافقة على ${todo.length} طلب؟`)) run(async () => { for (const r of todo) await approveOne(r); }, 'تمت الموافقة على الكل ✓');
  };
  const approveOne = async (r) => {
    const ref = doc(db, 'requests', r.id);
    if (role === 'data') { await updateDoc(ref, { status: 'pendingHead', ...by() }); logAction('موافقة عضو البيانات', r.data.headName, r.siteId); return; }
    const fam = doc(db, 'families', r.familyId);
    const b = writeBatch(db);
    if (r.action === 'create') b.set(fam, { ...r.data, createdAt: serverTimestamp() });
    else if (r.action === 'delete') b.delete(fam);
    // نطبّق الحقول التي تغيّرت فقط حتى لا نمسح تعديلات أحدث
    else b.update(fam, { ...Object.fromEntries(Object.entries(r.data).filter(([key, v]) => differs(v, r.before?.[key]))), updatedAt: serverTimestamp() });
    b.update(ref, { status: 'approved', ...by() });
    await b.commit(); logAction('اعتماد نهائي: ' + ACTION[r.action], r.data.headName, r.siteId); onApplied(r.siteId);
  };
  const reject = (r) => {
    const reason = prompt('سبب الرفض')?.trim();
    if (reason) run(async () => { await updateDoc(doc(db, 'requests', r.id), { status: 'rejected', reason, ...by() }); logAction('رفض طلب', `${r.data.headName}: ${reason}`, r.siteId); }, 'تم رفض الطلب');
  };

  return (<>
    <div className="pageHead"><h2>الطلبات {list && <span className="count">{list.filter(canAct).length}</span>}</h2>
      <div className="orgActions">{(list || []).filter(canAct).length > 1 && <button type="button" className="btn" disabled={busy} onClick={approveAll}>موافقة على الكل</button>}<button type="button" className="btn" onClick={load}>تحديث</button></div></div>
    {!list && <p className="note">جارٍ التحميل…</p>}
    {list && !list.length && <p className="note">لا توجد طلبات.</p>}
    <div className="recList">{(list || []).map((r) => (
      <details key={r.id} className="rec" open={canAct(r)}>
        <summary><b>{r.data?.headName || 'بدون اسم'}</b><span>{ACTION[r.action]} • {r.data?.siteName}</span><span className={'tag' + (r.status === 'approved' ? ' ok' : '')}>{STATUS[r.status]}</span></summary>
        {r.reason && <p className="note">سبب الرفض: {r.reason}</p>}
        <dl>{[...FIELDS, { k: 'ages', l: 'الفئات العمرية' }].filter((f) => (r.action === 'update' ? differs(r.data[f.k], r.before?.[f.k]) : show(r.data?.[f.k])))
          .map((f) => <div key={f.k}><dt>{f.l}</dt><dd>{r.action === 'update' ? `${show(r.before?.[f.k]) || '—'} ← ` : ''}{show(r.data[f.k]) || '—'}</dd></div>)}</dl>
        {canAct(r) && <div className="orgTools">
          <button type="button" disabled={busy} onClick={() => approve(r)}>{role === 'data' ? 'موافقة وإرسال للمسؤول' : 'اعتماد نهائي'}</button>
          {full && r.action !== 'delete' && <button type="button" onClick={() => setEdit(r)}>تعديل</button>}
          <button type="button" className="danger" disabled={busy} onClick={() => reject(r)}>رفض</button>
        </div>}
      </details>))}</div>
    {edit && <FamilyForm family={{ ...edit.data, _id: edit.familyId }} all={families} mode="full" onClose={() => setEdit(null)} onNext={() => {}}
      onSave={async ({ _id, ...data }) => { await updateDoc(doc(db, 'requests', edit.id), { data: JSON.parse(JSON.stringify({ ...data, siteId: edit.siteId })), ...by() }); return _id; }}
      onSaved={() => { setEdit(null); notify('تم تعديل الطلب ✓'); load(); }} />}
  </>);
}
