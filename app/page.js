'use client';
import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { prepare, siteIdOf, FLAGS } from '../lib/importer';
import { exportFamilies, exportPdf } from '../lib/exporter';

const ROLES = { admin: 'مدير المنطقة', data: 'لجنة البيانات', site: 'مسؤول موقع' };
const canWriteAll = (p) => p && (p.role === 'admin' || p.role === 'data');
const n = (v) => (Number.isFinite(v) ? v : 0);
const fmt = (v) => Number(v).toLocaleString('en');

export default function Page() {
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('sites');
  const [openSite, setOpenSite] = useState(null);
  const [families, setFamilies] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u || null);
    if (u) { const s = await getDoc(doc(db, 'users', u.uid)); setProfile(s.exists() ? s.data() : { role: 'none' }); }
    else setProfile(null);
  }), []);

  async function load() {
    if (!profile || profile.role === 'none') return;
    setLoading(true);
    const base = collection(db, 'families');
    const q = profile.role === 'site' ? query(base, where('siteId', '==', profile.siteId)) : base;
    const snap = await getDocs(q);
    setFamilies(snap.docs.map((d) => ({ _id: d.id, ...d.data() })));
    setLoading(false);
  }
  useEffect(() => { load(); }, [profile]);

  // تجميع الأسر حسب الموقع: كل موقع قائمة منفصلة تماماً
  const bySite = useMemo(() => {
    const m = {};
    families.forEach((f) => { (m[f.siteId] ||= { id: f.siteId, name: f.siteName, list: [] }).list.push(f); });
    return m;
  }, [families]);

  if (user === undefined) return <p className="note" style={{ padding: 24 }}>جارٍ التحميل…</p>;
  if (!user) return <Login />;
  if (profile && profile.role === 'none')
    return <div className="login"><h1>لا توجد صلاحية</h1><p className="note">حسابك غير مفعّل بعد. أرسل هذا المعرّف لمدير المنطقة:</p><code>{user.uid}</code><p><button className="btn ghost" onClick={() => signOut(auth)}>تسجيل الخروج</button></p></div>;

  const isSiteRole = profile?.role === 'site';
  const current = isSiteRole ? bySite[profile.siteId] : openSite && bySite[openSite];
  const role = profile?.role;
  const NAV = [
    ['sites', isSiteRole ? 'موقعي' : 'المواقع', ['admin', 'data', 'site']],
    ['nominations', 'الترشيحات', ['admin', 'data', 'site']],
    ['equipment', 'المعدات والتعهدات', ['admin', 'data', 'site']],
    ['committees', 'اللجان والأنشطة', ['admin', 'data', 'site']],
    ['reports', 'التقارير', ['admin', 'data']],
    ['import', 'استيراد من Excel', ['admin', 'data']],
    ['users', 'المستخدمون والصلاحيات', ['admin']],
  ].filter(([, , roles]) => roles.includes(role));
  const READY = ['sites', 'import'];
  const SOON = {
    nominations: 'طلبات الترشيح من المؤسسة، واختيار كل موقع لأسماء أسره، ومراجعتك وقبولك أو رفضك، وتتبع الاستلام.',
    equipment: 'سجل المعدات المسلَّمة لكل موقع (أدوات نظافة، سلالم، عربات، رمل، عدّة...) بالكمية والتاريخ والمستلم.',
    committees: 'اللجان الـ 11: أعضاؤها وأنشطتها ومهامها واجتماعاتها، مع ربطها بالمواقع.',
    reports: 'تقارير موحّدة للمنطقة وللمواقع، بتصدير Excel وPDF رسمي.',
    users: 'إنشاء حسابات مسؤولي المواقع واللجان وتحديد صلاحية كل واحد دون الحاجة لـ Firebase Console.',
  };

  return (<div className="shell">
    <aside className="side">
      <div className="brand"><strong>منطقة غرب النصر</strong><small>{ROLES[profile?.role]}<br />{user.email}</small></div>
      <nav>
        {NAV.map(([id, label]) => (
          <button key={id} aria-current={tab === id} onClick={() => { setTab(id); setOpenSite(null); }}>
            {label}{!READY.includes(id) && <em>قريباً</em>}
          </button>))}
      </nav>
      <button className="out" onClick={() => signOut(auth)}>تسجيل الخروج</button>
    </aside>
    <main>
      {tab === 'sites' && loading && <p className="note">جارٍ التحميل…</p>}
      {tab === 'sites' && !loading && isSiteRole && (current ? <SiteView site={current} /> : <p className="note">لا توجد بيانات لموقعك بعد.</p>)}
      {tab === 'sites' && !loading && !isSiteRole && (current
        ? <SiteView site={current} onBack={() => setOpenSite(null)} />
        : <SitesGrid sites={Object.values(bySite)} onOpen={setOpenSite} />)}
      {tab === 'import' && canWriteAll(profile) && <Import existing={families} onDone={async () => { await load(); setTab('sites'); }} />}
      {SOON[tab] && <div className="soonBox"><h2>{NAV.find(([id]) => id === tab)?.[1]}</h2><p>{SOON[tab]}</p><p className="note">هذه الوحدة قيد البناء ولم تُفعَّل بعد.</p></div>}
    </main>
  </div>);
}

