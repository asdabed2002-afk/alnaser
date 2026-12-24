'use client';
import { useEffect, useState } from 'react';
export default function CountUp({ value }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(value); return; }
    let id; const start = performance.now();
    const step = (now) => { const p = Math.min(1, (now - start) / 900); setV(Math.round(value * (1 - (1 - p) ** 3))); if (p < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return Number(v).toLocaleString('en');
}
