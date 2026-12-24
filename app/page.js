'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, getDocsFromCache, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
<<<<<<< Updated upstream
import { auth, db } from '../lib/firebase';
=======
import { auth, db, missingEnv } from '../lib/firebase';
import { calcStats, STAT_KEYS } from '../lib/stats';
import Dashboard from '../components/Dashboard';
import UsersView from '../components/UsersView';
>>>>>>> Stashed changes
import { siteIdOf } from '../lib/importer';
import { writeBatch } from 'firebase/firestore';
import { Icon } from '../components/Icons';
import Logo from '../components/Logo';
import Login from '../components/Login';
import SitesGrid from '../components/SitesGrid';
import SiteView from '../components/SiteView';
import ImportView from '../components/ImportView';
import WipeSites from '../components/WipeSites';
import CommitteesView from '../components/CommitteesView';
import ReportsView from '../components/ReportsView';
import DelegatesView from '../components/DelegatesView';
import GlobalSearch from '../components/GlobalSearch';
import { healFamily } from '../lib/importer';

const ROLES = { admin: 'مدير المنطقة', data: 'لجنة البيانات', site: 'مسؤول موقع' };
const SOON = {
  nominations: 'طلبات الترشيح من المؤسسة، واختيار كل موقع لأسماء أسره، ومراجعتك وقبولك أو رفضك، وتتبع الاستلام.',
  equipment: 'سجل المعدات المسلَّمة لكل موقع (أدوات نظافة، سلالم، عربات، رمل، عدّة...) بالكمية والتاريخ والمستلم.',
<<<<<<< Updated upstream
  users: 'إنشاء حسابات مسؤولي المواقع واللجان وتحديد صلاحية كل واحد دون الحاجة لـ Firebase Console.',
=======
>>>>>>> Stashed changes
};
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const calc = (list) => ({ families: list.length, people: list.reduce((t, f) => t + (Number.isFinite(f.members) ? f.members : 0), 0), review: list.filter((f) => f.needsReview).length });

export default function Page() {
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('sites');
  const [openSite, setOpenSite] = useState(null);
  const [families, setFamilies] = useState([]);
  const [siteDocs, setSiteDocs] = useState([]);
  const [allReady, setAllReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState(null);
  const [searchTarget, setSearchTarget] = useState('');
  const [online, setOnline] = useState(true);
  const fresh = useRef(new Set()); const busy = useRef(new Set());

  const notify = useCallback((text, bad) => { setToast({ text, bad }); setTimeout(() => setToast(null), 2600); }, []);
  useEffect(() => {
    const u = () => setOnline(navigator.onLine); u();
    window.addEventListener('online', u); window.addEventListener('offline', u);
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u); };
  }, []);
<<<<<<< Updated upstream
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u || null);
    if (u) { const s = await getDoc(doc(db, 'users', u.uid)); setProfile(s.exists() ? s.data() : { role: 'none' }); }
    else setProfile(null);
  }), []);
=======
  useEffect(() => { if (!auth) { setUser(null); return; } return onAuthStateChanged(auth, async (u) => {
    setUser(u || null);
    if (u) { const s = await getDoc(doc(db, 'users', u.uid)); setProfile(s.exists() ? s.data() : { role: 'none' }); }
    else setProfile(null);
  }); }, []);
  useEffect(() => { if (profile?.role === 'site') setTab('sites'); }, [profile]);