function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState('');
  async function go(e) { e.preventDefault(); setErr(''); try { await signInWithEmailAndPassword(auth, email, pw); } catch { setErr('البريد أو كلمة المرور غير صحيحة.'); } }
  return (<form className="login" onSubmit={go}>
    <h1>تسجيل الدخول</h1>
    <label>البريد الإلكتروني<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
    <label>كلمة المرور<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
    {err && <div className="err">{err}</div>}
    <button className="btn" style={{ width: '100%' }}>دخول</button>
  </form>);
}

function SitesGrid({ sites, onOpen }) {
  if (!sites.length) return <p className="note">لا توجد مواقع بعد. استورد أول ملف من تبويب «استيراد من Excel».</p>;
  return (<>
    <h2>المواقع ({sites.length})</h2>
    <div className="grid">
      {sites.sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((s) => {
        const people = s.list.reduce((t, f) => t + n(f.members), 0);
        const review = s.list.filter((f) => f.needsReview).length;
        return (<button key={s.id} className="site" onClick={() => onOpen(s.id)}>
          <strong>{s.name}</strong>
          <span>{fmt(s.list.length)} أسرة • {fmt(people)} فرد</span>
          <span className={review ? 'warnTxt' : 'okTxt'}>{review ? `${fmt(review)} بحاجة مراجعة` : 'كل السجلات سليمة'}</span>
        </button>);
      })}
    </div>
  </>);
}

const BANDS = [
  ['من 0 إلى 5', ['m0_2', 'm2_6'], ['f0_2', 'f2_6']],
  ['من 6 إلى 17', ['m6_11', 'm11_18'], ['f6_11', 'f11_18']],
  ['من 18 إلى 59', ['m18_60'], ['f18_60']],
  ['60 فأكثر', ['m60'], ['f60']],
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
    disabled: sum('disabled'), chronic: sum('chronic'), injured: sum('injured'), pregnant: sum('pregnant'), unaccompanied: sum('unaccompanied'),
    bands: BANDS.map(([label, m, f]) => ({ label, m: ageSum(m), f: ageSum(f) })), ageFamilies: agesIn.length,
    residency: group('residency'), marital: group('marital'),
  };
}

