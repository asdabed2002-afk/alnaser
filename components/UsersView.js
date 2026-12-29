'use client';
import { useEffect, useState } from 'react';
import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, inMemoryPersistence, initializeAuth, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

// ننشئ الحساب عبر تطبيق ثانوي حتى لا يخرج المدير من حسابه
async function createAccount(email, password) {
  const app = initializeApp(auth.app.options, 'creator' + Date.now());
  try {
    const a = initializeAuth(app, { persistence: inMemoryPersistence });
    const { user } = await createUserWithEmailAndPassword(a, email, password);
    await signOut(a);
    return user.uid;
  } finally { await deleteApp(app); }
}
const ERR = { 'auth/email-already-in-use': 'البريد مسجّل مسبقاً. اربطه بإدخال معرّف المستخدم (UID)', 'auth/weak-password': 'كلمة المرور 6 خانات على الأقل', 'auth/invalid-email': 'البريد غير صحيح', 'auth/operation-not-allowed': 'إنشاء الحسابات معطّل في Firebase' };
const EMPTY = { name: '', email: '', password: '', uid: '', role: 'site', siteId: '' };

export default function UsersView({ sites, notify }) {
  const [list, setList] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const sorted = [...sites].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const load = async () => {
    try { setList((await getDocs(collection(db, 'users'))).docs.map((d) => ({ ...d.data(), id: d.id }))); }
    catch (e) { setList([]); notify('تعذّر التحميل: ' + (e.code || e.message), true); }
  };
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(uid, data, msg) {
    await setDoc(doc(db, 'users', uid), data, { merge: true }); notify(msg); await load();
  }
  const link = (siteId) => ({ role: 'site', siteId, siteName: sites.find((s) => s.id === siteId)?.name || '' });
  async function add() {
    const email = f.email.trim(), uidIn = f.uid.trim();
    if (f.role === 'site' && !f.siteId) return notify('اختر الموقع', true);
    if (!uidIn && (!email || !f.password)) return notify('أدخل البريد وكلمة المرور', true);
    if (uidIn === auth.currentUser.uid) return notify('لا يمكنك تغيير صلاحية حسابك', true);
    setBusy(true);
    try {
      const uid = uidIn || await createAccount(email, f.password);
      await save(uid, { name: f.name.trim(), ...(email && { email }), ...(f.role === 'site' ? link(f.siteId) : { role: f.role }) }, 'تم ربط الحساب ✓');
      setF(EMPTY);
    } catch (e) { notify(ERR[e.code] || 'تعذّر الحفظ: ' + (e.code || e.message), true); }
    setBusy(false);
  }
  const free = sorted.filter((s) => !(list || []).some((u) => u.role === 'site' && u.siteId === s.id));
  return (<>
    <div className="pageHead"><h2>المستخدمون {list && <span className="count">{list.length}</span>}</h2></div>
    <section className="orgPanel" style={{ marginTop: 0, padding: 22 }}>
      <h3 style={{ marginTop: 0 }}>إضافة مستخدم</h3>
      <div className="orgFields">
        <label>اسم المدير<input value={f.name} onChange={set('name')} /></label>
        <label>الصلاحية<select value={f.role} onChange={set('role')}><option value="site">مدير موقع</option><option value="data">عضو بيانات</option><option value="datahead">مسؤول ملف البيانات</option><option value="deputy">نائبة مدير المنطقة</option></select></label>
        {f.role === 'site' && <label>الموقع<select value={f.siteId} onChange={set('siteId')}><option value="">— اختر —</option>{sorted.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        <label>البريد الإلكتروني<input type="email" dir="ltr" autoComplete="off" value={f.email} onChange={set('email')} /></label>
        <label>كلمة المرور<input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></label>
        <label>UID (لحساب موجود فقط)<input dir="ltr" value={f.uid} onChange={set('uid')} /></label>
      </div>
      <div className="orgActions"><button type="button" className="btn" disabled={busy} onClick={add}>{busy ? 'جارٍ الحفظ…' : 'حفظ وربط'}</button></div>
    </section>
    {list && free.length > 0 && <p className="note">مواقع بلا مدير ({free.length}): {free.map((s) => s.name).join('، ')}</p>}
    <section className="orgPanel">
      {!list && <p className="note">جارٍ التحميل…</p>}
      {(list || []).map((u) => (
        <article key={u.id}>
          <header><b>{u.name || u.email || u.id}</b><em>{{ admin: 'مدير المنطقة', data: 'عضو بيانات', datahead: 'مسؤول ملف البيانات', deputy: 'نائبة مدير المنطقة', site: 'مدير موقع' }[u.role] || u.role}</em><small dir="ltr">{u.email}</small>
            {u.role !== 'admin' && <span className="orgTools">
              {u.role === 'site' && <select aria-label="الموقع" value={sites.some((s) => s.id === u.siteId) ? u.siteId : ''} onChange={(e) => e.target.value && save(u.id, link(e.target.value), 'تم تغيير الموقع ✓').catch((x) => notify('تعذّر الحفظ: ' + x.code, true))}>
                <option value="">الموقع غير موجود، اختر</option>{sorted.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
              <button type="button" className="danger" onClick={() => confirm('إلغاء صلاحية هذا الحساب؟') && deleteDoc(doc(db, 'users', u.id)).then(load).catch((x) => notify('تعذّر الحذف: ' + x.code, true))}>إلغاء الصلاحية</button>
            </span>}
          </header>
          {u.role === 'data' && <fieldset className="sitePick"><legend>المواقع المسؤول عنها</legend><div>{sorted.map((s) => {
            const ids = u.siteIds || [];
            return <label key={s.id}><input type="checkbox" checked={ids.includes(s.id)} onChange={(e) => save(u.id, { siteIds: e.target.checked ? [...ids, s.id] : ids.filter((x) => x !== s.id) }, 'تم تحديث المواقع ✓').catch((x) => notify('تعذّر الحفظ: ' + x.code, true))} /> {s.name}</label>;
          })}</div></fieldset>}
        </article>))}
    </section>
  </>);
}