>>>>>>> Stashed changes

  const role = profile?.role; const isSiteRole = role === 'site'; const staff = role === 'admin' || role === 'data';

  // 1) قائمة المواقع: مستندات صغيرة فقط (ملخص كل موقع)
  const loadSites = useCallback(async () => {
    const map = (sn) => sn.docs.map((d) => ({ id: d.id, ...d.data() }));
    try { const c = await getDocsFromCache(collection(db, 'sites')); if (c.docs.length) setSiteDocs(map(c)); } catch {}
    try { setSiteDocs(map(await getDocs(collection(db, 'sites')))); } catch (e) { notify('تعذّر تحميل المواقع: ' + (e.code || e.message), true); }
  }, [notify]);

  // 2) أسر موقع واحد: تُحمَّل عند فتحه فقط
  const loadSite = useCallback(async (id) => {
    if (!id || fresh.current.has(id) || busy.current.has(id)) return;
    busy.current.add(id); setTick((t) => t + 1);
    const q = query(collection(db, 'families'), where('siteId', '==', id));
    const put = (sn) => setFamilies((l) => [...l.filter((f) => f.siteId !== id), ...sn.docs.map((d) => healFamily({ _id: d.id, ...d.data() }))]);
    try { const c = await getDocsFromCache(q); if (c.docs.length) put(c); } catch {}
    try { put(await getDocs(q)); fresh.current.add(id); } catch (e) { notify('تعذّر تحميل أسر الموقع: ' + (e.code || e.message), true); }
    busy.current.delete(id); setTick((t) => t + 1);
  }, [notify]);

  // 3) كل الأسر: فقط عند الاستيراد (لفحص تكرار الهويات)
  const loadAll = useCallback(async () => {
    if (allReady) return;
    try {
      const sn = await getDocs(collection(db, 'families'));
      setFamilies(sn.docs.map((d) => healFamily({ _id: d.id, ...d.data() })));
      sn.docs.forEach((d) => fresh.current.add(d.data().siteId)); setAllReady(true); setTick((t) => t + 1);
    } catch (e) { notify('تعذّر تحميل السجلات: ' + (e.code || e.message), true); }
  }, [allReady, notify]);

  useEffect(() => { if (!profile || role === 'none') return; if (isSiteRole) loadSite(profile.siteId); else loadSites(); }, [profile, role, isSiteRole, loadSite, loadSites]);
  useEffect(() => { if (openSite) loadSite(openSite); }, [openSite, loadSite]);
  useEffect(() => { if ((tab === 'import' || tab === 'reports') && staff) loadAll(); }, [tab, staff, loadAll]);

  // مواقع بلا ملخص بعد: نحسبه مرة واحدة في الخلفية
  useEffect(() => {
    if (!staff) return;
<<<<<<< Updated upstream
    const need = siteDocs.filter((s) => !s.stats && !fresh.current.has(s.id) && !busy.current.has(s.id));
=======
    const need = siteDocs.filter((s) => s.stats?.v !== 2 && !fresh.current.has(s.id) && !busy.current.has(s.id));
>>>>>>> Stashed changes
    if (need.length) (async () => { for (const s of need) await loadSite(s.id); })();
  }, [siteDocs, staff, loadSite]);

  // نحدّث ملخص الموقع المحفوظ كلما تغيّرت أسره (بعد تحميلها من الخادم)
  useEffect(() => {
    if (!staff) return;
    siteDocs.forEach((s) => {
      if (!fresh.current.has(s.id)) return;
<<<<<<< Updated upstream
      const st = calc(families.filter((f) => f.siteId === s.id));
      if (!s.stats || s.stats.families !== st.families || s.stats.people !== st.people || s.stats.review !== st.review) {
=======
      const st = calcStats(families.filter((f) => f.siteId === s.id));
      if (s.stats?.v !== 2 || STAT_KEYS.some((k) => s.stats[k] !== st[k])) {
>>>>>>> Stashed changes
        setSiteDocs((l) => l.map((x) => (x.id === s.id ? { ...x, stats: st } : x)));
        updateDoc(doc(db, 'sites', s.id), { stats: st }).catch(() => {});
      }
    });
  }, [families, siteDocs, tick, staff]);

  const sitesView = useMemo(() => {
    const m = {};
    siteDocs.forEach((s) => (m[s.id] = { id: s.id, name: s.name, stats: s.stats, list: [] }));
    families.forEach((f) => { (m[f.siteId] ||= { id: f.siteId, name: f.siteName, list: [] }).list.push(f); });
    return m;
  }, [families, siteDocs]);

  const actions = useMemo(() => {
    const fail = (what) => (e) => { notify(`تعذّر ${what}: ${e.code || e.message}`, true); fresh.current.clear(); setTick((t) => t + 1); loadSites(); };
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
      async renameSite(id, oldName, name) {
        const [sites, fams] = await Promise.all([getDocs(collection(db, 'sites')), getDocs(query(collection(db, 'families'), where('siteId', '==', id)))]);
        if (sites.docs.some((d) => d.id !== id && d.data().name === name)) throw new Error('يوجد موقع بهذا الاسم');
        const refs = fams.docs.map((d) => d.ref);
        for (let i = 0; i < refs.length; i += 400) { const b = writeBatch(db); refs.slice(i, i + 400).forEach((r) => b.update(r, { siteName: name })); await b.commit(); }
        await updateDoc(doc(db, 'sites', id), { name, updatedAt: serverTimestamp() });
        // مندوب الموقع مربوط بالاسم (يعدّله المدير فقط)
        try { const reps = await getDocs(query(collection(db, 'delegates'), where('name', '==', oldName))); await Promise.all(reps.docs.map((d) => updateDoc(d.ref, { name }))); } catch {}
<<<<<<< Updated upstream
        setSiteDocs((l) => l.map((x) => (x.id === id ? { ...x, name } : x)));
        setFamilies((l) => l.map((f) => (f.siteId === id ? { ...f, siteName: name } : f)));
      },
      async addSite(name, taken) { const id = siteIdOf(taken ? name + Date.now() : name); setSiteDocs((l) => [...l, { id, name, stats: { families: 0, people: 0, review: 0 } }]); fresh.current.add(id); setDoc(doc(db, 'sites', id), { name, stats: { families: 0, people: 0, review: 0 }, updatedAt: serverTimestamp() }, { merge: true }).catch(fail('إضافة الموقع')); },
=======
        try { const us = await getDocs(query(collection(db, 'users'), where('siteId', '==', id))); await Promise.all(us.docs.map((d) => updateDoc(d.ref, { siteName: name }))); } catch {}
        setSiteDocs((l) => l.map((x) => (x.id === id ? { ...x, name } : x)));
        setFamilies((l) => l.map((f) => (f.siteId === id ? { ...f, siteName: name } : f)));
      },
      async addSite(name, taken) { const id = siteIdOf(taken ? name + Date.now() : name); setSiteDocs((l) => [...l, { id, name, stats: calcStats([]) }]); fresh.current.add(id); setDoc(doc(db, 'sites', id), { name, stats: calcStats([]), updatedAt: serverTimestamp() }, { merge: true }).catch(fail('إضافة الموقع')); },
>>>>>>> Stashed changes
      async removeSite(id) { setSiteDocs((l) => l.filter((x) => x.id !== id)); deleteDoc(doc(db, 'sites', id)).catch(fail('حذف الموقع')); },
    };
  }, [notify, loadSites]);

