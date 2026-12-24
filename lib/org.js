import * as XLSX from 'xlsx';

export const COMMITTEES = ['اللجنة الإدارية الممثلة للمنطقة', 'لجنة البيانات', 'اللجنة الاجتماعية', 'اللجنة التعليمية', 'اللجنة الصحية',
  'لجنة الأشخاص ذوي الإعاقة', 'لجنة التوزيع', 'لجنة الحماية', 'لجنة الصيانة', 'لجنة المرأة والطفل', 'لجنة المياه والصرف الصحي', 'لجنة اليافعين'];
export const ROLES = ['ممثل اللجنة', 'عضو'];

const sp = (v) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());
const key = (s) => sp(s).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const CANON = Object.fromEntries(COMMITTEES.map((c) => [key(c), c]));
CANON[key('اللجنة الصحة')] = 'اللجنة الصحية';
export const canonCommittee = (n) => CANON[key(n)] || sp(n);

const phoneLocal = (v) => {
  let d = sp(v).replace(/\D/g, '');
  if (d.startsWith('972') || d.startsWith('970')) d = '0' + d.slice(3);
  else if (d.length === 9 && d[0] === '5') d = '0' + d;
  return d;
};
export const memberId = (idNo) => 'm' + idNo;

// قراءة ملف الهيكل التنظيمي: الصف 1 عنوان، الصف 2 رؤوس الأعمدة. لا نستورد الديانة ولا حالة الإعاقة (بيانات حساسة غير لازمة)
export async function parseOrg(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, range: 2, defval: null, blankrows: false });
  return rows.filter((r) => sp(r[2])).map((r) => ({
    committee: canonCommittee(r[1]), name: sp(r[2]), idNo: sp(r[3]).replace(/\D/g, ''), phone: phoneLocal(r[4]),
    role: sp(r[5]) || 'عضو', qualification: sp(r[6]), age: Number.isFinite(Number(r[7])) && r[7] !== null ? Number(r[7]) : null,
    sex: sp(r[8]).replace('انثي', 'انثى'), residenceNow: sp(r[9]), residenceOrigin: sp(r[10]), residency: sp(r[13]),
  }));
}

export function exportMembers(list) {
  const rows = list.map((m) => ({ 'اللجنة': m.committee, 'الاسم': m.name, 'الصفة': m.role, 'رقم الهوية': m.idNo, 'الجوال': m.phone, 'المؤهل': m.qualification,
    'العمر': m.age, 'الجنس': m.sex, 'السكن الحالي': m.residenceNow, 'السكن الأصلي': m.residenceOrigin, 'مقيم/نازح': m.residency }));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'الهيكل التنظيمي');
  XLSX.writeFile(wb, 'الهيكل التنظيمي.xlsx');
}
