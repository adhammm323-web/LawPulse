# دليل فهم كود Law Pulse وإزاي تعدّل فيه

الدليل ده مكتوب عشان **تفهم الكود بنفسك وتقدر تعدّل فيه**. كل الأمثلة من ملفات المشروع الحقيقية، واللينكات بتفتح الملف على السطر.

> **نصيحة:** اقرا الأقسام بالترتيب مرة واحدة، وبعدها ارجع لقسم "وصفات التعديل" (قسم 8) كل ما تحب تغيّر حاجة.

---

## 1. الصورة الكبيرة

المشروع 3 طبقات، وكل طبقة بتكلّم اللي بعدها بس:

```
المتصفح (public/)            السيرفر (backend/src/)              قاعدة البيانات
index.html + js/*.js ──►  Express  ──►  Prisma  ──►  MySQL (law_pulse_v2)
        ▲   fetch("/api/v1/...")     │                        │
        └──────── JSON ◄─────────────┘◄───────────────────────┘
```

- **الواجهة** عمرها ما بتكلّم MySQL مباشرة. بتبعت طلب HTTP لـ `/api/v1/...`.
- **السيرفر** بيتأكد مين اللي بيطلب، وإن البيانات صح، وبعدين بيكلّم قاعدة البيانات عن طريق **Prisma**.
- **كل رد** شكله واحد:
  ```json
  { "success": true,  "message": "...", "data": { } }
  { "success": false, "message": "...", "errors": [ { "field": "body.email", "message": "..." } ] }
  ```

---

## 2. خريطة الفولدرات

```
project login/
├── scripts/build-html.js    ← بيجمّع public/html/ في public/index.html (npm run build:html)
├── public/                  ← الواجهة (اللي بيشوفه المستخدم)
│   ├── html/                ← ✏️ هنا بتعدل الـ HTML: كل صفحة في ملف صغير (client/ lawyer/ admin/ shared/ portal/)
│   │   └── index.html       ← الهيكل، فيه سطور <!-- @include client/home.html -->
│   ├── index.html           ← الناتج: كل الصفحات في ملف واحد (متعدلش فيه، بيتولد من html/، والسيرفر ما بيعرضش فولدر html/ للزوار)
│   ├── js/                  ← منطق الواجهة متقسم 13 ملف (core, auth, directory, client, lawyer, admin, main ...)
│   ├── api.js               ← الوحيد اللي بيكلّم السيرفر (Api.get / Api.post ...)
│   └── css/                 ← التنسيق متقسم 13 ملف بالترتيب (01-base ... 13-directory-reviews)
│
└── backend/
    ├── .env                 ← الإعدادات والأسرار (رابط الداتابيز، مفاتيح JWT) — متنشروش
    ├── prisma/
    │   ├── schema.prisma    ← تعريف كل الجداول والعلاقات
    │   ├── migrations/      ← كل تغيير اتعمل على الجداول بالترتيب
    │   └── seed.js          ← البيانات التجريبية
    ├── src/
    │   ├── server.js        ← بيشغّل السيرفر على بورت 4000
    │   ├── app.js           ← الحماية (Helmet/CORS) + قراءة JSON + توصيل الـ routes
    │   ├── routes.js        ← فهرس: كل module متركّب على مسار (/lawyers, /clients ...)
    │   ├── config/          ← database.js (Prisma) و environment.js (قراءة .env والتأكد منها)
    │   ├── middleware/      ← حاجات بتشتغل قبل الكود: authenticate, authorize, validate, upload, rateLimit
    │   ├── modules/         ← كل ميزة في فولدر (lawyers, consultations, reviews, chat ...)
    │   ├── services/        ← حاجات مشتركة: notify (إشعارات), audit (سجل), storage (ملفات), booking
    │   ├── utils/           ← أدوات صغيرة: ApiError, response, asyncHandler, pagination, time
    │   ├── validators/      ← قواعد Zod مشتركة (id, phone, fullName ...)
    │   └── docs/            ← توثيق Swagger لكل API
    ├── tests/               ← 226 اختبار (Jest + Supertest)
    └── scripts/             ← أدوات: check-docs, build-postman, delete-user, add-demo-lawyers, db-diagram
```

---

## 3. رحلة طلب واحد من الأول للآخر

