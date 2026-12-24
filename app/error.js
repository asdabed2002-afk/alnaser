'use client';
// يعرض سبب أي خطأ غير متوقع بدل صفحة فاضية
export default function Error({ error, reset }) {
  return (<div className="loginPage"><section className="formSide" style={{ gridColumn: '1 / -1' }}><div className="loginCard">
    <h1>حدث خطأ غير متوقع</h1><p className="note">أرسل هذا النص للمطوّر:</p>
    <code dir="ltr">{String(error?.message || error)}</code><br /><br />
    <button className="btn" onClick={reset}>إعادة المحاولة</button></div></section></div>);
}