<<<<<<< Updated upstream
=======
  if (missingEnv.length) return (<div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard">
    <h1>إعدادات Firebase غير مكتملة</h1><p className="note">أضف هذه المتغيرات في Vercel (Settings ← Environment Variables) ثم أعد النشر:</p>
    <ul dir="ltr">{missingEnv.map((k) => <li key={k}><code>{k}</code></li>)}</ul></div></section></div>);
>>>>>>> Stashed changes
  if (user === undefined) return <p className="note" style={{ padding: 24 }}>جارٍ التحميل…</p>;
  if (!user) return <Login />;
  if (profile && role === 'none')
    return <div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard"><h1>لا توجد صلاحية</h1><p className="note">حسابك غير مفعّل بعد. أرسل هذا المعرّف لمدير المنطقة:</p><code>{user.uid}</code><br /><br /><button className="btn ghost" onClick={() => signOut(auth)}>تسجيل الخروج</button></div></section></div>;

  const NAV = [
    ['sites', isSiteRole ? 'موقعي' : 'المواقع', ['admin', 'data', 'site']], ['nominations', 'الترشيحات', ['admin', 'data', 'site']],
    ['equipment', 'المعدات والتعهدات', ['admin', 'data', 'site']], ['committees', 'الهيكل الإداري', ['admin', 'data']],
    ['delegates', 'مندوبو المواقع', ['admin', 'data']],
    ['reports', 'التقارير', ['admin', 'data']], ['import', 'استيراد من Excel', ['admin', 'data']], ['users', 'المستخدمون', ['admin']],
  ].filter((x) => x[2].includes(role));
  if (staff) NAV.unshift(['dashboard', 'لوحة التحكم']);
  const mySite = isSiteRole ? (sitesView[profile.siteId] || { id: profile.siteId, name: profile.siteName || 'موقعي', list: [] }) : null;
  const current = !isSiteRole && openSite ? sitesView[openSite] : null;
  const siteLoading = (id) => !fresh.current.has(id);

  return (<div className="shell">
    <aside className="side">
      <div className="brand"><Logo size={44} /><div><strong>لجنة النصر الغربي - اكتد</strong><small>{ROLES[role]}</small></div></div>
      <nav>{NAV.map(([id, label]) => (
        <button key={id} aria-current={tab === id} onClick={() => { setTab(id); setOpenSite(null); }}>
          <Icon n={id} /><span>{label}</span>{SOON[id] && <em>قريباً</em>}</button>))}</nav>
      <div className="me"><small>{user.email}</small><button onClick={() => signOut(auth)}><Icon n="out" s={16} /> خروج</button></div>
    </aside>
    <main>
      <GlobalSearch profile={profile} role={role} onChoose={(item) => {
        setSearchTarget(item.searchTerm || item.title);
        if (item.type === 'family' || item.type === 'site') { setTab('sites'); setOpenSite(item.siteId || item.id); }
        else if (item.type === 'committee') setTab('committees');
        else if (item.type === 'delegate') setTab('delegates');
      }} />
      {!online && <div className="offline">لا يوجد اتصال بالإنترنت. تعديلاتك تُحفظ على جهازك وتُرسل تلقائياً عند عودة الاتصال.</div>}
<<<<<<< Updated upstream
=======
      {tab === 'dashboard' && staff && <Dashboard sites={Object.values(sitesView)} role={role} onSearch={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))} onOpenSite={(id) => { setSearchTarget(''); setTab('sites'); setOpenSite(id); }} onNav={(t) => { setTab(t); setOpenSite(null); }} />}
      {tab === 'users' && role === 'admin' && <UsersView sites={Object.values(sitesView)} notify={notify} />}
