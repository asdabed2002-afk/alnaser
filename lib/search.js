// توحيد النص العربي للبحث: يتجاهل التشكيل والهمزات والتاء المربوطة والأرقام الهندية
export const norm = (s) => String(s ?? '')
  .replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase().replace(/\s+/g, ' ').trim();

// مصادر البحث: أضف مصدراً جديداً (مثل المندوبين) بإضافة سطر هنا فقط
export function buildIndex({ sites, families, members }) {
  const out = [];
  sites.forEach((s) => out.push({ type: 'site', id: s.id, title: s.name, sub: 'موقع', hay: norm(s.name) }));
  families.forEach((f) => out.push({
    type: 'family', id: f._id, siteId: f.siteId, title: f.headName || '— بدون اسم —', sub: `${f.siteName} • هوية ${f.idNo || '—'}`,
    hay: norm([f.headName, f.spouseName, f.idNo, f.spouseId, f.mobile, f.mobile2].join(' ')),
  }));
  members.forEach((m) => out.push({ type: 'member', id: m._id, title: m.name, sub: `${m.committee} • ${m.role}`, hay: norm([m.name, m.idNo, m.phone, m.committee].join(' ')) }));
  return out;
}

export function runSearch(index, q, limit = 30) {
  const nq = norm(q); if (nq.length < 2) return [];
  const t = nq.split(' ');
  const res = [];
  for (const it of index) {
    if (!t.every((w) => it.hay.includes(w))) continue;
    const ti = norm(it.title);
    res.push({ ...it, sc: (ti.startsWith(t[0]) ? 2 : 0) + (ti.includes(' ' + t[0]) ? 1 : 0) + (it.type === 'site' ? 1 : 0) });
  }
  return res.sort((a, b) => b.sc - a.sc || a.title.localeCompare(b.title, 'ar')).slice(0, limit);
}
