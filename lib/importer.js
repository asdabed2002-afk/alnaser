import * as XLSX from 'xlsx';

// الأعمدة A..AG من ملف المواقع (الباقي معادلات فحص لا نستوردها)
export const AGE_KEYS = ['m0_2','f0_2','m2_6','f2_6','m6_11','f6_11','m11_18','f11_18','m18_60','f18_60','m60','f60'];

export const FLAGS = {
  missing: 'حقول إلزامية ناقصة',
  idFormat: 'هوية ربّ الأسرة ليست 9 أرقام',
  idDupFile: 'هوية ربّ الأسرة مكررة في الملف',
  idDupDb: 'الهوية موجودة مسبقاً في النظام',
  spIdFormat: 'هوية الزوجة ليست 9 أرقام',
  spSameId: 'هوية الزوجة مطابقة لهوية ربّ الأسرة',
  marriedNoSpouse: 'متزوج لكن بيانات الزوجة ناقصة',
  mobile: 'رقم الجوال غير صحيح',
  agesOver: 'مجموع الفئات العمرية أكبر من عدد الأفراد',
  agesMismatch: 'مجموع الفئات العمرية لا يساوي عدد الأفراد',
  needsAbove: 'عدد ذوي الاحتياج أكبر من عدد الأفراد',
  idpNoOrigin: 'نازح بدون مكان أصلي',
  flagsBad: 'قيمة المرأة المعيلة/الطفل المعيل ليست 0 أو 1',
  womanHeadSex: 'تعارض بين «المرأة المعيلة» وجنس ربّ الأسرة',
  badList: 'قيمة ليست من القوائم المعتمدة',
};

const clean = (v) => (v === null || v === undefined ? '' : String(v).trim());
const digits = (v) => clean(v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
// إكسل يحذف الصفر الأول من الأرقام: 599123456 ← 0599123456 (وكذلك +970 / +972)
export const phone = (v) => {
  const d = digits(v).replace(/^(00)?97[02](?=0?5[69]\d{7}$)/, '');
  return /^5[69]\d{7}$/.test(d) ? '0' + d : d;
};
// يصحح السجلات المحفوظة سابقاً عند قراءتها ويزيل علامة الجوال إن صار صحيحاً
export function healFamily(f) {
  const mobile = phone(f.mobile), mobile2 = phone(f.mobile2);
  if (!f.flags?.includes('mobile') || !validMobile(mobile) || !validMobile(mobile2)) return { ...f, mobile, mobile2 };
  const flags = f.flags.filter((k) => k !== 'mobile');
  return { ...f, mobile, mobile2, flags, needsReview: flags.length > 0 };
}
const num = (v) => { const s = clean(v); if (s === '') return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
const validMobile = (m) => m === '' || (/^\d{10}$/.test(m) && (m.startsWith('059') || m.startsWith('056')));

export function siteIdOf(name) {
  let h = 5381; for (const c of name) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return 's' + h.toString(36);
}

export async function readWorkbook(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, range: 1, defval: null, blankrows: false });
  return rows.map((r, i) => ({ row: r.slice(0, 33), line: i + 2 })).filter(({ row }) => clean(row[2]) || clean(row[3]));
}

export function toFamily(row, line) {
  const ages = {}; AGE_KEYS.forEach((k, i) => (ages[k] = num(row[14 + i])));
  return {
    siteName: clean(row[1]), headName: clean(row[2]), idNo: digits(row[3]),
    sex: clean(row[4]), marital: clean(row[5]),
    spouseName: clean(row[6]), spouseId: digits(row[7]),
    womanHeaded: num(row[8]), childHeaded: num(row[9]),
    mobile: phone(row[10]), mobile2: phone(row[11]), origin: clean(row[12]),
    members: num(row[13]), ages,
    chronic: num(row[26]), disabled: num(row[27]), injured: num(row[28]),
    unaccompanied: num(row[29]), pregnant: num(row[30]),
    shelter: clean(row[31]), residency: clean(row[32]), sourceLine: line,
  };
}

const SEX = ['ذكر', 'انثى'];
const MARITAL = ['متزوج/ة', 'اعزب/عزباء', 'مطلق/ة', 'ارمل/ة', 'مهجور/ة'];
const SHELTER = ['خيمة', 'منزل / مركز ايواء', 'لا ماوى / في العراء'];
const RESID = ['مقيم', 'نازح'];

