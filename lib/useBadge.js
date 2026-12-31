'use client';
import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';

// عدّاد الطلبات المباشر: ما ينتظرني، ولمسؤول الموقع الردود الجديدة على طلباته
export function useBadge(profile, tab, notify) {
  const [count, setCount] = useState(0);
  const last = useRef(null);
  useEffect(() => {
    last.current = null; setCount(0);
    const role = profile?.role;
    if (!role || role === 'none') return;
    const c = collection(db, 'requests');
    const site = role === 'site';
    const key = 'seen-' + profile.siteId;
    if (site && tab === 'requests') { try { localStorage.setItem(key, String(Date.now() / 1000)); } catch {} }
    const qs = site ? [query(c, where('siteId', '==', profile.siteId))]
      : role === 'data' ? (profile.siteIds || []).map((id) => query(c, where('siteId', '==', id)))
      : [query(c, where('status', '==', 'pendingHead'))];
    const parts = [];
    const unsubs = qs.map((q, i) => onSnapshot(q, (sn) => {
      let seen = 0; try { seen = Number(localStorage.getItem(key)) || 0; } catch {}
      parts[i] = sn.docs.map((d) => d.data()).filter((r) => (site
        ? tab !== 'requests' && ['approved', 'rejected'].includes(r.status) && (r.updatedAt?.seconds || 0) > seen
        : r.status === (role === 'data' ? 'pendingMember' : 'pendingHead'))).length;
      if (Object.keys(parts).length < qs.length) return;
      const n = parts.reduce((a, b) => a + b, 0);
      if (last.current !== null && n > last.current) notify(site ? 'وصل رد على طلباتك' : 'وصل طلب جديد');
      last.current = n; setCount(n);
    }, () => {}));
    return () => unsubs.forEach((u) => u());
  }, [profile, tab === 'requests']);
  return count;
}