>>>>>>> Stashed changes
      {tab === 'sites' && isSiteRole && <SiteView site={mySite} all={families} actions={actions} loading={siteLoading(mySite.id)} initialSearch={searchTarget} />}
      {tab === 'sites' && !isSiteRole && (current
        ? <SiteView canRename={staff} site={current} all={families} actions={actions} loading={siteLoading(current.id)} onBack={() => setOpenSite(null)} initialSearch={searchTarget} />
        : <SitesGrid sites={Object.values(sitesView)} onOpen={setOpenSite} actions={actions} />)}
      {tab === 'import' && staff && <ImportView existing={families} ready={allReady} onDone={async () => { fresh.current.clear(); setFamilies([]); setAllReady(false); await loadSites(); setTab('sites'); notify('تم الاستيراد ✓'); }} />}
      {tab === 'import' && role === 'admin' && <WipeSites onDone={async () => { fresh.current.clear(); setFamilies([]); setAllReady(false); await loadSites(); setTab('sites'); notify('تم حذف المواقع والأسر ✓'); }} />}
      {tab === 'delegates' && staff && <DelegatesView canEdit={role === 'admin'} notify={notify} initialSearch={searchTarget} />}
      {tab === 'committees' && staff && <CommitteesView canEdit={role === 'admin'} notify={notify} initialSearch={searchTarget} />}
      {tab === 'reports' && staff && <ReportsView sites={Object.values(sitesView)} ready={allReady} />}
      {SOON[tab] && <div className="card soonBox"><h2>{NAV.find((x) => x[0] === tab)?.[1]}</h2><p>{SOON[tab]}</p><p className="note">هذه الوحدة قيد البناء ولم تُفعَّل بعد.</p></div>}
    </main>
    {toast && <div className={'toast' + (toast.bad ? ' bad' : '')} role="status">{toast.text}</div>}
  </div>);
}
