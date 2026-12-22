'use client';
import { useState } from 'react';
// ضع شعار المنطقة في public/logo.png ليظهر هنا؛ وإلا يظهر حرف بديل
export default function Logo({ size = 48 }) {
  const [bad, setBad] = useState(false);
  if (bad) return <div className="logo" style={{ width: size, height: size, fontSize: size * 0.5 }}>غ</div>;
  return <img src="/logo.png" alt="شعار لجنة النصر الغربي - اكتد" width={size} height={size} className="logoImg" onError={() => setBad(true)} />;
}
