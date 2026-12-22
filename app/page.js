'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, getDocsFromCache, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { siteIdOf } from '../lib/importer';
import { Icon } from '../components/Icons';
import Login from '../components/Login';
import SitesGrid from '../components/SitesGrid';
import SiteView from '../components/SiteView';
import ImportView from '../components/ImportView';

const ROLES = { admin: 'مدير المنطقة', data: 'لجنة البيانات', site: 'مسؤول موقع' };
const SOON = {
  nominations: 'طلبات الترشيح من المؤسسة، واختيار كل موقع لأسماء أسره، ومراجعتك وقبولك أو رفضك، وتتبع الاستلام.',
  equipment: 'سجل المعدات المسلَّمة لكل موقع (أدوات نظافة، سلالم، عربات، رمل، عدّة...) بالكمية والتاريخ والمستلم.',
  committees: 'اللجان الـ 11: أعضاؤها وأنشطتها ومهامها واجتماعاتها، مع ربطها بالمواقع.',
  reports: 'تقارير موحّدة للمنطقة وللمواقع، بتصدير Excel وPDF رسمي.',
  users: 'إنشاء حسابات مسؤولي المواقع واللجان وتحديد صلاحية كل واحد دون الحاجة لـ Firebase Console.',
};
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export default function Page() {
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('sites');
  const [openSite, setOpenSite] = useState(null);
  const [families, setFamilies] = useState([]);
  const [siteDocs, setSiteDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const u = () => setOnline(navigator.onLine); u();
    window.addEventListener('online', u); window.addEventListener('offline', u);
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u); };
  }, []);

  const notify = useCallback((text, bad) => { setToast({ text, bad }); setTimeout(() => setToast(null), 2600); }, []);

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u || null);
    if (u) { const s = await getDoc(doc(db, 'users', u.uid)); setProfile(s.exists() ? s.data() : { role: 'none' }); }
    else setProfile(null);
  }), []);

  const load = useCallback(async () => {
    if (!profile || profile.role === 'none') return;
    const isSite = profile.role === 'site';
    const fq = isSite ? query(collection(db, 'families'), where('siteId', '==', profile.siteId)) : collection(db, 'families');
    const mapF = (sn) => sn.docs.map((d) => ({ _id: d.id, ...d.data() }));
    setLoading(true);
    try { const c = await getDocsFromCache(fq); if (c.docs.length) { setFamilies(mapF(c)); setLoading(false); } } catch {}
    try {
      const [fs, ss] = await Promise.all([getDocs(fq), isSite ? Promise.resolve({ docs: [] }) : getDocs(collection(db, 'sites'))]);
      setFamilies(mapF(fs)); setSiteDocs(ss.docs.map((d) => ({ id: d.id, name: d.data().name })));
    } catch (e) { notify('تعذّر تحميل البيانات: ' + (e.code || e.message), true); }
    setLoading(false);
  }, [profile, notify]);
  useEffect(() => { load(); }, [load]);

  const bySite = useMemo(() => {
    const m = {};
    siteDocs.forEach((s) => (m[s.id] = { id: s.id, name: s.name, list: [] }));
    families.forEach((f) => { (m[f.siteId] ||= { id: f.siteId, name: f.siteName, list: [] }).list.push(f); });
    return m;
  }, [families, siteDocs]);

  // الحفظ فوري على الجهاز ثم يُرسل للخادم في الخلفية، وعند الفشل نُظهر الخطأ ونعيد التحميل
  const actions = useMemo(() => {
    const fail = (what) => (e) => { notify(`تعذّر ${what}: ${e.code || e.message}`, true); load(); };
    return {
      notify,
      async save(rec) {
        const { _id, ...data } = rec; const body = clean(data);
        if (_id) {
          setFamilies((l) => l.map((f) => (f._id === _id ? { ...f, ...body } : f)));
          updateDoc(doc(db, 'families', _id), { ...body, updatedAt: serverTimestamp() }).catch(fail('الحفظ'));
          return _id;
        }
        const ref = doc(collection(db, 'families'));
        setFamilies((l) => [...l, { _id: ref.id, ...body }]);
        setDoc(ref, { ...body, createdAt: serverTimestamp() }).catch(fail('الحفظ'));
        return ref.id;
      },
      async remove(id) { setFamilies((l) => l.filter((f) => f._id !== id)); deleteDoc(doc(db, 'families', id)).catch(fail('الحذف')); },
      async addSite(name) { const id = siteIdOf(name); setSiteDocs((l) => [...l, { id, name }]); setDoc(doc(db, 'sites', id), { name, updatedAt: serverTimestamp() }, { merge: true }).catch(fail('إضافة الموقع')); },
      async removeSite(id) { setSiteDocs((l) => l.filter((x) => x.id !== id)); deleteDoc(doc(db, 'sites', id)).catch(fail('حذف الموقع')); },
    };
  }, [notify, load]);

  if (user === undefined) return <p className="note" style={{ padding: 24 }}>جارٍ التحميل…</p>;
  if (!user) return <Login />;
  if (profile && profile.role === 'none')
    return <div className="loginWrap"><div className="login"><h1>لا توجد صلاحية</h1><p className="note">حسابك غير مفعّل بعد. أرسل هذا المعرّف لمدير المنطقة:</p><code>{user.uid}</code><br /><br /><button className="btn ghost" onClick={() => signOut(auth)}>تسجيل الخروج</button></div></div>;

  const role = profile?.role; const isSiteRole = role === 'site';
  const NAV = [
    ['sites', isSiteRole ? 'موقعي' : 'المواقع', 'sites', ['admin', 'data', 'site']],
    ['nominations', 'الترشيحات', 'nominations', ['admin', 'data', 'site']],
    ['equipment', 'المعدات والتعهدات', 'equipment', ['admin', 'data', 'site']],
    ['committees', 'اللجان والأنشطة', 'committees', ['admin', 'data', 'site']],
    ['reports', 'التقارير', 'reports', ['admin', 'data']],
    ['import', 'استيراد من Excel', 'import', ['admin', 'data']],
    ['users', 'المستخدمون', 'users', ['admin']],
  ].filter((x) => x[3].includes(role));
  const mySite = isSiteRole ? (bySite[profile.siteId] || { id: profile.siteId, name: profile.siteName || 'موقعي', list: [] }) : null;
  const current = !isSiteRole && openSite ? bySite[openSite] : null;

  return (<div className="shell">
    <aside className="side">
      <div className="brand"><div className="logo sm">غ</div><div><strong>منطقة غرب النصر</strong><small>{ROLES[role]}</small></div></div>
      <nav>{NAV.map(([id, label, icon]) => (
        <button key={id} aria-current={tab === id} onClick={() => { setTab(id); setOpenSite(null); }}>
          <Icon n={icon} /><span>{label}</span>{SOON[id] && <em>قريباً</em>}</button>))}</nav>
      <div className="me"><small>{user.email}</small><button onClick={() => signOut(auth)}><Icon n="out" s={16} /> خروج</button></div>
    </aside>
    <main>
      {!online && <div className="offline">لا يوجد اتصال بالإنترنت. تعديلاتك تُحفظ على جهازك وتُرسل تلقائياً عند عودة الاتصال.</div>}
      {tab === 'sites' && loading && <p className="note">جارٍ التحميل…</p>}
      {tab === 'sites' && !loading && isSiteRole && <SiteView site={mySite} all={families} actions={actions} />}
      {tab === 'sites' && !loading && !isSiteRole && (current
        ? <SiteView site={current} all={families} actions={actions} onBack={() => setOpenSite(null)} />
        : <SitesGrid sites={Object.values(bySite)} onOpen={setOpenSite} actions={actions} />)}
      {tab === 'import' && !isSiteRole && <ImportView existing={families} onDone={async () => { await load(); setTab('sites'); notify('تم الاستيراد ✓'); }} />}
      {SOON[tab] && <div className="card soonBox"><h2>{NAV.find((x) => x[0] === tab)?.[1]}</h2><p>{SOON[tab]}</p><p className="note">هذه الوحدة قيد البناء ولم تُفعَّل بعد.</p></div>}
    </main>
    {toast && <div className={'toast' + (toast.bad ? ' bad' : '')} role="status">{toast.text}</div>}
  </div>);
}
