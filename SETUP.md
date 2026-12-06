# Salon Sultan — طريقة التشغيل

## الملفات
| الملف | شو هو |
|---|---|
| `sultan.html` | داشبورد الحلاق (المواعيد + المخلّص + مصاري اليوم) |
| `book.html` | صفحة الزباين للحجز أونلاين |
| `config.js` | إعدادات المحل: الاسم، العملة، ساعات الدوام، الخدمات والأسعار، وإعدادات Firebase |
| `store.js` | الربط مع قاعدة البيانات (ما في داعي تعدّل عليه) |
| `firestore.rules` | قواعد الحماية لـ Firebase |

## وضع التجربة (Demo)
إذا `firebase: null` بـ `config.js`، كل شي بينحفظ بنفس المتصفح بس.
افتح `book.html` بتاب و`sultan.html` بتاب تاني بنفس المتصفح — بتحجز من الأول بيطلع الحجز بالتاني فوراً مع صوت.

## التشغيل الحقيقي (الزباين يحجزوا من تلفوناتهم)
بدنا قاعدة بيانات أونلاين مجانية — Firebase:

1. ادخل على https://console.firebase.google.com واعمل مشروع جديد (مجاني).
2. **Build → Firestore Database → Create database** (اختار أقرب location).
3. بتاب **Rules** الصق محتوى `firestore.rules` واعمل **Publish**.
4. **Build → Authentication → Get started → Email/Password → Enable**.
   بعدين **Users → Add user**: هيدا الإيميل وكلمة السر يلي الحلاق بيفوت فيهن عالداشبورد.
   مهم: من **Settings → User actions** طفّي **Enable create (sign-up)** حتى ما حدا يعمل حساب جديد ويفوت عالداشبورد.
5. **Project settings (⚙️) → Your apps → Web (</>)** → سجّل app → انسخ الـ `firebaseConfig`.
6. الصقه بـ `config.js` مكان `firebase: null`:
   ```js
   firebase: { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." },
   ```
7. ارفع الملفات أونلاين (مثلاً **Firebase Hosting** أو **Netlify Drop**: اسحب مجلد `barber` على https://app.netlify.com/drop).
8. ابعت للزباين رابط `.../book.html` (زر 🔗 بالداشبورد بينسخه)، والحلاق بيفتح `.../sultan.html` وبيعمل تسجيل دخول.

## كيف بيشتغل
- الزبون بيحجز → الحجز بينزل فوراً عند الحلاق مع صوت وإشعار وعلامة **NEW**.
- الوقت المحجوز بيختفي من صفحة الزباين (ما بيصير حجزين عنفس الوقت).
- بس يخلص الزبون: كبسة ✓ → بتأكد المبلغ (بتقدر تغيّره) → بينتقل لـ **Completed** وبينضاف عمصاري اليوم.
- بـ **Completed** بتشوف مجموع أي يوم، الأسبوع، والشهر. زر ↩ بيرجّع الموعد إذا انكبس ✓ بالغلط.