المثال: **عميل بيحجز استشارة**. ده أهم مسار في المشروع، ولو فهمته هتفهم الباقي كله.

### الخطوة 1: الواجهة بتبعت الطلب
في [forms.js:58](public/js/forms.js:58) لما العميل يدوس "Send Request":
```js
const c = await Api.post("/clients/consultations", {
  lawyerId: selectedLawyer,
  issueType: data.issueType,
  subject: data.subject,
  requestedStart: cairoToIso(data.date, data.time),
  mode: data.mode,
  description: data.description,
});
```
`Api.post` موجود في [api.js](public/api.js). بيحط الـ access token في الهيدر لوحده، ولو الـ token خلص بيجدّده ويعيد الطلب.

### الخطوة 2: السيرفر بيلاقي المسار
- [routes.js](backend/src/routes.js) فيه `router.use("/clients", ...)`، فالطلب بيروح لـ [client.routes.js](backend/src/modules/clients/client.routes.js).
- هناك أول حاجة بتحصل للطلب:
  ```js
  router.use(authenticate, authorize("CLIENT"));   // لازم يكون داخل، ولازم يكون عميل
  ```
- وبعدين في [client.routes.js:29](backend/src/modules/clients/client.routes.js:29):
  ```js
  router.post("/consultations", validate({ body: consultationSchemas.createBody }), asyncHandler(consultationController.create));
  ```

السطر ده فيه **3 حاجات بتشتغل بالترتيب**:

| الحاجة | بتعمل إيه |
|---|---|
| `validate({ body: createBody })` | بتتأكد من البيانات بـ Zod. لو فيه غلط بترجع **422** ومش بتكمّل. وبتشيل أي حقل زيادة |
| `asyncHandler(...)` | لو حصل خطأ جوه، بيوصّله لمعالج الأخطاء بدل ما السيرفر يقع |
| `consultationController.create` | الكود اللي بيشتغل لو كل اللي قبله عدّى |

### الخطوة 3: قواعد البيانات المسموحة (Schema)
[consultation.schemas.js:20](backend/src/modules/consultations/consultation.schemas.js:20):
```js
const createBody = z.object({
  lawyerId: id,
  issueType,
  mode: upper(z.enum(["ONLINE", "IN_PERSON"])).default("ONLINE"),
  subject: z.string().trim().min(5, "Subject must be at least 5 characters.").max(120),
  requestedStart: isoInstant,
  description: z.string().trim().min(20, "...").max(500),
});
```
**لاحظ:** مفيش `clientId` هنا. العميل بييجي من الـ token (`req.user`)، فمحدش يقدر يحجز باسم حد تاني.

### الخطوة 4: الـ Controller
[consultation.controller.js:12](backend/src/modules/consultations/consultation.controller.js:12). دوره بسيط جدًا: ياخد من الطلب، ويدّي للـ service، ويرجّع الرد.
```js
async create(req, res) {
  created(res, await service.create(req.user, req.body, req), "Consultation request sent.");
}
```

### الخطوة 5: الـ Service، وده المخ
[consultation.service.js:102](backend/src/modules/consultations/consultation.service.js:102). هنا كل قواعد العمل:
1. الميعاد لازم يكون بعد ساعة على الأقل، وفي خلال 90 يوم.
2. `prisma.$transaction(async (tx) => { ... })`: كل اللي جوه يا ينجح كله، يا يتلغي كله.
3. المحامي لازم يكون **مقبول ونشط**، وده بيتشيك بـ `PUBLIC_WHERE`.
4. الميعاد لازم يكون جوه مواعيد شغل المحامي.
5. `lockLawyer`: بيقفل صف المحامي لحظة، عشان لو اتنين حجزوا نفس الميعاد في نفس الثانية، واحد بس اللي ينجح.
6. مفيش طلب معلّق تاني مع نفس المحامي (وإلا يرجع **409**).
7. `tx.consultation.create(...)`: يحفظ في MySQL.
8. `record(...)`: يسجّل في الـ audit log.
9. `notify(...)`: يبعت إشعار **للمحامي ده بس**.

### الخطوة 6: الرد بيرجع
`created(res, ...)` بترجع **201** و`{ success: true, data: {...} }`. والواجهة بتعرض "Request Sent".

