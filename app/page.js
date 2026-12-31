'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, getDocsFromCache, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db, missingEnv } from '../lib/firebase';
import { calcStats, STAT_KEYS } from '../lib/stats';
import Dashboard from '../components/Dashboard';
import FindFamilies from '../components/FindFamilies';
import { saveExcel } from '../lib/excel';
import UsersView from '../components/UsersView';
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
import BackupView from '../components/BackupView';
import { useBadge } from '../lib/useBadge';
import LogView from '../components/LogView';
import { logAction, setMe } from '../lib/log';
import Records from '../components/Records';
import Requests from '../components/Requests';
import { healFamily } from '../lib/importer';

const ROLES = { admin: 'مدير المنطقة', data: 'عضو بيانات', datahead: 'مسؤول ملف البيانات', deputy: 'نائبة مدير المنطقة', site: 'مسؤول موقع' };
const SOON = {
  nominations: 'طلبات الترشيح من المؤسسة، واختيار كل موقع لأسماء أسره، ومراجعتك وقبولك أو رفضك، وتتبع الاستلام.',
};
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const MEMBER_TABS = ['sites', 'requests', 'nominations', 'meetings', 'delegates']; // صفحات عضو البيانات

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
  const [searchTarget, setSearchTarget] = useState('');
  const [online, setOnline] = useState(true);
  const fresh = useRef(new Set()); const busy = useRef(new Set());

  const notify = useCallback((text, bad) => { setToast({ text, bad }); setTimeout(() => setToast(null), 2600); }, []);
  useEffect(() => {
    const u = () => setOnline(navigator.onLine); u();
    window.addEventListener('online', u); window.addEventListener('offline', u);
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u); };
  }, []);
  useEffect(() => { if (!auth) { setUser(null); return; } return onAuthStateChanged(auth, async (u) => {
    setUser(u || null);
    if (u) { const s = await getDoc(doc(db, 'users', u.uid)); const pr = s.exists() ? s.data() : { role: 'none' }; setMe(pr); setProfile(pr); }
    else { setMe(null); setProfile(null); }
  }); }, []);
  // رقم الصفحة في الرابط (#sites) ليعمل «فتح في تبويب جديد» وزر الرجوع
  useEffect(() => {
    if (!profile) return;
    const read = () => {
      const h = window.location.hash.slice(1);
      if (profile.role === 'site') setTab(['sites', 'requests', 'nominations', 'equipment', 'import', 'log'].includes(h) ? h : 'sites');
      else if (profile.role === 'data') setTab(MEMBER_TABS.includes(h) ? h : 'sites');
      else setTab(h || 'dashboard');
      setOpenSite(null);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [profile]);
  useEffect(() => { if (profile) window.history.replaceState(null, '', '#' + tab); }, [tab]);

  const deputy = profile?.role === 'deputy'; const role = deputy ? 'admin' : profile?.role; const isSiteRole = role === 'site'; const full = role === 'admin' || role === 'datahead'; const member = role === 'data'; const staff = full || member;
  const myIds = useMemo(() => (isSiteRole ? [profile.siteId] : profile?.siteIds || []), [profile, isSiteRole]);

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
      const c = collection(db, 'families');
      const qs = member ? myIds.map((id) => query(c, where('siteId', '==', id))) : [c];
      const sn = { docs: (await Promise.all(qs.map((q) => getDocs(q)))).flatMap((s) => s.docs) };
      setFamilies(sn.docs.map((d) => healFamily({ _id: d.id, ...d.data() })));
      sn.docs.forEach((d) => fresh.current.add(d.data().siteId)); setAllReady(true); setTick((t) => t + 1);
    } catch (e) { notify('تعذّر تحميل السجلات: ' + (e.code || e.message), true); }
  }, [allReady, notify, member, myIds]);

  useEffect(() => { if (!profile || role === 'none') return; if (isSiteRole) loadSite(profile.siteId); else loadSites(); }, [profile, role, isSiteRole, loadSite, loadSites]);
  useEffect(() => { if (openSite) loadSite(openSite); }, [openSite, loadSite]);
  useEffect(() => { if ((tab === 'import' || tab === 'reports') && staff) loadAll(); }, [tab, staff, loadAll]);

  // مواقع بلا ملخص بعد: نحسبه مرة واحدة في الخلفية
  useEffect(() => {
    if (!staff) return;
    const need = siteDocs.filter((s) => (!member || myIds.includes(s.id)) && s.stats?.v !== 2 && !fresh.current.has(s.id) && !busy.current.has(s.id));
    if (need.length) (async () => { for (const s of need) await loadSite(s.id); })();
  }, [siteDocs, staff, loadSite]);

  // نحدّث ملخص الموقع المحفوظ كلما تغيّرت أسره (بعد تحميلها من الخادم)
  useEffect(() => {
    if (!staff) return;
    siteDocs.forEach((s) => {
      if (!fresh.current.has(s.id)) return;
      const st = calcStats(families.filter((f) => f.siteId === s.id));
      if (s.stats?.v !== 2 || STAT_KEYS.some((k) => s.stats[k] !== st[k])) {
        setSiteDocs((l) => l.map((x) => (x.id === s.id ? { ...x, stats: st } : x)));
        updateDoc(doc(db, 'sites', s.id), { stats: st }).catch(() => {});
      }
    });
  }, [families, siteDocs, tick, staff]);

  const sitesView = useMemo(() => {
    const m = {};
    siteDocs.forEach((s) => (m[s.id] = { id: s.id, name: s.name, stats: s.stats, list: [] }));
    families.forEach((f) => { (m[f.siteId] ||= { id: f.siteId, name: f.siteName, list: [] }).list.push(f); });
    if (member) Object.keys(m).forEach((id) => { if (!myIds.includes(id)) delete m[id]; });
    return m;
  }, [families, siteDocs, member, myIds]);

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
        try { const us = await getDocs(query(collection(db, 'users'), where('siteId', '==', id))); await Promise.all(us.docs.map((d) => updateDoc(d.ref, { siteName: name }))); } catch {}
        setSiteDocs((l) => l.map((x) => (x.id === id ? { ...x, name } : x)));
        setFamilies((l) => l.map((f) => (f.siteId === id ? { ...f, siteName: name } : f)));
      },
      async addSite(name, taken) { const id = siteIdOf(taken ? name + Date.now() : name); setSiteDocs((l) => [...l, { id, name, stats: calcStats([]) }]); fresh.current.add(id); setDoc(doc(db, 'sites', id), { name, stats: calcStats([]), updatedAt: serverTimestamp() }, { merge: true }).catch(fail('إضافة الموقع')); },
      async deleteSite(id, name) {
        const snap = await getDocs(query(collection(db, 'families'), where('siteId', '==', id)));
        // نسخة احتياطية قبل الحذف
        if (snap.size) await saveExcel(`نسخة احتياطية - ${name}.xlsx`, [{ name, head: ['#', 'رب الأسرة', 'رقم الهوية', 'الزوج/ة', 'هوية الزوج/ة', 'الجوال', 'عدد الأفراد', 'الإقامة'],
          rows: snap.docs.map((d, i) => { const f = d.data(); return [i + 1, f.headName, f.idNo, f.spouseName, f.spouseId, f.mobile, f.members, f.residency]; }) }]);
        for (let i = 0; i < snap.docs.length; i += 400) { const b = writeBatch(db); snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit(); }
        await deleteDoc(doc(db, 'sites', id));
        fresh.current.delete(id);
        setFamilies((l) => l.filter((f) => f.siteId !== id)); setSiteDocs((l) => l.filter((x) => x.id !== id));
      },
      async removeSite(id) { setSiteDocs((l) => l.filter((x) => x.id !== id)); deleteDoc(doc(db, 'sites', id)).catch(fail('حذف الموقع')); },
    };
  }, [notify, loadSites]);

  const staffActions = useMemo(() => ({
    ...actions,
    async save(rec) { const id = await actions.save(rec); logAction(rec._id ? 'تعديل أسرة' : 'إضافة أسرة', rec.headName, rec.siteId || openSite || ''); return id; },
    async remove(id) { const f = families.find((x) => x._id === id); await actions.remove(id); logAction('حذف أسرة', f?.headName, f?.siteId || ''); },
  }), [actions, families, openSite]);

  // مسؤول الموقع لا يكتب في السجلات مباشرة: كل تغيير يصبح طلباً
  const siteActions = useMemo(() => {
    const plain = (o) => { const { _id, createdAt, updatedAt, ...rest } = o || {}; return JSON.parse(JSON.stringify(rest)); };
    const send = (action, familyId, data, before) => addDoc(collection(db, 'requests'), { action, familyId, siteId: profile.siteId, data: { ...data, siteId: profile.siteId }, before, status: 'pendingMember', by: user.uid, createdAt: serverTimestamp() });
    return {
      ...actions, pending: true,
      async save(rec) {
        const old = families.find((f) => f._id === rec._id);
        const id = rec._id || doc(collection(db, 'families')).id;
        await send(old ? 'update' : 'create', id, plain(rec), old ? plain(old) : null);
        logAction(old ? 'طلب تعديل أسرة' : 'طلب إضافة أسرة', rec.headName);
        return id;
      },
      async remove(id) { const old = plain(families.find((f) => f._id === id)); await send('delete', id, old, old); logAction('طلب حذف أسرة', old.headName); },
    };
  }, [actions, families, profile, user]);

  if (missingEnv.length) return (<div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard">
    <h1>إعدادات Firebase غير مكتملة</h1><p className="note">أضف هذه المتغيرات في Vercel (Settings ← Environment Variables) ثم أعد النشر:</p>
    <ul dir="ltr">{missingEnv.map((k) => <li key={k}><code>{k}</code></li>)}</ul></div></section></div>);
  const badge = useBadge(profile, tab, notify);

  if (user === undefined) return <p className="note" style={{ padding: 24 }}>جارٍ التحميل…</p>;
  if (!user) return <Login />;
  if (profile && role === 'none')
    return <div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard"><h1>لا توجد صلاحية</h1><p className="note">حسابك غير مفعّل بعد. أرسل هذا المعرّف لمدير المنطقة:</p><code>{user.uid}</code><br /><br /><button className="btn ghost" onClick={() => signOut(auth)}>تسجيل الخروج</button></div></section></div>;

  const NAV = [
    ['sites', isSiteRole ? 'موقعي' : 'المواقع', ['admin', 'data', 'site']], ['requests', 'الطلبات', ['admin', 'data', 'site']], ['nominations', 'الترشيحات', ['admin', 'data', 'site']],
    ['equipment', 'العهد والتعهدات', ['admin', 'data', 'site']], ['meetings', 'المحاضر والزيارات', ['admin', 'data']], ['committees', 'الهيكل الإداري', ['admin', 'data']],
    ['delegates', 'مندوبو المواقع', ['admin', 'data']],
    ['reports', 'التقارير', ['admin', 'data']], ['import', 'استيراد من Excel', ['site']], ['log', 'سجل العمليات', ['admin', 'site']], ['backup', 'النسخ الاحتياطي', ['admin']], ['users', 'المستخدمون', ['admin']],
  ].filter((x) => x[2].includes(role === 'datahead' ? (x[0] === 'import' ? 'site' : x[0] === 'log' || x[0] === 'backup' ? 'admin' : 'data') : role))
    .filter((x) => !(deputy && x[0] === 'users'))
    .filter((x) => !member || MEMBER_TABS.includes(x[0]));
  if (full) NAV.unshift(['dashboard', 'لوحة التحكم']);
  const mySite = isSiteRole ? (sitesView[profile.siteId] || { id: profile.siteId, name: profile.siteName || 'موقعي', list: [] }) : null;
  const current = !isSiteRole && openSite ? sitesView[openSite] : null;
  const siteLoading = (id) => !fresh.current.has(id);

  return (<div className="shell">
    <aside className="side">
      <div className="brand"><Logo size={44} /><div><strong>لجنة النصر الغربي - اكتد</strong><small>{ROLES[profile?.role]}</small></div></div>
      <nav>{NAV.map(([id, label]) => (
        <a key={id} href={'#' + id} aria-current={tab === id} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; setTab(id); setOpenSite(null); }}>
          <Icon n={id} /><span>{label}</span>{SOON[id] && <em>قريباً</em>}{id === 'requests' && badge > 0 && <em className="badge">{badge}</em>}</a>))}</nav>
      <div className="me"><small>{user.email}</small><button onClick={() => signOut(auth)}><Icon n="out" s={16} /> خروج</button></div>
    </aside>
    <main data-tab={tab === 'sites' && !current && !isSiteRole ? 'sites' : tab}>
      <GlobalSearch profile={profile} role={role} onChoose={(item) => {
        setSearchTarget(item.searchTerm || item.title);
        if (item.type === 'family' || item.type === 'site') { setTab('sites'); setOpenSite(item.siteId || item.id); }
        else if (item.type === 'committee') setTab('committees');
        else if (item.type === 'delegate') setTab('delegates');
      }} />
      {!online && <div className="offline">لا يوجد اتصال بالإنترنت. تعديلاتك تُحفظ على جهازك وتُرسل تلقائياً عند عودة الاتصال.</div>}
      {tab === 'dashboard' && full && <Dashboard sites={Object.values(sitesView)} role={profile.role} onSearch={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))} onOpenSite={(id) => { setSearchTarget(''); setTab('sites'); setOpenSite(id); }} onNav={(t) => { setTab(t); setOpenSite(null); }} />}
      {tab === 'users' && role === 'admin' && !deputy && <UsersView sites={Object.values(sitesView)} notify={notify} />}
      {tab === 'sites' && isSiteRole && <SiteView site={mySite} all={families} actions={siteActions} canDelete canEdit loading={siteLoading(mySite.id)} initialSearch={searchTarget} />}
      {tab === 'sites' && !isSiteRole && (current
        ? <SiteView canRename={full} canDelete={full} canEdit={full} site={current} all={families} actions={staffActions} loading={siteLoading(current.id)} onBack={() => setOpenSite(null)} initialSearch={searchTarget} />
        : <SitesGrid sites={Object.values(sitesView)} onOpen={(id) => { setSearchTarget(''); setOpenSite(id); }} actions={actions}
          canDelete={role === 'admin' && !deputy} canAdd={full} finder={(onTerm) => <FindFamilies onTerm={onTerm} families={families} ready={allReady} onNeed={loadAll} onOpen={(id, term) => { setSearchTarget(term); setOpenSite(id); }} />} />)}
      {tab === 'import' && (role === 'datahead' || isSiteRole) && <ImportView site={isSiteRole ? mySite : null} uid={user.uid} existing={families} ready={isSiteRole ? !siteLoading(mySite.id) : allReady} onDone={async () => { fresh.current.clear(); setFamilies([]); setAllReady(false); await loadSites(); setTab('sites'); notify('تم الاستيراد ✓'); }} />}
      {tab === 'users' && role === 'admin' && !deputy && <WipeSites onDone={async () => { fresh.current.clear(); setFamilies([]); setAllReady(false); await loadSites(); setTab('sites'); notify('تم حذف المواقع والأسر ✓'); }} />}
      {tab === 'delegates' && staff && <DelegatesView canEdit={role === 'admin'} notify={notify} initialSearch={searchTarget} />}
      {tab === 'committees' && full && <CommitteesView canEdit={role === 'admin'} notify={notify} initialSearch={searchTarget} />}
      {tab === 'reports' && staff && <ReportsView sites={Object.values(sitesView)} ready={allReady} />}
      {((tab === 'equipment' && !member) || (tab === 'meetings' && staff)) && <Records key={tab} kind={tab} canEdit={staff} siteId={isSiteRole ? profile.siteId : ''} sites={Object.values(sitesView)} notify={notify} />}
      {tab === 'requests' && <Requests role={role} siteIds={myIds} families={families} notify={notify} onApplied={(id) => { fresh.current.clear(); setFamilies([]); setAllReady(false); loadSite(id); }} />}
      {tab === 'log' && (full || isSiteRole) && <LogView siteId={isSiteRole ? profile.siteId : ''} notify={notify} />}
      {tab === 'backup' && full && <BackupView notify={notify} />}
      {SOON[tab] && <div className="card soonBox"><h2>{NAV.find((x) => x[0] === tab)?.[1]}</h2><p>{SOON[tab]}</p><p className="note">هذه الوحدة قيد البناء ولم تُفعَّل بعد.</p></div>}
    </main>
    {toast && <div className={'toast' + (toast.bad ? ' bad' : '')} role="status">{toast.text}</div>}
  </div>);
}