// يحسب علامات المراجعة لسجل واحد. السجل لا يُرفض أبداً، فقط يُعلَّم.
export function checkFamily(f, ctx) {
  const x = [];
  const ageVals = AGE_KEYS.map((k) => f.ages[k]);
  const filled = ageVals.filter((v) => v !== null).length;
  const sum = ageVals.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0);

  if (!f.siteName || !f.headName || !f.idNo || !f.sex || !f.marital || !f.mobile || f.members === null || !f.residency) x.push('missing');
  if (f.idNo && f.idNo.length !== 9) x.push('idFormat');
  if (f.idNo && ctx.fileIdCount[f.idNo] > 1) x.push('idDupFile');
  if (f.idNo && ctx.dbIds.has(f.idNo)) x.push('idDupDb');
  if (f.spouseId && f.spouseId.length !== 9) x.push('spIdFormat');
  if (f.spouseId && f.spouseId === f.idNo) x.push('spSameId');
  if (f.marital === 'متزوج/ة' && (!f.spouseName || !f.spouseId)) x.push('marriedNoSpouse');
  if (!validMobile(f.mobile) || !validMobile(f.mobile2)) x.push('mobile');
  if (Number.isFinite(f.members)) {
    if (sum > f.members) x.push('agesOver');
    else if (filled === 12 && sum !== f.members) x.push('agesMismatch');
    if ([f.chronic, f.disabled, f.injured, f.unaccompanied, f.pregnant].some((v) => Number.isFinite(v) && v > f.members)) x.push('needsAbove');
  }
  if (f.residency === 'نازح' && !f.origin) x.push('idpNoOrigin');
  const bad01 = (v) => v !== null && v !== 0 && v !== 1;
  if (bad01(f.womanHeaded) || bad01(f.childHeaded)) x.push('flagsBad');
  if (f.womanHeaded === 1 && f.sex === 'ذكر') x.push('womanHeadSex');
  if ((f.sex && !SEX.includes(f.sex)) || (f.marital && !MARITAL.includes(f.marital)) || (f.shelter && !SHELTER.includes(f.shelter)) || (f.residency && !RESID.includes(f.residency))) x.push('badList');
  return x;
}

// يجهّز الملف كاملاً: يرجع السجلات مع علاماتها + ملخصاً
export async function prepare(file, existingIds) {
  const raw = await readWorkbook(file);
  const fams = raw.map(({ row, line }) => toFamily(row, line));
  const fileIdCount = {};
  fams.forEach((f) => { if (f.idNo) fileIdCount[f.idNo] = (fileIdCount[f.idNo] || 0) + 1; });
  const ctx = { fileIdCount, dbIds: existingIds };
  fams.forEach((f) => { f.flags = checkFamily(f, ctx); f.needsReview = f.flags.length > 0; });
  const sites = [...new Set(fams.map((f) => f.siteName).filter(Boolean))];
  return {
    fams, sites,
    total: fams.length,
    review: fams.filter((f) => f.needsReview).length,
    dupes: fams.filter((f) => f.flags.includes('idDupFile') || f.flags.includes('idDupDb')).length,
    individuals: fams.reduce((s, f) => s + (Number.isFinite(f.members) ? f.members : 0), 0),
  };
}

const nn = (x) => { const v = num(x); return Number.isNaN(v) ? null : v; };
// يحوّل قيم النموذج (نصوص) إلى القيم النهائية
export function normalizeForm(v) {
  const o = { ...v };
  ['idNo', 'spouseId'].forEach((k) => (o[k] = digits(v[k])));
  ['mobile', 'mobile2'].forEach((k) => (o[k] = phone(v[k])));
  ['members', 'womanHeaded', 'childHeaded', 'disabled', 'chronic', 'injured', 'unaccompanied', 'pregnant'].forEach((k) => (o[k] = nn(v[k])));
  ['headName', 'spouseName', 'origin', 'sex', 'marital', 'residency', 'shelter'].forEach((k) => (o[k] = clean(v[k])));
  o.ages = {}; AGE_KEYS.forEach((k) => (o.ages[k] = nn(v.ages?.[k])));
  return o;
}
// يعيد حساب علامات المراجعة لسجل واحد بعد تعديله
export function recheck(f, all) {
  const others = new Set(all.filter((x) => x._id !== f._id).map((x) => x.idNo));
  const flags = checkFamily(f, { fileIdCount: {}, dbIds: others });
  return { ...f, flags, needsReview: flags.length > 0 };
}