> **الشكل ده بيتكرر في المشروع كله:** `route → validate → controller → service → Prisma → MySQL`

---

## 4. الطوب الأساسي (هتستخدمه في أي تعديل)

| الأداة | مكانها | استخدامها |
|---|---|---|
| `ok(res, data, "رسالة")` | [utils/response.js](backend/src/utils/response.js) | رد ناجح 200 |
| `created(res, data)` | نفس الملف | رد 201 بعد إضافة حاجة |
| `paginated(res, items, meta)` | نفس الملف | قائمة مع صفحات |
| `noContent(res)` | نفس الملف | 204 بعد المسح |
| `ApiError.notFound("...")` | [utils/ApiError.js](backend/src/utils/ApiError.js) | `throw` يرجع 404. وفيه كمان `badRequest` 400، و`unauthorized` 401، و`forbidden` 403، و`conflict` 409، و`validation([...])` 422 |
| `asyncHandler(fn)` | [utils/asyncHandler.js](backend/src/utils/asyncHandler.js) | لفّ أي دالة `async` في route بيها |
| `validate({ body, query, params })` | [middleware/validate.js](backend/src/middleware/validate.js) | التحقق من الطلب بـ Zod |
| `authenticate` | [middleware/authenticate.js](backend/src/middleware/authenticate.js) | لازم يكون داخل (فيه token)، ويحط `req.user` |
| `authorize("ADMIN")` | [middleware/authorize.js](backend/src/middleware/authorize.js) | لازم يكون الدور ده |
| `requireApprovedLawyer` | نفس الملف | محامي ومقبول كمان |
| `prisma` | [config/database.js](backend/src/config/database.js) | الكلام مع قاعدة البيانات |
| `notify(tx, userId, {...})` | [services/notify.js](backend/src/services/notify.js) | إشعار لمستخدم |
| `audit(tx, req, {...})` | [services/audit.js](backend/src/services/audit.js) | سطر في سجل العمليات |

### أوامر Prisma اللي هتحتاجها

```js
prisma.user.findUnique({ where: { id: 5 } })                 // صف واحد بالمفتاح
prisma.user.findFirst({ where: { email: "a@b.c" } })          // أول صف يطابق
prisma.user.findMany({ where: { role: "LAWYER" }, take: 10 }) // قائمة
prisma.user.count({ where: { role: "CLIENT" } })              // عدد
prisma.faq.create({ data: { question: "...", answer: "..." } })
prisma.faq.update({ where: { id: 3 }, data: { answer: "..." } })
prisma.faq.delete({ where: { id: 3 } })
```
- `select: { fullName: true }` بيجيب أعمدة معينة بس.
- `include: { lawyerProfile: true }` بيجيب الجدول المربوط كمان.

---

## 5. شكل أي Module

كل ميزة في `backend/src/modules/<اسمها>/` وفيها غالبًا:

| الملف | فيه إيه |
|---|---|
| `xxx.routes.js` | المسارات (GET/POST/...) والـ middleware بتاع كل واحد |
| `xxx.schemas.js` | قواعد Zod للبيانات الداخلة |
| `xxx.controller.js` | يربط الـ route بالـ service (رفيع جدًا) |
| `xxx.service.js` | المنطق الحقيقي والكلام مع Prisma |

بعض الـ modules الصغيرة، زي [faq.routes.js](backend/src/modules/faqs/faq.routes.js)، حاطة كل ده في ملف واحد، وده عادي.

---

## 6. الواجهة (public/)

### public/html/ ← index.html
- **بتعدل في `public/html/`**، كل صفحة في ملف: `public/html/client/lawyers.html`، `public/html/lawyer/dashboard.html`، `public/html/admin/payments.html` ...
- بعد التعديل شغّل `npm run build:html` (أو `npm start` بيعمله لوحده) وبعدين Refresh.
- `npm run check` بيقولك لو نسيت تعمل build.
- **كل صفحة** هي `<section class="page-view" id="اسم-الصفحة">`، وواحدة بس بتظهر في المرة.
- **القوالب** `<template id="t-...">` شكل جاهز بيتنسخ، زي كارت المحامي `t-directory-card`.

