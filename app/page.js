'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, getDocsFromCache, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db, missingEnv } from '../lib/firebase';
import { siteIdOf } from '../lib/importer';
import { Icon } from '../components/Icons';
import Logo from '../components/Logo';
import Login from '../components/Login';
import SitesGrid from '../components/SitesGrid';
import SiteView from '../components/SiteView';
import ImportView from '../components/ImportView';
import OrgView from '../components/OrgView';
import GlobalSearch from '../components/GlobalSearch';
import Dashboard from '../components/Dashboard';
import { calcStats, STAT_KEYS } from '../lib/stats';

const ROLES = { admin: 'مدير المنطقة', data: 'لجنة البيانات', site: 'مسؤول موقع' };
const SOON = {
  nominations: 'طلبات الترشيح من المؤسسة، واختيار كل موقع لأسماء أسره، ومراجعتك وقبولك أو رفضك، وتتبع الاستلام.',
  equipment: 'سجل المعدات المسلَّمة لكل موقع (أدوات نظافة، سلالم، عربات، رمل، عدّة...) بالكمية والتاريخ والمستلم.',
  reports: 'تقارير موحّدة للمنطقة وللمواقع، بتصدير Excel وPDF رسمي.',
  users: 'إنشاء حسابات مسؤولي المواقع واللجان وتحديد صلاحية كل واحد دون الحاجة لـ Firebase Console.',
};
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export default function Page() {
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('dashboard');
  const [openSite, setOpenSite] = useState(null);
  const [families, setFamilies] = useState([]);
  const [siteDocs, setSiteDocs] = useState([]);
  const [allReady, setAllReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState(null);
  const [online, setOnline] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [focus, setFocus] = useState(null);
  const [orgQ, setOrgQ] = useState('');
  const fresh = useRef(new Set()); const busy = useRef(new Set());

  const notify = useCallback((text, bad) => { setToast({ text, bad }); setTimeout(() => setToast(null), 2600); }, []);
  useEffect(() => {
    const u = () => setOnline(navigator.onLine); u();
    window.addEventListener('online', u); window.addEventListener('offline', u);
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u); };
  }, []);
  useEffect(() => {
    if (!auth) { setUser(null); return; }
    return onAuthStateChanged(auth, async (u) => {
      setUser(u || null);
      if (u) { const s = await getDoc(doc(db, 'users', u.uid)); setProfile(s.exists() ? s.data() : { role: 'none' }); }
      else setProfile(null);
    });
  }, []);

  const role = profile?.role; const isSiteRole = role === 'site'; const staff = role === 'admin' || role === 'data';
  useEffect(() => { if (isSiteRole) setTab('sites'); }, [isSiteRole]);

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
    const put = (sn) => setFamilies((l) => [...l.filter((f) => f.siteId !== id), ...sn.docs.map((d) => ({ _id: d.id, ...d.data() }))]);
    try { const c = await getDocsFromCache(q); if (c.docs.length) put(c); } catch {}
    try { put(await getDocs(q)); fresh.current.add(id); } catch (e) { notify('تعذّر تحميل أسر الموقع: ' + (e.code || e.message), true); }
    busy.current.delete(id); setTick((t) => t + 1);
  }, [notify]);

  // 3) كل الأسر: فقط عند الاستيراد (لفحص تكرار الهويات)
  const loadAll = useCallback(async () => {
    if (allReady) return;
    try {
      const sn = await getDocs(collection(db, 'families'));
      setFamilies(sn.docs.map((d) => ({ _id: d.id, ...d.data() })));
      sn.docs.forEach((d) => fresh.current.add(d.data().siteId)); setAllReady(true); setTick((t) => t + 1);
    } catch (e) { notify('تعذّر تحميل السجلات: ' + (e.code || e.message), true); }
  }, [allReady, notify]);

  useEffect(() => { if (!profile || role === 'none') return; if (isSiteRole) loadSite(profile.siteId); else loadSites(); }, [profile, role, isSiteRole, loadSite, loadSites]);
  useEffect(() => { if (openSite) loadSite(openSite); }, [openSite, loadSite]);
  useEffect(() => { if (tab === 'import' && staff) loadAll(); }, [tab, staff, loadAll]);
  useEffect(() => {
    const h = (e) => { if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) { e.preventDefault(); setSearchOpen(true); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  useEffect(() => { if (searchOpen && staff) loadAll(); }, [searchOpen, staff, loadAll]);

  // مواقع بلا ملخص بعد: نحسبه مرة واحدة في الخلفية
  useEffect(() => {
    if (!staff) return;
    const need = siteDocs.filter((s) => (!s.stats || s.stats.v !== 2) && !fresh.current.has(s.id) && !busy.current.has(s.id));
    if (need.length) (async () => { for (const s of need) await loadSite(s.id); })();
  }, [siteDocs, staff, loadSite]);

  // نحدّث ملخص الموقع المحفوظ كلما تغيّرت أسره (بعد تحميلها من الخادم)
  useEffect(() => {
    if (!staff) return;
    siteDocs.forEach((s) => {
      if (!fresh.current.has(s.id)) return;
      const st = calcStats(families.filter((f) => f.siteId === s.id));
      if (!s.stats || s.stats.v !== 2 || STAT_KEYS.some((k) => s.stats[k] !== st[k])) {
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

  const searchSites = useMemo(() => Object.values(sitesView).map((s) => ({ id: s.id, name: s.name })), [sitesView]);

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
      async addSite(name) { const id = siteIdOf(name); setSiteDocs((l) => [...l, { id, name, stats: calcStats([]) }]); fresh.current.add(id); setDoc(doc(db, 'sites', id), { name, stats: calcStats([]), updatedAt: serverTimestamp() }, { merge: true }).catch(fail('إضافة الموقع')); },
      async removeSite(id) { setSiteDocs((l) => l.filter((x) => x.id !== id)); deleteDoc(doc(db, 'sites', id)).catch(fail('حذف الموقع')); },
    };
  }, [notify, loadSites]);

  if (missingEnv.length) return (<div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard">
    <h1>إعدادات Firebase غير مكتملة</h1><p className="note">هذه البيئة لا تصلها المتغيرات التالية. أضفها في Vercel (Settings ← Environment Variables) مع تفعيل Preview ثم أعد النشر:</p>
    <ul dir="ltr" style={{ textAlign: 'left' }}>{missingEnv.map((k) => <li key={k}><code>{k}</code></li>)}</ul></div></section></div>);
  if (user === undefined) return <p className="note" style={{ padding: 24 }}>جارٍ التحميل…</p>;
  if (!user) return <Login />;
  if (profile && role === 'none')
    return <div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard"><h1>لا توجد صلاحية</h1><p className="note">حسابك غير مفعّل بعد. أرسل هذا المعرّف لمدير المنطقة:</p><code>{user.uid}</code><br /><br /><button className="btn ghost" onClick={() => signOut(auth)}>تسجيل الخروج</button></div></section></div>;

  const NAV = [
    ['dashboard', 'لوحة التحكم', ['admin', 'data']], ['sites', isSiteRole ? 'موقعي' : 'المواقع', ['admin', 'data', 'site']], ['nominations', 'الترشيحات', ['admin', 'data', 'site']],
    ['equipment', 'المعدات والتعهدات', ['admin', 'data', 'site']], ['committees', 'الهيكل التنظيمي', ['admin', 'data']],
    ['reports', 'التقارير', ['admin', 'data']], ['import', 'استيراد من Excel', ['admin', 'data']], ['users', 'المستخدمون', ['admin']],
  ].filter((x) => x[2].includes(role));
  const mySite = isSiteRole ? (sitesView[profile.siteId] || { id: profile.siteId, name: profile.siteName || 'موقعي', list: [] }) : null;
  const current = !isSiteRole && openSite ? sitesView[openSite] : null;
  const siteLoading = (id) => !fresh.current.has(id);

  function onPick(r) {
    setSearchOpen(false);
    if (r.type === 'member') { setOrgQ(r.title); setTab('committees'); setOpenSite(null); return; }
    setTab('sites');
    if (r.type === 'site') { if (!isSiteRole) setOpenSite(r.id); return; }
    if (!isSiteRole) setOpenSite(r.siteId);
    setFocus({ id: r.id, n: Date.now() });
  }

  return (<div className="shell">
    <aside className="side">
      <div className="brand"><Logo size={44} /><div><strong>منطقة غرب النصر</strong><small>{ROLES[role]}</small></div></div>
      <nav>{NAV.map(([id, label]) => (
        <button key={id} aria-current={tab === id} onClick={() => { setTab(id); setOpenSite(null); }}>
          <Icon n={id} /><span>{label}</span>{SOON[id] && <em>قريباً</em>}</button>))}</nav>
      <div className="me"><small>{user.email}</small><button onClick={() => signOut(auth)}><Icon n="out" s={16} /> خروج</button></div>
    </aside>
    <main>
      <div className="topbar"><button className="searchTrigger" onClick={() => setSearchOpen(true)}><Icon n="search" s={18} /><span>ابحث عن اسم أو هوية أو رقم هاتف…</span><kbd>Ctrl K</kbd></button></div>
      {!online && <div className="offline">لا يوجد اتصال بالإنترنت. تعديلاتك تُحفظ على جهازك وتُرسل تلقائياً عند عودة الاتصال.</div>}
      {tab === 'dashboard' && staff && <Dashboard sites={Object.values(sitesView)} role={role} onSearch={() => setSearchOpen(true)} onOpenSite={(id) => { setTab('sites'); setOpenSite(id); }} onNav={(t) => { setTab(t); setOpenSite(null); }} />}
      {tab === 'sites' && isSiteRole && <SiteView site={mySite} all={families} actions={actions} focus={focus} loading={siteLoading(mySite.id)} />}
      {tab === 'sites' && !isSiteRole && (current
        ? <SiteView site={current} all={families} actions={actions} focus={focus} loading={siteLoading(current.id)} onBack={() => setOpenSite(null)} />
        : <SitesGrid sites={Object.values(sitesView)} onOpen={setOpenSite} actions={actions} />)}
      {tab === 'import' && staff && <ImportView existing={families} ready={allReady} onDone={async () => { fresh.current.clear(); setFamilies([]); setAllReady(false); await loadSites(); setTab('sites'); notify('تم الاستيراد ✓'); }} />}
      {tab === 'committees' && staff && <OrgView key={orgQ} initialQ={orgQ} notify={notify} />}
      {SOON[tab] && <div className="card soonBox"><h2>{NAV.find((x) => x[0] === tab)?.[1]}</h2><p>{SOON[tab]}</p><p className="note">هذه الوحدة قيد البناء ولم تُفعَّل بعد.</p></div>}
    </main>
    <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} onPick={onPick} families={families} sites={searchSites} staff={staff} ready={allReady} />
    {toast && <div className={'toast' + (toast.bad ? ' bad' : '')} role="status">{toast.text}</div>}
  </div>);
}
