const yn = [['', '—'], ['0', 'لا'], ['1', 'نعم']];
export const FIELDS = [
  { k: 'headName', l: 'اسم ربّ الأسرة', t: 'text', req: 1 },
  { k: 'idNo', l: 'رقم الهوية (9 أرقام)', t: 'text', req: 1 },
  { k: 'sex', l: 'الجنس', t: 'sel', o: ['ذكر', 'انثى'], req: 1 },
  { k: 'marital', l: 'الحالة الاجتماعية', t: 'sel', o: ['متزوج/ة', 'اعزب/عزباء', 'مطلق/ة', 'ارمل/ة', 'مهجور/ة'], req: 1 },
  { k: 'spouseName', l: 'اسم الزوجة', t: 'text' },
  { k: 'spouseId', l: 'هوية الزوجة', t: 'text' },
  { k: 'mobile', l: 'الجوال', t: 'text', req: 1 },
  { k: 'mobile2', l: 'جوال بديل', t: 'text' },
  { k: 'residency', l: 'مقيم / نازح', t: 'sel', o: ['مقيم', 'نازح'], req: 1 },
  { k: 'origin', l: 'المكان الأصلي', t: 'text' },
  { k: 'members', l: 'عدد الأفراد', t: 'num', req: 1 },
  { k: 'womanHeaded', l: 'تعيلها امرأة', t: 'sel2', o: yn },
  { k: 'childHeaded', l: 'يعيلها طفل', t: 'sel2', o: yn },
  { k: 'disabled', l: 'ذوو الإعاقة', t: 'num' },
  { k: 'chronic', l: 'أمراض مزمنة', t: 'num' },
  { k: 'injured', l: 'مصابون', t: 'num' },
  { k: 'unaccompanied', l: 'أطفال غير مصحوبين', t: 'num' },
  { k: 'pregnant', l: 'حوامل ومرضعات', t: 'num' },
  { k: 'shelter', l: 'نوع المأوى', t: 'sel', o: ['خيمة', 'منزل / مركز ايواء', 'لا ماوى / في العراء'] },
];
export const AGE_LABELS = {
  m0_2: 'ذكور 0–2', f0_2: 'إناث 0–2', m2_6: 'ذكور 2–6', f2_6: 'إناث 2–6', m6_11: 'ذكور 6–11', f6_11: 'إناث 6–11',
  m11_18: 'ذكور 11–18', f11_18: 'إناث 11–18', m18_60: 'ذكور 18–59', f18_60: 'إناث 18–59', m60: 'ذكور 60+', f60: 'إناث 60+',
};
// أي حقول تتعلق بكل علامة مراجعة
export const FLAG_FIELDS = {
  idFormat: ['idNo'], idDupFile: ['idNo'], idDupDb: ['idNo'],
  spIdFormat: ['spouseId'], spSameId: ['spouseId', 'idNo'], marriedNoSpouse: ['marital', 'spouseName', 'spouseId'],
  mobile: ['mobile', 'mobile2'], agesOver: ['members', 'ages'], agesMismatch: ['members', 'ages'],
  needsAbove: ['members', 'disabled', 'chronic', 'injured', 'unaccompanied', 'pregnant'],
  idpNoOrigin: ['residency', 'origin'], flagsBad: ['womanHeaded', 'childHeaded'], womanHeadSex: ['womanHeaded', 'sex'],
  badList: ['sex', 'marital', 'shelter', 'residency'],
};