### public/js/: 13 ملف بيتحمّلوا بالترتيب
| الملف | فيه |
|---|---|
| `core.js` | الأدوات: `$`، و`$$`، و`el()`، و`clone()`/`slot()`، و`setupButtonGroup`، والتواريخ والفلوس، والرسايل والمودال |
| `auth.js` | الشاشات، وتسجيل الدخول والتسجيل، و`PORTAL` (أنهي صفحات لكل دور)، والدخول والخروج |
| `navigation.js` | `navigate` و`route` و`showPage` والقائمة الجانبية |
| `directory.js` | Find Lawyer والبروفايل |
| `forms.js` | الفورمات والتحقق منها |
| `client.js` / `chat.js` / `ai.js` | صفحات العميل، والشات، وأدوات الـ AI |
| `notifications.js` | العدّادات والتحديث كل 20 ثانية |
| `lawyer.js` / `admin.js` | صفحات المحامي / الأدمن |
| `toolbar.js` | جرس الإشعارات، وفلتر جداول الأدمن، وتغيير الباسورد |
| `main.js` | `PAGE_LOADERS`، والضغطات العامة، وتشغيل التطبيق (لازم يتحمّل آخر واحد) |

كلهم `<script>` عادي في `index.html`، فبيشاركوا نفس المتغيرات والدوال. الترتيب مهم: `core.js` الأول، و`main.js` الأخير.

**إزاي صفحة بتشتغل؟**
1. لما الرابط يبقى `#reviews`، `showPage("reviews")` بتظهر الـ section.
2. وبعدين بتنادي `PAGE_LOADERS.reviews`، وهي `loadClientReviews`.
3. الدالة دي بتعمل `Api.get(...)`، وبعدين بترسم النتيجة بـ `el(...)`.

```js
// [js/auth.js:227] أنهي صفحات مسموحة لكل دور
const PORTAL = { client: { pages: ["home", "lawyers", ...] }, lawyer: {...}, admin: {...} };
// [js/main.js:41] الصفحة -> دالة التحميل
const PAGE_LOADERS = { lawyers: loadDirectory, dashboard: loadClientDashboard, ... };
```

**`el()` بدل innerHTML** (عشان الأمان من XSS):
```js
el("div", { class: "review-card" }, el("strong", { text: name }), el("p", { text: comment }))
```
`text:` بيحط النص كنص عادي، فلو حد كتب `<script>` مش هيشتغل.

---

## 7. قاعدة البيانات: إزاي تغيّر في الجداول

**متعدّلش الجداول من Workbench.** التعديل بيبقى دايمًا كده:

1. عدّل [schema.prisma](backend/prisma/schema.prisma).
2. اعمل migration (Prisma بيكتب الـ SQL لوحده):
   ```powershell
   cd "D:\information important\project login\backend"; npx prisma migrate dev --name اسم_التغيير
   ```
   الأمر ده بيعمل ملف في `prisma/migrations/`، وبيطبّقه على `law_pulse_v2`، وبيحدّث Prisma Client.
3. طبّقه على قاعدة الاختبار كمان (عشان `npm test`):
   ```powershell
   cd "D:\information important\project login\backend"; $env:DATABASE_URL=(Select-String '^TEST_DATABASE_URL=' .env).Line.Split('=',2)[1].Trim('"'); npx prisma migrate deploy; Remove-Item Env:DATABASE_URL
   ```
4. **اقفل السيرفر وشغّله تاني** عشان يقرا الشكل الجديد.

> لو السيرفر شغال وإنت بتعمل migrate، ممكن يطلعلك خطأ `EPERM`. اقفل السيرفر الأول.

---

## 8. وصفات التعديل

### وصفة A: تغيير نص أو لون (الواجهة بس)
- **نص:** دوّر عليه في فولدر `public/html/` (Ctrl+Shift+F في VS Code)، وغيّره، واحفظ، وشغّل `npm run build:html`، واعمل Refresh.
- **لون أو شكل:** في `public/css/` (كل ملف مكتوب فوقه بيحتوي إيه). مثلًا لون زرار "View Profile" في كارت المحامي موجود في `13-directory-reviews.css`:
  ```css
  .lawyer-card.compact [data-slot="view"] { background: #1f3f6e; }
  ```
- مش محتاج تعيد تشغيل السيرفر، Refresh كفاية.

