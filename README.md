# النظام الإداري — لجنة النصر الغربي - اكتد (المرحلة 1)

الموجود الآن: تسجيل الدخول، الأسر، الاستيراد من Excel مع علامات المراجعة، التصدير Excel وPDF، وقواعد أمان Firestore.

> ملاحظة: نوع المأوى اختياري حالياً لأنه فاضٍ في كل الملفات المرفوعة.

## الإعداد
1. أنشئ مشروعاً في https://console.firebase.google.com ثم فعّل **Authentication (Email/Password)** و**Firestore Database**.
2. من إعدادات المشروع أضف تطبيق Web وانسخ القيم إلى ملف `.env.local` (مثال في `.env.example`).
3. الصق محتوى `firestore.rules` في Firestore > Rules > Publish.
4. أنشئ مستخدمك الأول من Authentication > Users، ثم في Firestore أنشئ مستنداً:
   `users/<UID>` فيه الحقل `role` = `admin`.
   لمسؤول موقع: `role` = `site` و`siteId` = معرّف الموقع (يظهر في مجموعة sites بعد أول استيراد). للجنة البيانات: `role` = `data`.
5. محلياً: `npm install` ثم `npm run dev`.

## الرفع على Vercel
1. ارفع المجلد إلى GitHub، ثم Import Project في Vercel.
2. أضف نفس متغيرات `.env.local` في Settings > Environment Variables.
3. Deploy. ثم أضف نطاق Vercel في Firebase > Authentication > Settings > Authorized domains.

## الشعار
ضع شعار المنطقة في `public/logo.png` (يفضّل مربعاً 256×256) ليظهر في شاشة الدخول والقائمة.

## ملاحظة الأداء
شاشة المواقع تقرأ مستندات المواقع فقط (ملخص كل موقع)، وأسر الموقع لا تُحمَّل إلا عند فتحه.
أول مرة بعد التحديث يحسب النظام ملخص كل موقع في الخلفية مرة واحدة.
بعد أي تعديل على الكود أعد نشر `firestore.rules` من Firebase Console.
