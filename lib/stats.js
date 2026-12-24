// ملخص الموقع المحفوظ في مستند الموقع (v2). يُحسب من أسر الموقع بعد تحميلها
export const STAT_KEYS = ['families', 'people', 'review', 'womanHeaded', 'childHeaded', 'disabled', 'chronic', 'injured', 'pregnant', 'resident', 'displaced'];
export const calcStats = (list) => {
  const sum = (k) => list.reduce((t, f) => t + (Number.isFinite(f[k]) ? f[k] : 0), 0);
  const cnt = (fn) => list.filter(fn).length;
  return {
    v: 2, families: list.length, people: sum('members'), review: cnt((f) => f.needsReview),
    womanHeaded: cnt((f) => f.womanHeaded === 1), childHeaded: cnt((f) => f.childHeaded === 1),
    disabled: sum('disabled'), chronic: sum('chronic'), injured: sum('injured'), pregnant: sum('pregnant'),
    resident: cnt((f) => f.residency === 'مقيم'), displaced: cnt((f) => f.residency === 'نازح'),
  };
};