### وصفة B: إضافة حقل جديد من أوله لآخره
**المثال:** نضيف "عنوان المكتب" (`officeAddress`) للمحامي. هنمشي **بالظبط** زي الحقل الموجود `responseTime`، فدوّر على `responseTime` في كل ملف وحط جنبه الجديد.

1. **الجدول:** [schema.prisma](backend/prisma/schema.prisma) جوه `model LawyerProfile`:
   ```prisma
   officeAddress      String?            @db.VarChar(200)
   ```
   وبعدين اعمل `npx prisma migrate dev --name lawyer_office_address` (قسم 7).

2. **قواعد التحقق:** [lawyer.schemas.js](backend/src/modules/lawyers/lawyer.schemas.js) جوه `professional`:
   ```js
   officeAddress: z.string().trim().min(5).max(200),
   ```
   وفي `createProfileBody` ضيف `officeAddress: professional.officeAddress.optional(),`. أما `updateProfileBody` فبياخد كل حقول `professional` لوحده.

3. **السماح بالحفظ:** [lawyer.service.js](backend/src/modules/lawyers/lawyer.service.js) ضيف `"officeAddress"` لقائمة `PROFILE_FIELDS`. **دي قائمة مسموحات (allow-list)، وأي حقل مش فيها مش بيتحفظ.**

4. **رجوعه للمحامي نفسه:** [user.presenter.js](backend/src/modules/users/user.presenter.js) جوه `toLawyerProfileDto`:
   ```js
   officeAddress: p.officeAddress,
   ```

5. **ظهوره للعملاء:** [lawyer.public.service.js](backend/src/modules/lawyers/lawyer.public.service.js): في `PUBLIC_SELECT` ضيف `officeAddress: true`، وفي `toPublicLawyer` ضيف `officeAddress: p.officeAddress,`.

6. **خانة في فورم المحامي:** [public/html/lawyer/profile.html](public/html/lawyer/profile.html) جنب خانة `lpResponse` (وبعدين `npm run build:html`):
   ```html
   <div class="col-12">
     <label for="lpOffice">Office address</label>
     <input class="form-control shadow-none" id="lpOffice" maxlength="200" />
   </div>
   ```

7. **قراءة وحفظ الخانة:** [lawyer.js](public/js/lawyer.js):
   - عند التحميل، جنب `$("#lpResponse").value = ...`:
     ```js
     $("#lpOffice").value = p.officeAddress || "";
     ```
   - عند الحفظ، جنب `...(v("lpResponse") && ...)`:
     ```js
     ...(v("lpOffice") && { officeAddress: v("lpOffice") }),
     ```

8. **عرضه في بروفايل المحامي العام:** جنب `$("#profileResponseTime")` في `renderLawyerProfile`:
   ```js
   $("#profileOffice").textContent = p.officeAddress || "—";
   ```
   وفي `public/html/client/lawyer-profile.html` حط `<strong id="profileOffice"></strong>` جنب `profileResponseTime`.

9. **التوثيق:** في [docs/paths/directory.js](backend/src/docs/paths/directory.js) ضيف الحقل لـ `PublicLawyer`.

10. **اقفل السيرفر وشغّله، وجرّب، وشغّل الاختبارات** (قسم 9).

### وصفة C: إضافة API جديد
**المثال:** `GET /api/v1/lawyers/:id/stats` يرجّع عدد الاستشارات المكتملة لمحامي مقبول.

1. **في** [lawyer.routes.js](backend/src/modules/lawyers/lawyer.routes.js)، **قبل** سطر `router.get("/:id", ...)`:
   ```js
   router.get("/:id/stats", validate({ params: idParams }), asyncHandler(async (req, res) => {
     const prisma = require("../../config/database");
     const { PUBLIC_WHERE } = require("./lawyer.public.service");
     const lawyer = await prisma.lawyerProfile.findFirst({ where: { AND: [PUBLIC_WHERE, { userId: req.params.id }] }, select: { userId: true } });
     if (!lawyer) throw require("../../utils/ApiError").notFound("Lawyer not found.");
     const completed = await prisma.consultation.count({ where: { lawyerId: lawyer.userId, status: "COMPLETED" } });
     ok(res, { completedConsultations: completed });
   }));
   ```
   - `validate({ params: idParams })` بيتأكد إن الـ id رقم.
   - `PUBLIC_WHERE` بيضمن إن المحامي مقبول ونشط.

