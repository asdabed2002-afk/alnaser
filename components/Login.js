'use client';
import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { logAction, setMe } from '../lib/log';
import Logo from './Logo';
import { Icon } from './Icons';

const FEATS = [['committees', 'إدارة الأسر والأفراد بسهولة'], ['equipment', 'تنظيم وتوزيع المعدات والمساعدات'], ['users', 'وصول آمن للمصرّح لهم فقط'], ['reports', 'تقارير وكشوفات معتمدة بالختم']];

export default function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const c = await signInWithEmailAndPassword(auth, email, pw);
      const u = (await getDoc(doc(db, 'users', c.user.uid))).data() || {}; setMe(u); logAction('تسجيل دخول', u.siteName || ''); }
    catch (x) { setErr(x.code === 'auth/invalid-api-key' ? 'إعدادات Firebase غير صحيحة.' : 'البريد أو كلمة المرور غير صحيحة.'); }
    setBusy(false);
  }
  return (<div className="loginPage">
    <section className="hero">
      <div className="heroBrand"><Logo size={72} /><div><h2>لجنة النصر الغربي - اكتد</h2><span className="chip">لوحة إدارة النظام</span></div></div>
      <h1>أهلاً بعودتك،<br />إدارة أدقّ.. وعطاء أوسع</h1>
      <p>نظام متكامل لإدارة الأسر والمواقع واللجان، وتنظيم المساعدات وإصدار الكشوفات والتقارير — بكل سهولة ودقة.</p>
      <div className="feats">{FEATS.map(([i, t]) => <div key={t}><span className="fi"><Icon n={i} s={20} /></span>{t}</div>)}</div>
      <div className="values"><b>كرامة تجمعنا.. وأمل بيننا</b><span>محبة • عطاء • تكافل • تآخي • مودة</span></div>
    </section>
    <section className="formSide">
      <form className="loginCard" onSubmit={go}>
        <h1>تسجيل دخول الإداريين</h1><p className="note">أدخل بياناتك للوصول إلى لوحة الإدارة</p>
        <label>البريد الإلكتروني<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus dir="ltr" /></label>
        <label>كلمة المرور
          <div className="pwBox"><input type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} required dir="ltr" />
            <button type="button" onClick={() => setShow(!show)}>{show ? 'إخفاء' : 'إظهار'}</button></div></label>
        {err && <div className="err">{err}</div>}
        <button className="btn big" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'تسجيل الدخول'}</button>
      </form>
      <p className="secure"><Icon n="users" s={14} /> دخول آمن — للموظفين المصرّح لهم فقط</p>
    </section>
  </div>);
}