function SiteView({ site, onBack }) {
  const [q, setQ] = useState(''); const [onlyReview, setOnlyReview] = useState(false);
  const s = useMemo(() => computeStats(site.list), [site]);
  const shown = useMemo(() => site.list.filter((f) => (!onlyReview || f.needsReview) && (!q || `${f.headName} ${f.idNo} ${f.mobile}`.includes(q.trim()))), [site, q, onlyReview]);

  return (<>
    {onBack && <button className="btn ghost" onClick={onBack}>العودة إلى المواقع</button>}
    <h2>{site.name}</h2>
    <div className="stats">
      <div className="stat"><b>{fmt(s.families)}</b><span>أسرة</span></div>
      <div className="stat"><b>{fmt(s.people)}</b><span>فرد</span></div>
      <div className="stat"><b>{fmt(s.womanHeaded)}</b><span>أسرة تعيلها امرأة</span></div>
      <div className="stat"><b>{fmt(s.childHeaded)}</b><span>أسرة يعيلها طفل</span></div>
      <div className="stat"><b>{fmt(s.disabled)}</b><span>ذوو إعاقة</span></div>
      <div className="stat"><b>{fmt(s.chronic)}</b><span>أمراض مزمنة</span></div>
      <div className="stat"><b>{fmt(s.pregnant)}</b><span>حوامل ومرضعات</span></div>
      <div className="stat"><b>{fmt(s.injured)}</b><span>مصابون</span></div>
      <div className="stat warn"><b>{fmt(s.review)}</b><span>بحاجة مراجعة</span></div>
    </div>

    <div className="two">
      <div className="tbl"><table>
        <thead><tr><th>الفئة العمرية</th><th>ذكور</th><th>إناث</th><th>المجموع</th></tr></thead>
        <tbody>{s.bands.map((b) => <tr key={b.label}><td>{b.label}</td><td>{fmt(b.m)}</td><td>{fmt(b.f)}</td><td>{fmt(b.m + b.f)}</td></tr>)}</tbody>
      </table>
      <p className="note" style={{ padding: '0 12px' }}>محسوبة من {fmt(s.ageFamilies)} أسرة من أصل {fmt(s.families)} أدخلت الفئات العمرية.</p></div>
      <div className="tbl"><table>
        <thead><tr><th>الإقامة</th><th>الأسر</th></tr></thead>
        <tbody>{s.residency.map(([k, v]) => <tr key={k}><td>{k}</td><td>{fmt(v)}</td></tr>)}</tbody>
        <thead><tr><th>الحالة الاجتماعية</th><th>الأسر</th></tr></thead>
        <tbody>{s.marital.map(([k, v]) => <tr key={k}><td>{k}</td><td>{fmt(v)}</td></tr>)}</tbody>
      </table></div>
    </div>

    <h3>أسر الموقع</h3>
    <div className="bar">
      <input placeholder="بحث بالاسم أو الهوية أو الجوال" value={q} onChange={(e) => setQ(e.target.value)} />
      <label><input type="checkbox" checked={onlyReview} onChange={(e) => setOnlyReview(e.target.checked)} /> المراجعة فقط</label>
      <span style={{ flex: 1 }} />
      <button className="btn ghost" disabled={!shown.length} onClick={() => exportFamilies(shown, `${site.name}.xlsx`)}>تصدير Excel</button>
      <button className="btn ghost" disabled={!shown.length} onClick={() => exportPdf(shown, `كشف أسر ${site.name}`)}>تصدير PDF</button>
    </div>
    <div className="tbl"><table>
      <thead><tr><th>ربّ الأسرة</th><th>الهوية</th><th>الجوال</th><th>الأفراد</th><th>الحالة</th><th>الملاحظات</th></tr></thead>
      <tbody>
        {!shown.length && <tr><td colSpan="6">لا توجد نتائج.</td></tr>}
        {shown.slice(0, 300).map((f) => (<tr key={f._id}>
          <td>{f.headName}</td><td>{f.idNo}</td><td>{f.mobile}</td><td>{f.members ?? '—'}</td>
          <td><span className={'tag' + (f.needsReview ? '' : ' ok')}>{f.needsReview ? 'مراجعة' : 'سليم'}</span></td>
          <td className="flags">{(f.flags || []).map((k) => FLAGS[k]).join(' • ')}</td>
        </tr>))}
      </tbody>
    </table></div>
    {shown.length > 300 && <p className="note">يُعرض أول 300 سجل. استخدم البحث أو التصدير للباقي.</p>}
  </>);
}

function Import({ existing, onDone }) {
  const [prep, setPrep] = useState(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');

  async function pick(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setMsg(''); setBusy(true);
    try { setPrep(await prepare(file, new Set(existing.map((f) => f.idNo)))); }
    catch { setMsg('تعذّرت قراءة الملف. تأكد أنه Excel بصيغة .xlsx بنفس أعمدة النموذج.'); setPrep(null); }
    setBusy(false);
  }

  async function save() {
    setBusy(true); setMsg('');
    try {
      const batchId = Date.now().toString(36);
      const ops = [];
      prep.sites.forEach((name) => ops.push({ ref: doc(db, 'sites', siteIdOf(name)), data: { name, updatedAt: serverTimestamp() }, merge: true }));
      prep.fams.forEach((f) => ops.push({ ref: doc(collection(db, 'families')), data: { ...f, siteId: siteIdOf(f.siteName || 'غير محدد'), importBatch: batchId, createdAt: serverTimestamp() } }));
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(db);
        ops.slice(i, i + 400).forEach((o) => (o.merge ? b.set(o.ref, o.data, { merge: true }) : b.set(o.ref, o.data)));
        await b.commit();
      }
      onDone();
    } catch (e) { setMsg('فشل الحفظ: ' + (e.code || e.message)); }
    setBusy(false);
  }

  return (<>
    <div className="drop">
      <p><b>اختر ملف Excel للموقع</b> (نفس نموذج المواقع)</p>
      <input type="file" accept=".xlsx" onChange={pick} />
      <p className="note">تُستورد كل السجلات. الناقص والمكرر يدخل ويُعلَّم «مراجعة» ولا يُحذف شيء.</p>
    </div>
    {busy && <p className="note">جارٍ المعالجة…</p>}
    {msg && <div className="err">{msg}</div>}
    {prep && (<>
      <div className="stats">
        <div className="stat"><b>{prep.total}</b><span>أسرة في الملف</span></div>
        <div className="stat"><b>{prep.individuals.toLocaleString('en')}</b><span>فرد</span></div>
        <div className="stat warn"><b>{prep.review}</b><span>بحاجة مراجعة</span></div>
        <div className="stat warn"><b>{prep.dupes}</b><span>هويات مكررة</span></div>
      </div>
      <p className="note">المواقع في الملف: {prep.sites.join('، ')}</p>
      <button className="btn" disabled={busy} onClick={save}>حفظ {prep.total} أسرة في النظام</button>
    </>)}
  </>);
}
