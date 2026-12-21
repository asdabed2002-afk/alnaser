'use client';
import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';

export default function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await signInWithEmailAndPassword(auth, email, pw); }
    catch (x) { setErr(x.code === 'auth/invalid-api-key' ? 'إعدادات Firebase غير صحيحة.' : 'البريد أو كلمة المرور غير صحيحة.'); }
    setBusy(false);
  }
  return (<div className="loginWrap"><form className="login" onSubmit={go}>
    <div className="logo">غ</div>
    <h1>منطقة غرب النصر</h1><p className="note">النظام الإداري — تسجيل الدخول</p>
    <label>البريد الإلكتروني<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
    <label>كلمة المرور<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
    {err && <div className="err">{err}</div>}
    <button className="btn" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'دخول'}</button>
  </form></div>);
}