2. **وثّقه** في [docs/paths/directory.js](backend/src/docs/paths/directory.js) جوه `paths`:
   ```js
   "/lawyers/{id}/stats": { get: { tags: ["Lawyer directory"], summary: "Completed consultations count", parameters: [idParam()], responses: { 200: ok("Stats", { type: "object" }), 404: err("Not found") } } },
   ```

3. **اتأكد إنه موثّق:** `npm run docs:check` لازم يقول إن العددين متساويين.

4. **اكتب اختبار** في `backend/tests/` على نفس شكل الاختبارات الموجودة، مثلًا [multi-lawyer.test.js](backend/tests/multi-lawyer.test.js).

5. **استخدمه في الواجهة:** `const s = await Api.get("/lawyers/" + id + "/stats");`

### وصفة D: صفحة جديدة في الواجهة
1. اعمل ملف `public/html/client/my-page.html` فيه `<section class="page-view" id="my-page"> ... </section>`، وضيف `<!-- @include client/my-page.html -->` جوه `<main>` في `public/html/index.html`، وشغّل `npm run build:html`.
2. لينك في القائمة (`public/html/portal/sidebar.html`): `<a class="nav-btn" href="#my-page">My Page</a>` جوه `clientNav` أو `lawyerNav` أو `adminNav`.
3. `js/auth.js`: ضيف `"my-page"` في `PORTAL.<الدور>.pages`.
4. اكتب `async function loadMyPage() { ... }` في ملف الدور، وضيفها في `PAGE_LOADERS` في `js/main.js`: `"my-page": loadMyPage,`.

---

## 9. بعد أي تعديل

| بعد ما عدّلت في | تعمل إيه |
|---|---|
| `public/` بس | Refresh في المتصفح (Ctrl+Shift+R) |
| `backend/src/` | اقفل السيرفر (Ctrl+C) وشغّله تاني `npm start` (أو استخدم `npm run dev` وهو بيعيد التشغيل لوحده) |
| `schema.prisma` | migration (قسم 7) + إعادة تشغيل |

**وبعدين اتأكد إن مفيش حاجة باظت:**
```powershell
cd "D:\information important\project login\backend"; npm test
```
```powershell
cd "D:\information important\project login\backend"; npm run docs:check
```
- `npm test` بيشغّل الـ 226 اختبار على `law_pulse_v2_test` (مش على بياناتك)، وMySQL لازم يكون شغال.
- لو اختبار وقع، اقرا الرسالة. غالبًا فيها `Expected` (المتوقع) و`Received` (اللي حصل).

---

## 10. أخطاء شائعة وحلها

| الخطأ | السبب | الحل |
|---|---|---|
| `Can't reach database server` | MySQL مقفول | شغّل `start-mysql.cmd` |
| `422 Validation failed` | البيانات مش مطابقة لـ Zod | اقرا `errors[].field` في الرد |
| `401` | مش داخل أو الـ token خلص | سجّل دخول تاني |
| `403` | الدور غلط (عميل بيفتح حاجة أدمن) | ده مقصود |
| `404` على حاجة موجودة | مش بتاعتك (حماية IDOR) | ادخل بالحساب الصح |
| `EADDRINUSE :4000` | السيرفر شغال أصلًا في شباك تاني | اقفل التاني |
| `EPERM` وقت `prisma generate` | السيرفر ماسك ملفات Prisma | اقفل السيرفر وأعد الأمر |
| الحقل الجديد مش بيتحفظ | نسيته في `PROFILE_FIELDS` أو في schema الـ Zod | وصفة B خطوة 2 و3 |
| التعديل في الواجهة مش باين | الكاش | Ctrl+Shift+R |

---

## 11. تمرين مقترح عشان تتأكد إنك فهمت

1. غيّر نص "Our Lawyers" في صفحة Find Lawyer (وصفة A).
2. غيّر رسالة الخطأ "Subject must be at least 5 characters." في `consultation.schemas.js`، وجرّب تحجز بموضوع قصير وشوف رسالتك.
3. نفّذ وصفة B كاملة (عنوان المكتب)، وشغّل `npm test`.

لو عملت التلاتة، هتبقى فاهم إزاي الطلب بيمشي من الواجهة لحد MySQL ويرجع.
