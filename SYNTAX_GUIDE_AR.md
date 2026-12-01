# دليل الـ Syntax — Law Pulse

كل لغة مستخدمة في المشروع، وفيها **كل الـ syntax اللي لازم تعرفه** عشان تفهم الكود وتعدل فيه.
كل حاجة معاها: **معناها**، و**مثال**، و**فين موجودة في المشروع** (دوس على اللينك يفتحلك الملف على السطر).
في آخر كل لغة فيه **مراجعة**: أسئلة، والإجابة مستخبية تحتها (دوس على "الإجابة").

| # | اللغة | بتستخدم في |
|---|---|---|
| 1 | [HTML](#1-html) | شكل الصفحات: `public/html/` |
| 2 | [CSS](#2-css) | الألوان والتنسيق: `public/css/` |
| 3 | [JavaScript (المتصفح)](#3-javascript-في-المتصفح) | حركة الصفحة والكلام مع السيرفر: `public/js/`، `public/api.js` |
| 4 | [Node.js + Express](#4-nodejs--express) | السيرفر: `backend/src/` |
| 5 | [Zod](#5-zod-التحقق-من-البيانات) | التحقق من البيانات اللي جاية للسيرفر |
| 6 | [Prisma](#6-prisma) | الكلام مع الداتابيز: `backend/prisma/schema.prisma` + `prisma.xxx.findMany()` |
| 7 | [SQL / MySQL](#7-sql--mysql) | الداتابيز نفسها: `backend/prisma/migrations/` |
| 8 | [Jest (الاختبارات)](#8-jest-الاختبارات) | `backend/tests/` |
| 9 | [JSON + npm](#9-json--npm) | `package.json`، `.env` |

---

## 1. HTML

HTML = **هيكل الصفحة**: عناوين، زراير، فورم، صور. كل حاجة اسمها **عنصر (element)** ومكتوبة بـ **tags**.

### الأساسيات

| الـ Syntax | معناه | مثال |
|---|---|---|
| `<tag> ... </tag>` | عنصر ليه فتحة وقفلة | `<p>Hello</p>` |
| `<tag />` | عنصر من غير محتوى (void) | `<img src="logo.png" alt="Logo" />`، `<input />` |
| `attribute="value"` | خاصية للعنصر | `class="btn"`، `id="authForm"` |
| `<!-- ... -->` | تعليق، المتصفح بيتجاهله | `<!-- Sidebar -->` |
| `<!doctype html>` | أول سطر: "ده HTML5" | [public/html/index.html:1](public/html/index.html:1) |
| `<head>` / `<body>` | `head` = إعدادات ولينكات CSS/JS، `body` = اللي بيظهر | [public/html/index.html:3](public/html/index.html:3) |

### الـ attributes المهمة

| الـ Attribute | معناه | فين في المشروع |
|---|---|---|
| `id="x"` | اسم **فريد** للعنصر، الـ JS بيجيبه بـ `$("#x")` | `id="authForm"` في [auth.html:76](public/html/auth.html:76) |
| `class="a b"` | اسم مجموعة (ممكن أكتر من واحد)، الـ CSS بيستخدمه | `class="btn btn-primary"` |
| `data-xxx="..."` | بيانات خاصة بيقراها الـ JS بـ `element.dataset.xxx` | `data-slot="avatar"` في [templates.html:12](public/html/templates.html:12) |
| `aria-label="..."` | وصف للزرار لقارئ الشاشة (للمكفوفين) | [toolbar.html:16](public/html/admin/toolbar.html:16) |
| `role="..."` | بيقول للمتصفح العنصر ده بيتصرف إزاي | `role="tablist"` في [admin/lawyers.html:9](public/html/admin/lawyers.html:9) |
| `hidden` / `class="hidden"` | مخفي | `<section id="auth" class="hidden">` |
| `loading="lazy"` | الصورة تتحمّل لما تقرب تظهر | [templates.html:22](public/html/templates.html:22) |
| `href="#lawyers"` | لينك. لو بيبدأ بـ `#` بيفضل في نفس الصفحة | قايمة الـ sidebar |

### الفورم (Forms)

| الـ Syntax | معناه | فين |
|---|---|---|
| `<form id="x" novalidate>` | فورم. `novalidate` = إحنا بنتحقق بالـ JS مش المتصفح | [auth.html:76](public/html/auth.html:76) |
| `<label for="email">` | عنوان الخانة، `for` لازم = `id` الخانة | [toolbar.html:4](public/html/admin/toolbar.html:4) |
| `<input type="text\|email\|password\|number\|file" name="x">` | خانة إدخال. `name` هو اسم القيمة لما الـ JS يقرا الفورم | `type="email"` في [auth.html:94](public/html/auth.html:94) |
| `<select><option value="a">A</option></select>` | قايمة اختيارات | [complaints.html:25](public/html/client/complaints.html:25) |
| `<textarea>` | خانة كلام طويل | [complaints.html:36](public/html/client/complaints.html:36) |
| `<button type="button">` | زرار عادي. **لازم `type`**، لأن من غيره بيبقى `submit` ويبعت الفورم | في كل الصفحات |
| `<button type="submit">` | بيبعت الفورم (بيشغّل `submit` event) | زرار Login |
| `required`، `maxlength="200"`، `min`، `max` | شروط على الخانة | |
| `autocomplete="off"` | المتصفح ما يقترحش قيم قديمة | [toolbar.html:10](public/html/admin/toolbar.html:10) |

### عناصر الهيكل (Semantic)

| العنصر | استخدامه في المشروع |
|---|---|
| `<main>` | المحتوى الأساسي للبوابة |
| `<aside>` | الـ sidebar ([portal/sidebar.html](public/html/portal/sidebar.html)) |
| `<nav>` | قايمة لينكات |
| `<section class="page-view" id="...">` | **كل صفحة** في الموقع (واحدة بس بتظهر في المرة) |
| `<header>` / `<footer>` | رأس الصفحة / ذيل الموقع |
| `<table><thead><tbody><tr><th><td>` | الجداول في صفحات الأدمن |
| `<template id="t-...">` | **قالب** مش بيظهر، الـ JS بينسخه ويملاه (كارت المحامي مثلًا) — [templates.html](public/html/templates.html) |

### خاص بمشروعنا

| الـ Syntax | معناه |
|---|---|
| `<!-- @include client/home.html -->` | سطر بيتبدل بمحتوى الملف ده لما تشغل `npm run build:html` ([public/html/index.html](public/html/index.html)) |
| `<link rel="stylesheet" href="./css/01-base.css" />` | ربط ملف CSS |
| `<script src="./js/core.js" defer></script>` | ربط ملف JS. `defer` = شغّله بعد ما الصفحة تتحمل، وبالترتيب |
| ممنوع `onclick="..."` جوه الـ HTML | الـ security policy (CSP) بتمنعه، فبنستخدم `addEventListener` في الـ JS |

### مراجعة HTML

1. إيه الفرق بين `id` و `class`؟
   <details><summary>الإجابة</summary>`id` فريد (عنصر واحد بس في الصفحة)، و`class` ممكن يتكرر على عناصر كتير وممكن العنصر ياخد أكتر من class.</details>
2. ليه كل `<button>` عندنا عليه `type="button"`؟
   <details><summary>الإجابة</summary>لأن الزرار جوه فورم من غير `type` بيبقى `submit` تلقائيًا، فيبعت الفورم ويعمل reload للصفحة.</details>
3. `<label for="x">` بتتربط بإيه؟
   <details><summary>الإجابة</summary>بالخانة اللي `id="x"`. لما تدوس على العنوان، الخانة بتتفعل.</details>
4. إيه هو `<template>` وليه بنستخدمه؟
   <details><summary>الإجابة</summary>قالب HTML مش بيظهر في الصفحة. الـ JS بينسخه (`clone("t-directory-card")`) ويملاه بالبيانات، زي كارت كل محامي.</details>
5. لو عايز تضيف صفحة جديدة، تعمل إيه في الـ HTML؟
   <details><summary>الإجابة</summary>ملف جديد في `public/html/` فيه `<section class="page-view" id="my-page">`، وسطر `<!-- @include ... -->` في `public/html/index.html`، وبعدين `npm run build:html`.</details>
6. `name="email"` في الـ input فايدته إيه؟
   <details><summary>الإجابة</summary>لما الـ JS يقرا الفورم بـ `new FormData(form)`، القيمة بتتحط تحت الاسم ده: `data.email`.</details>

---

## 2. CSS

CSS = **شكل** العناصر: ألوان، مسافات، ترتيب. كل قاعدة = **selector** (مين) + **declarations** (إيه).

```css
.btn-primary {          /* selector */
  background: var(--navy);   /* property: value; */
  color: #fff;
}
```

### الـ Selectors

| الـ Selector | بيختار | مثال |
|---|---|---|
| `p` | كل عناصر `<p>` | |
| `.btn` | كل حاجة `class="btn"` | |
| `#authForm` | العنصر اللي `id="authForm"` | |
| `.a.b` | عنصر عليه الاتنين `a` و `b` | `.lawyer-card.compact` |
| `.a .b` | `b` **جوه** `a` (في أي مستوى) | `.sidebar .nav-btn` |
| `.a > .b` | `b` ابن **مباشر** لـ `a` | [10-pages.css:352](public/css/10-pages.css:352) |
| `a, b` | الاتنين بنفس القاعدة | |
| `[data-slot="view"]` | عنصر بـ attribute معين | |
| `:hover` | لما الماوس يقف عليه | [02-buttons.css:27](public/css/02-buttons.css:27) |
| `:not(:disabled)` | مش متعطّل | نفس السطر |
| `:nth-child(2)` | تاني ابن | [10-pages.css:352](public/css/10-pages.css:352) |
| `::before` / `::after` | عنصر وهمي قبل/بعد المحتوى | [01-base.css:34](public/css/01-base.css:34) |
| `*` | كل العناصر | |

### المتغيرات (Variables)

| الـ Syntax | معناه | فين |
|---|---|---|
| `:root { --gold: #c9a24a; }` | تعريف متغير عام | [01-base.css:8](public/css/01-base.css:8) |
| `color: var(--gold);` | استخدامه | [01-base.css:47](public/css/01-base.css:47) |

> عشان تغير لون الموقع كله، غيّر قيمة المتغير في `:root` بس.

### الخصائص الأكتر استخدامًا

| الخاصية | معناها |
|---|---|
| `color` / `background` | لون الكلام / الخلفية |
| `font-size`، `font-weight`، `font-family` | حجم / تخانة / نوع الخط |
| `margin` | مسافة **برّه** العنصر |
| `padding` | مسافة **جوه** العنصر |
| `border`، `border-radius` | إطار / تدوير الحواف |
| `width`، `height`، `max-width`، `min-height` | المقاسات |
| `display: none \| block \| inline-block \| flex \| grid` | طريقة العرض (none = مخفي) |
| `position: relative \| absolute \| fixed \| sticky` | مكان العنصر. `sticky` بيلزق لما تعمل scroll ([11-responsive-portal.css:26](public/css/11-responsive-portal.css:26)) |
| `z-index` | مين فوق مين ([03-preloader.css:16](public/css/03-preloader.css:16)) |
| `overflow: auto \| hidden` | لو المحتوى أكبر من المكان |
| `opacity`، `transform`، `transition` | شفافية / تحريك / حركة ناعمة ([02-buttons.css:17](public/css/02-buttons.css:17)) |
| `box-shadow` | ظل |
| `cursor: pointer` | شكل الماوس إيد |

### الوحدات والقيم

| القيمة | معناها |
|---|---|
| `px` | بكسل ثابت |
| `rem` | مضاعف حجم خط الصفحة (1rem = 16px غالبًا) |
| `%` | نسبة من الأب |
| `vw` / `vh` | نسبة من عرض / طول الشاشة |
| `fr` | جزء من المساحة الفاضية في الـ grid |
| `#0f1b33`، `rgb()`، `rgba(0,0,0,.5)` | ألوان |
| `clamp(min, مفضل, max)` | قيمة بتكبر مع الشاشة بس بين حدين ([08-portal-layout.css:26](public/css/08-portal-layout.css:26)) |
| `!important` | تغلب أي قاعدة تانية (استخدمه نادرًا) ([01-base.css:75](public/css/01-base.css:75)) |

### Flexbox (ترتيب في صف أو عمود)

```css
.box {
  display: flex;
  flex-direction: row;        /* أو column */
  justify-content: space-between; /* التوزيع على المحور الأساسي */
  align-items: center;        /* المحاذاة على المحور التاني */
  gap: 12px;                  /* مسافة بين العناصر */
  flex-wrap: wrap;            /* ينزل سطر جديد لو مفيش مكان */
}
```
مثال: [03-preloader.css:12](public/css/03-preloader.css:12)

### Grid (ترتيب في جدول)

```css
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;            /* عمودين متساويين */
  grid-template-columns: repeat(3, 1fr);     /* 3 أعمدة */
  gap: 16px;
}
```
مثال: [04-shared.css:22](public/css/04-shared.css:22) و [04-shared.css:100](public/css/04-shared.css:100)

### Media Queries (الموبايل)

```css
@media (max-width: 900px) {   /* الكلام ده يشتغل بس لو الشاشة أصغر من 900px */
  .sidebar { display: none; }
}
```
الملفات `07-responsive-auth.css` و `11-responsive-portal.css` كلها كده. وكمان [01-base.css:121](public/css/01-base.css:121) `prefers-reduced-motion` = لو المستخدم قافل الحركة.

### Animations

```css
@keyframes screenFade {        /* تعريف الحركة */
  from { opacity: 0; }
  to   { opacity: 1; }
}
.screen { animation: screenFade 0.3s ease; }   /* استخدامها */
```
مثال: [01-base.css:102](public/css/01-base.css:102)

### قاعدة مهمة: الـ Cascade (مين بيكسب)
1. القاعدة الأدق بتكسب: `#id` > `.class` > `tag`.
2. لو نفس الدقة، **اللي مكتوبة بعد** بتكسب، عشان كده ملفات الـ CSS مترقمة `01` لـ `13`.
3. `!important` بيكسب الكل.

### مراجعة CSS

1. إيه الفرق بين `margin` و `padding`؟
   <details><summary>الإجابة</summary>`margin` مسافة برّه الإطار (بين العنصر واللي جنبه)، `padding` مسافة جوه الإطار (بين الإطار والمحتوى).</details>
2. `.card .title` و `.card > .title` الفرق بينهم إيه؟
   <details><summary>الإجابة</summary>الأولى أي `.title` جوه `.card` في أي عمق. التانية لازم يكون ابن مباشر.</details>
3. عايز تغير اللون الدهبي في الموقع كله، تعدل فين؟
   <details><summary>الإجابة</summary>في `:root` في `public/css/01-base.css`، تغير قيمة `--gold`.</details>
4. إمتى تستخدم `flex` وإمتى `grid`؟
   <details><summary>الإجابة</summary>`flex` لصف واحد أو عمود واحد (زراير جنب بعض). `grid` لصفوف وأعمدة مع بعض (كروت المحامين).</details>
5. ليه ترتيب ملفات الـ CSS مهم؟
   <details><summary>الإجابة</summary>لأن لو قاعدتين بنفس الدقة، اللي في الملف اللي بعد هي اللي بتتطبق.</details>
6. اكتب قاعدة تخفي `.sidebar` على الشاشات الأصغر من 600px.
   <details><summary>الإجابة</summary><code>@media (max-width: 600px) { .sidebar { display: none; } }</code></details>

---

## 3. JavaScript في المتصفح

### المتغيرات والأنواع

| الـ Syntax | معناه |
|---|---|
| `const x = 5;` | متغير **ما يتغيرش** (استخدمه دايمًا الأول) |
| `let x = 5; x = 6;` | متغير بيتغير |
| `var` | قديم، **ممنوع** في المشروع (ESLint بيرفضه) |
| `"text"`، `'text'` | نص (string) |
| `` `Hello ${name}` `` | template literal: نص جواه متغيرات |
| `42`، `3.5` | رقم (number) |
| `true` / `false` | boolean |
| `null` / `undefined` | مفيش قيمة / ما اتحطتش قيمة |
| `[1, 2, 3]` | Array (قايمة) |
| `{ name: "Ali", age: 30 }` | Object |
| `typeof x` | نوع المتغير ([client.js:424](public/js/client.js:424)) |

### العمليات والمقارنات

| الـ Syntax | معناه |
|---|---|
| `===` / `!==` | يساوي / مش يساوي (**بالنوع**). استخدمه دايمًا بدل `==` |
| `&&` / `\|\|` / `!` | و / أو / مش |
| `a ?? b` | لو `a` بـ `null` أو `undefined` خد `b` |
| `a?.b` | لو `a` موجود هات `b`، لو لأ رجّع `undefined` بدل ما يضرب error |
| `cond ? a : b` | if قصيرة |
| `x += 1`، `x++` | زوّد |
| `"a" in obj` | هل المفتاح موجود ([admin.js:408](public/js/admin.js:408)) |

### الشروط والتكرار

```js
if (role === "lawyer") { ... } else if (role === "admin") { ... } else { ... }

switch (status) {
  case "PENDING": ...; break;
  default: ...
}

for (const item of items) { ... }        // على كل عنصر في Array
for (let i = 0; i < 10; i++) { ... }
```

### الدوال (Functions)

| الـ Syntax | معناه |
|---|---|
| `function name(a, b) { return a + b; }` | دالة عادية |
| `function $(selector, root = document)` | قيمة افتراضية للـ parameter ([core.js:17](public/js/core.js:17)) |
| `const add = (a, b) => a + b;` | arrow function |
| `(x) => { ... }` | arrow بأكتر من سطر (محتاجة `return`) |
| `async function f() { const r = await x(); }` | دالة بتستنى حاجات بتاخد وقت ([admin.js:11](public/js/admin.js:11)) |
| `function f(...roles)` | rest: كل الـ arguments في Array |

### الـ Arrays

| الدالة | بتعمل إيه | فين |
|---|---|---|
| `.map(x => ...)` | Array جديد بعد ما تغير كل عنصر | [admin.js:36](public/js/admin.js:36) |
| `.filter(x => ...)` | العناصر اللي الشرط صح عليها بس | [client.js:251](public/js/client.js:251) |
| `.find(x => ...)` | أول عنصر يطابق | [admin.js:408](public/js/admin.js:408) |
| `.forEach(x => ...)` | لف على كل عنصر (من غير ما يرجع حاجة) | [admin.js:74](public/js/admin.js:74) |
| `.some(...)` / `.every(...)` | هل في واحد / هل كلهم | |
| `.includes(x)` | هل موجود | |
| `.length` | العدد | |
| `.push(x)` | زوّد في الآخر | |
| `.join(", ")` | حوّله لنص | |
| `.sort((a, b) => a - b)` | رتّب | |
| `Array.from(...)` | حوّل حاجة لـ Array ([core.js:27](public/js/core.js:27)) |

### Objects و Destructuring و Spread

```js
const user = { name: "Ali", role: "LAWYER" };
user.name;               // "Ali"
user["role"];            // "LAWYER"

const { data } = await Api.page("/admin/verifications");   // destructuring: طلّع data من الـ object
const [first, second] = list;                               // من Array

const copy = { ...user, age: 30 };       // spread: انسخ وزوّد
Math.max(...numbers);                    // فك الـ Array لـ arguments
...(cond && { x: 1 })                    // زوّد x بس لو الشرط صح
```
أمثلة: [admin.js:91](public/js/admin.js:91)، [auth.js:203](public/js/auth.js:203)، [admin.js:36](public/js/admin.js:36)

### الأخطاء

```js
try {
  await Api.post("/auth/login", body);
} catch (err) {
  alertError(err);       // لو حصل error بنوصل هنا
} finally {
  button.disabled = false;   // بيتنفذ في الحالتين
}
throw new Error("Please choose a lawyer");   // ارمي error بنفسك
```
أمثلة: [auth.js:194](public/js/auth.js:194)، [forms.js:55](public/js/forms.js:55)

### Promises و async/await

| الـ Syntax | معناه |
|---|---|
| `await promise` | استنى النتيجة (لازم جوه `async function`) |
| `new Promise((resolve) => setTimeout(resolve, 500))` | Promise بتخلص بعد وقت ([auth.js:39](public/js/auth.js:39)) |
| `await Promise.all([a, b])` | استنى الاتنين مع بعض ([auth.js:49](public/js/auth.js:49)) |
| `.then(r => ...).catch(e => ...)` | الطريقة القديمة بدل await |
| `setTimeout(fn, ms)` | شغّل بعد وقت ([auth.js:34](public/js/auth.js:34)) |

### الـ DOM (التحكم في الصفحة)

| الـ Syntax | معناه | فين |
|---|---|---|
| `document.querySelector(".x")` | أول عنصر يطابق. عندنا اختصاره **`$(".x")`** | [core.js:17](public/js/core.js:17) |
| `document.querySelectorAll(".x")` | كلهم. اختصاره **`$$(".x")`** | [core.js:26](public/js/core.js:26) |
| `document.getElementById("x")` | بالـ id | |
| `el.textContent = "..."` | غيّر الكلام (آمن) | [auth.js:86](public/js/auth.js:86) |
| `el.value` | قيمة الخانة | |
| `el.classList.add/remove/toggle("x")` | زوّد/شيل/بدّل class | [admin.js:85](public/js/admin.js:85) |
| `el.dataset.tab` | قراية `data-tab="..."` | [admin.js:77](public/js/admin.js:77) |
| `el.setAttribute("aria-selected", "true")` | غيّر attribute | |
| `el.addEventListener("click", (e) => {...})` | لما يحصل حدث | [admin.js:76](public/js/admin.js:76) |
| `e.preventDefault()` | امنع التصرف الافتراضي (زي إن الفورم يعمل reload) | [auth.js:184](public/js/auth.js:184) |
| `e.target` / `e.currentTarget` | العنصر اللي حصل عليه الحدث | |
| `el.replaceChildren(a, b)` | امسح اللي جوه وحط دول | [admin.js:27](public/js/admin.js:27) |
| `el.append(x)` / `el.remove()` | زوّد جوه / امسح العنصر | |
| `template.content.cloneNode(true)` | انسخ قالب. اختصاره **`clone("t-...")`** | [core.js:35](public/js/core.js:35) |
| `el("div", { class: "x" }, "text")` | **دالة عندنا** بتعمل عنصر جديد | `core.js` |

أحداث مشهورة: `click`، `submit`، `input`، `change`، `keydown`، `hashchange`.

### الفورم

```js
const data = Object.fromEntries(new FormData(form));   // { email: "...", password: "..." }
```
[auth.js:187](public/js/auth.js:187)

### الكلام مع السيرفر (fetch)

```js
const res = await fetch("/api/v1/lawyers", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Ali" }),     // Object -> نص JSON
});
const body = await res.json();               // نص JSON -> Object
```
- كل الـ fetch في المشروع جوه [api.js:73](public/api.js:73). إنت بتستخدم الاختصارات:
  `Api.get(url)`، `Api.post(url, body)`، `Api.patch(...)`، `Api.delete(...)`.
- `JSON.stringify(obj)` / `JSON.parse(text)`: تحويل Object ↔ نص.

### حاجات المتصفح

| الـ Syntax | معناه | فين |
|---|---|---|
| `localStorage.setItem/getItem/removeItem` | تخزين صغير بيفضل بعد الـ refresh | [auth.js:324](public/js/auth.js:324) |
| `location.hash` | الجزء بعد `#` في اللينك (اسم الصفحة) | [navigation.js:14](public/js/navigation.js:14) |
| `window.addEventListener("hashchange", route)` | لما الـ `#` يتغير، افتح الصفحة | `navigation.js` |
| `new Date()`، `.getTime()`، `.toISOString()` | التواريخ | [chat.js:17](public/js/chat.js:17) |

### Classes

```js
class ApiError extends Error {     // class بيورث من Error
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
```
[api.js:18](public/api.js:18)

### تعليقات JSDoc (اللي فوق الدوال)

```js
/**
 * وصف الدالة.
 * @param {string} selector  نوع واسم الـ parameter
 * @returns {Element[]}      بترجع إيه
 */
```

### مراجعة JavaScript

1. الفرق بين `const` و `let`؟
   <details><summary>الإجابة</summary><code>const</code> ما ينفعش تديله قيمة تانية، <code>let</code> ينفع. (بس محتوى Object أو Array جوه const ينفع يتغير.)</details>
2. ليه `===` مش `==`؟
   <details><summary>الإجابة</summary><code>==</code> بيحوّل الأنواع (<code>"5" == 5</code> صح)، و<code>===</code> لازم نفس النوع، فأأمن.</details>
3. `user?.name` لو `user` بـ `null` بيرجع إيه؟
   <details><summary>الإجابة</summary><code>undefined</code> من غير error.</details>
4. اكتب سطر يجيب أسماء المحامين اللي تقييمهم أكبر من 4 من Array اسمها `lawyers`.
   <details><summary>الإجابة</summary><code>lawyers.filter((l) => l.rating > 4).map((l) => l.fullName)</code></details>
5. ليه بنكتب `e.preventDefault()` في submit الفورم؟
   <details><summary>الإجابة</summary>عشان المتصفح ما يبعتش الفورم ويعمل reload، وإحنا نبعت البيانات بنفسنا بـ fetch.</details>
6. `await` ينفع تستخدمها فين؟
   <details><summary>الإجابة</summary>جوه دالة <code>async</code> بس.</details>
7. إيه الفرق بين `textContent` و `innerHTML`؟
   <details><summary>الإجابة</summary><code>textContent</code> بيحط كلام عادي (آمن)، و<code>innerHTML</code> بيفسّر HTML، فلو الكلام جاي من مستخدم ممكن يحط كود خبيث (XSS). عشان كده المشروع بيستخدم <code>textContent</code>.</details>
8. إيه اللي بيحصل لما تكتب `location.hash = "lawyers"`؟
   <details><summary>الإجابة</summary>اللينك بيبقى <code>#lawyers</code>، فبيحصل <code>hashchange</code>، والراوتر في <code>navigation.js</code> بيفتح صفحة <code>&lt;section id="lawyers"&gt;</code>.</details>
9. `const { data } = res;` معناها إيه؟
   <details><summary>الإجابة</summary>نفس <code>const data = res.data;</code> (destructuring).</details>

---

## 4. Node.js + Express

Node = JavaScript **على السيرفر**. نفس اللغة، بس من غير `document` و `window`، وفيه ملفات وداتابيز.

### Modules (CommonJS)

| الـ Syntax | معناه | فين |
|---|---|---|
| `const express = require("express");` | استورد مكتبة | [app.js:7](backend/src/app.js:7) |
| `const prisma = require("../config/database");` | استورد ملف من المشروع (مسار نسبي) | |
| `module.exports = app;` | صدّر حاجة واحدة | [app.js:97](backend/src/app.js:97) |
| `module.exports = { a, b };` | صدّر كذا حاجة | |
| `const { a, b } = require("./x");` | استورد كذا حاجة | |
| `"use strict";` | وضع صارم، بيمسك أخطاء أكتر | أول كل ملف |
| `process.env.PORT` | قيمة من `.env` | [environment.js](backend/src/config/environment.js) |

### Express: السيرفر

```js
const app = express();
app.use(express.json());                       // افهم body الـ JSON
app.use((req, res, next) => { ...; next(); }); // middleware: بيشتغل على كل request
app.listen(4000);                              // شغّل السيرفر
```
[app.js:28](backend/src/app.js:28)، [server.js:8](backend/src/server.js:8)

### Routes (المسارات)

```js
const router = express.Router();

router.get("/users/:id", handler);       // GET  /users/5   -> req.params.id = "5"
router.post("/users", handler);          // POST /users     -> البيانات في req.body
router.patch("/users/:id", handler);     // تعديل
router.delete("/users/:id", handler);    // مسح

app.use("/api/v1/admin", router);        // كل مسارات الـ router تبدأ بالبادئة دي
```
مثال حقيقي: [admin.routes.js:45](backend/src/modules/admin/admin.routes.js:45)

| الـ Method | يعني |
|---|---|
| `GET` | هات بيانات |
| `POST` | اعمل حاجة جديدة |
| `PATCH` / `PUT` | عدّل |
| `DELETE` | امسح |

### req و res و next

| الـ Syntax | معناه |
|---|---|
| `req.params.id` | من المسار `/users/:id` |
| `req.query.page` | من `?page=2` |
| `req.body.email` | من البيانات اللي اتبعتت (POST/PATCH) |
| `req.headers.authorization` | الـ headers |
| `req.user` | المستخدم اللي عامل login (بيتحط في `authenticate`) |
| `res.status(201).json({...})` | رد بكود وـ JSON ([errorHandler.js:56](backend/src/middleware/errorHandler.js:56)) |
| `next()` | روح للـ middleware اللي بعده |
| `next(err)` | روح للـ error handler |

### Middleware (السلسلة)

```js
router.get("/x", authenticate, authorize("ADMIN"), validate({...}), handler);
//               مين انت؟       مسموحلك؟            البيانات صح؟       الشغل
```
- [authorize.js](backend/src/middleware/authorize.js): دالة بترجع middleware.
- [asyncHandler.js](backend/src/utils/asyncHandler.js): بيمسك أخطاء الـ `async` ويبعتها لـ `next`.

### أكواد HTTP

| الكود | معناه |
|---|---|
| `200` OK | تمام |
| `201` Created | اتعمل |
| `400` | البيانات غلط |
| `401` | مش عامل login |
| `403` | ممنوع (دورك ما يسمحش) |
| `404` | مش موجود |
| `409` | تعارض (زي إيميل مستخدم قبل كده) |
| `429` | محاولات كتير |
| `500` | خطأ في السيرفر |

في المشروع: `throw ApiError.notFound("...")`، `ApiError.conflict(...)`، `ApiError.forbidden()` ([ApiError.js](backend/src/utils/ApiError.js)).

### الأمان (JWT و bcrypt)

| الـ Syntax | معناه | فين |
|---|---|---|
| `jwt.sign(payload, secret, { expiresIn })` | اعمل token بعد الـ login | [tokens.js:12](backend/src/utils/tokens.js:12) |
| `jwt.verify(token, secret)` | اتأكد إن الـ token سليم | [tokens.js:22](backend/src/utils/tokens.js:22) |
| `bcrypt.hash(password, rounds)` | شفّر الباسورد قبل ما يتخزن | `auth.service.js` |
| `bcrypt.compare(password, hash)` | قارن وقت الـ login | `auth.service.js` |

### مراجعة Node + Express

1. الفرق بين `req.params` و `req.query` و `req.body`؟
   <details><summary>الإجابة</summary><code>params</code> من المسار (<code>/users/5</code>)، و<code>query</code> من بعد <code>?</code> (<code>?page=2</code>)، و<code>body</code> البيانات اللي اتبعتت في POST/PATCH.</details>
2. إيه هو الـ middleware؟
   <details><summary>الإجابة</summary>دالة <code>(req, res, next)</code> بتشتغل قبل الـ handler. يا إما تكمّل بـ <code>next()</code>، يا إما توقف وترد.</details>
3. مستخدم عميل حاول يفتح `/api/v1/admin/users`. هياخد كود إيه ومين اللي رفض؟
   <details><summary>الإجابة</summary><code>403</code>، والرافض هو <code>authorize("ADMIN")</code>.</details>
4. ليه بنحفظ الباسورد بـ `bcrypt.hash` مش زي ما هو؟
   <details><summary>الإجابة</summary>عشان لو الداتابيز اتسرقت، الباسوردات الحقيقية ما تبانش. الـ hash ما ينفعش يترجع للباسورد.</details>
5. `require` و `module.exports` بيعملوا إيه؟
   <details><summary>الإجابة</summary><code>module.exports</code> بيحدد الملف بيطلّع إيه، و<code>require</code> بيجيبه في ملف تاني.</details>
6. اكتب route بيرجّع `{ ok: true }` على `GET /ping`.
   <details><summary>الإجابة</summary><code>router.get("/ping", (req, res) =&gt; res.json({ ok: true }));</code></details>

---

## 5. Zod (التحقق من البيانات)

قبل ما أي بيانات توصل للداتابيز، بنتأكد إنها صح.

| الـ Syntax | معناه |
|---|---|
| `z.object({ ... })` | Object فيه الحقول دي ([environment.js:9](backend/src/config/environment.js:9)) |
| `z.string().min(3).max(120)` | نص بين 3 و 120 حرف |
| `z.string().email()` | إيميل |
| `z.coerce.number().int().positive()` | حوّل لرقم صحيح موجب (مفيد للـ query لأنها نص) |
| `z.enum(["CLIENT", "LAWYER"])` | قيمة من دول بس |
| `.optional()` | مش لازم |
| `.default(10)` | لو مش موجود خد 10 |
| `.transform((v) => ...)` | غيّر القيمة بعد التحقق |
| `.refine((v) => شرط, "رسالة")` | شرط مخصوص |
| `schema.safeParse(data)` | جرّب، ويرجّع `{ success, data, error }` |

في الـ routes: `validate({ body: schema, params: idParams, query: listQuery })`.

### مراجعة Zod
1. ليه `z.coerce.number()` مع الـ query؟
   <details><summary>الإجابة</summary>لأن كل حاجة في الـ query بتيجي نص (<code>"2"</code>)، و<code>coerce</code> بيحوّلها رقم.</details>
2. لو البيانات غلط، إيه اللي بيرجع للمتصفح؟
   <details><summary>الإجابة</summary>كود <code>400</code> ومعاه <code>errors</code> فيها اسم كل حقل غلط ورسالته، والواجهة بتعرضها جنب الخانة.</details>

---

## 6. Prisma

Prisma جزئين: **الـ schema** (شكل الجداول) و **الـ client** (الكود اللي بيقرا ويكتب).

### الـ Schema — [schema.prisma](backend/prisma/schema.prisma)

```prisma
enum Role {                         // قيم ثابتة
  CLIENT
  LAWYER
  ADMIN
}

model User {                        // جدول
  id        Int      @id @default(autoincrement())   // primary key بيزيد لوحده
  email     String   @unique @db.VarChar(190)        // ما يتكررش + طوله
  phone     String?                                  // ? = ممكن يبقى فاضي (NULL)
  role      Role
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt                      // بيتحدث لوحده
  lawyerProfile LawyerProfile?                       // علاقة 1-1
  @@index([role, status])                            // index للسرعة
  @@map("users")                                     // اسم الجدول في MySQL
}
```

| الـ Syntax | معناه | فين |
|---|---|---|
| `model X { }` | جدول | [schema.prisma:174](backend/prisma/schema.prisma:174) |
| `Int`، `String`، `Boolean`، `DateTime`، `Decimal` | الأنواع | |
| `?` بعد النوع | اختياري (NULL) | |
| `[]` بعد النوع | قايمة (علاقة 1-كتير) | `documents Document[]` |
| `@id` | primary key | [schema.prisma:175](backend/prisma/schema.prisma:175) |
| `@default(...)` | قيمة افتراضية | |
| `@unique` | ما يتكررش | [schema.prisma:176](backend/prisma/schema.prisma:176) |
| `@db.VarChar(190)`، `@db.Decimal(12, 2)` | النوع بالظبط في MySQL | |
| `@relation(fields: [userId], references: [id], onDelete: Cascade)` | foreign key: `userId` بيشاور على `User.id`، ولو اليوزر اتمسح يتمسح معاه | [schema.prisma:258](backend/prisma/schema.prisma:258) |
| `@@index([...])` | index | [schema.prisma:209](backend/prisma/schema.prisma:209) |
| `@@unique([a, b])` | الاتنين مع بعض ما يتكرروش | |
| `enum` | قيم ثابتة | [schema.prisma:28](backend/prisma/schema.prisma:28) |

### الـ Client: قراية

```js
await prisma.user.findMany({
  where: { role: "LAWYER", status: { not: "DELETED" } },   // الشرط
  select: { id: true, fullName: true },                     // الأعمدة اللي عايزها بس
  include: { lawyerProfile: true },                         // هات الجدول المرتبط كمان
  orderBy: { createdAt: "desc" },                           // الترتيب
  skip: 20, take: 10,                                       // pagination
});
await prisma.user.findUnique({ where: { id: 5 } });         // بـ id أو حقل unique
await prisma.user.findFirst({ where: { ... } });            // أول واحد يطابق
await prisma.user.count({ where: { ... } });                // العدد
```
| الـ Syntax | فين |
|---|---|
| `findMany` | [admin.service.js:36](backend/src/modules/admin/admin.service.js:36) |
| `findUnique` + `select` | [authenticate.js:23](backend/src/middleware/authenticate.js:23) |
| `findFirst` + `include` | [appointment.service.js:47](backend/src/modules/appointments/appointment.service.js:47) |
| `orderBy` + `take` + `include` | [admin.service.js:58](backend/src/modules/admin/admin.service.js:58) |
| `count` | [admin.service.js:37](backend/src/modules/admin/admin.service.js:37) |
| `aggregate` (`_sum`، `_count`) | [admin.service.js:55](backend/src/modules/admin/admin.service.js:55) |
| `groupBy` | [admin.service.js:47](backend/src/modules/admin/admin.service.js:47) |

### الشروط جوه `where`

| الـ Syntax | يعني في SQL |
|---|---|
| `{ status: "ACTIVE" }` | `status = 'ACTIVE'` |
| `{ status: { not: "DELETED" } }` | `status <> 'DELETED'` |
| `{ status: { in: ["A", "B"] } }` | `status IN ('A','B')` |
| `{ age: { gte: 21, lte: 80 } }` | `age >= 21 AND age <= 80` (وكمان `gt`، `lt`) |
| `{ fullName: { contains: "ali" } }` | `fullName LIKE '%ali%'` ([admin.service.js:106](backend/src/modules/admin/admin.service.js:106)) |
| `{ OR: [{...}, {...}] }` / `{ AND: [...] }` | OR / AND |
| `{ deletedAt: null }` | `deletedAt IS NULL` |
| `{ user: { status: "ACTIVE" } }` | شرط على الجدول المرتبط (JOIN) |
| `{ items: { some: {...} } }` / `none` / `every` | على علاقة 1-كتير ([admin.service.js:30](backend/src/modules/admin/admin.service.js:30)) |

### الـ Client: كتابة

```js
await prisma.user.create({ data: { email, fullName, lawyerProfile: { create: { age: 30 } } } });  // + جدول مرتبط
await prisma.user.update({ where: { id }, data: { status: "SUSPENDED" } });
await prisma.refreshToken.updateMany({ where: {...}, data: {...} });   // كذا صف، بيرجع { count }
await prisma.user.delete({ where: { id } });
await prisma.$transaction(async (tx) => { ... });   // كله يتنفذ أو ولا حاجة
```
| الـ Syntax | فين |
|---|---|
| `create` | [ai.routes.js:77](backend/src/modules/ai/ai.routes.js:77) و [auth.service.js](backend/src/modules/auth/auth.service.js) |
| `update` | [admin.service.js:196](backend/src/modules/admin/admin.service.js:196) |
| `updateMany` | [admin.service.js:150](backend/src/modules/admin/admin.service.js:150) |
| `$transaction` | [admin.service.js:153](backend/src/modules/admin/admin.service.js:153) |

### أوامر Prisma (في الـ terminal من `backend/`)

| الأمر | بيعمل إيه |
|---|---|
| `npx prisma migrate dev --name xxx` | بعد ما تعدل الـ schema: يعمل migration ويطبقها |
| `npx prisma generate` | يحدّث الـ client |
| `npx prisma studio` | يفتح الداتابيز في المتصفح |
| `npm run seed` | يحط البيانات التجريبية |

### مراجعة Prisma
1. `String?` و `String` الفرق؟
   <details><summary>الإجابة</summary><code>?</code> يعني ممكن يبقى <code>NULL</code> (اختياري).</details>
2. `select` و `include` الفرق؟
   <details><summary>الإجابة</summary><code>select</code> بتختار أعمدة معينة بس. <code>include</code> بتجيب كل الأعمدة وكمان الجدول المرتبط.</details>
3. اكتب query تجيب المحامين الموافق عليهم مترتبين بالتقييم.
   <details><summary>الإجابة</summary><code>prisma.lawyerProfile.findMany({ where: { verificationStatus: "APPROVED" }, orderBy: { ratingAvg: "desc" } })</code></details>
4. إمتى تستخدم `$transaction`؟
   <details><summary>الإجابة</summary>لما تعمل كذا تعديل لازم يحصلوا مع بعض (زي: اعمل يوزر + بروفايل). لو واحد فشل، الكل بيترجع.</details>
5. ضفت حقل جديد في `schema.prisma`، تعمل إيه بعدها؟
   <details><summary>الإجابة</summary><code>npx prisma migrate dev --name add_field</code> (بيعمل ملف SQL ويطبقه ويحدّث الـ client).</details>
6. `onDelete: Cascade` معناها إيه؟
   <details><summary>الإجابة</summary>لو الصف الأب (اليوزر) اتمسح، الصفوف المرتبطة بيه (البروفايل) تتمسح معاه.</details>

---

## 7. SQL / MySQL

**MySQL** هو برنامج الداتابيز. **SQL** هي اللغة اللي بتكلمه بيها. Prisma بيكتب الـ SQL بدالك، بس لازم تفهمه (وبتشوفه في MySQL Workbench).

### تعريف الجداول (DDL) — [init/migration.sql](backend/prisma/migrations/20261123004507_init/migration.sql)

```sql
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(190) NOT NULL,
    `role` ENUM('CLIENT', 'LAWYER', 'ADMIN') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
);
ALTER TABLE `client_profiles` ADD CONSTRAINT `client_profiles_userId_fkey`
  FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE;
CREATE INDEX `users_fullName_idx` ON `users`(`fullName`);
```

| الـ Syntax | معناه | فين |
|---|---|---|
| `CREATE TABLE` | جدول جديد | [migration.sql:2](backend/prisma/migrations/20261123004507_init/migration.sql:2) |
| `INTEGER`، `VARCHAR(n)`، `TEXT`، `DECIMAL(12,2)`، `DATETIME`، `BOOLEAN`، `ENUM(...)` | الأنواع | [migration.sql:7](backend/prisma/migrations/20261123004507_init/migration.sql:7) |
| `NOT NULL` | لازم يبقى فيه قيمة | |
| `AUTO_INCREMENT` | بيزيد لوحده | |
| `PRIMARY KEY` | المفتاح الأساسي | [migration.sql:19](backend/prisma/migrations/20261123004507_init/migration.sql:19) |
| `FOREIGN KEY ... REFERENCES` | ربط بجدول تاني | [migration.sql:527](backend/prisma/migrations/20261123004507_init/migration.sql:527) |
| `ALTER TABLE` | تعديل جدول موجود | |
| `CREATE INDEX` | index للسرعة | [user_full_name/migration.sql:12](backend/prisma/migrations/20261123005858_user_full_name/migration.sql:12) |

### القراية (SELECT)

```sql
SELECT id, fullName, email          -- الأعمدة (أو * للكل)
FROM users
WHERE role = 'LAWYER' AND status = 'ACTIVE'
ORDER BY createdAt DESC
LIMIT 10 OFFSET 20;
```

| الـ Syntax | معناه |
|---|---|
| `WHERE a = 1 AND b <> 2 OR c IS NULL` | الشروط |
| `IN ('A', 'B')` | من القايمة دي |
| `LIKE '%ali%'` | فيها "ali" |
| `BETWEEN 21 AND 80` | بين |
| `ORDER BY x ASC/DESC` | ترتيب تصاعدي/تنازلي |
| `LIMIT n OFFSET m` | عدد الصفوف / تخطّى |
| `COUNT(*)`، `SUM(x)`، `AVG(x)`، `MAX(x)` | تجميع |
| `GROUP BY role` | جمّع حسب |
| `AS total` | اسم للعمود في النتيجة |

### JOIN (ربط جدولين)

```sql
SELECT u.email, lp.verificationStatus
FROM users u
JOIN lawyer_profiles lp ON lp.userId = u.id      -- بس الصفوف اللي ليها مقابل
WHERE lp.verificationStatus = 'PENDING';

-- LEFT JOIN = كل صفوف users حتى لو مالهاش بروفايل
```

### الكتابة

```sql
INSERT INTO users (email, fullName) VALUES ('a@b.com', 'Ali');
UPDATE lawyer_profiles SET verificationStatus = 'APPROVED' WHERE userId = 161;
DELETE FROM users WHERE id = 5;
```
> ⚠ `UPDATE` و `DELETE` **من غير `WHERE`** بيغيروا/يمسحوا **الجدول كله**.

### أوامر MySQL عامة

| الأمر | معناه |
|---|---|
| `SHOW DATABASES;` | الداتابيز اللي موجودة |
| `USE law_pulse_v2;` | اشتغل على دي |
| `SHOW TABLES;` | الجداول |
| `DESCRIBE users;` | أعمدة الجدول |

### مراجعة SQL
1. إيه الفرق بين `PRIMARY KEY` و `FOREIGN KEY`؟
   <details><summary>الإجابة</summary>الـ primary key رقم فريد لكل صف في نفس الجدول. الـ foreign key عمود بيشاور على الـ primary key في جدول تاني (علاقة).</details>
2. اكتب SQL تجيب إيميلات المحامين اللي حالتهم PENDING.
   <details><summary>الإجابة</summary><code>SELECT u.email FROM users u JOIN lawyer_profiles lp ON lp.userId = u.id WHERE lp.verificationStatus = 'PENDING';</code></details>
3. إيه اللي يحصل لو كتبت `DELETE FROM users;`؟
   <details><summary>الإجابة</summary>كل اليوزرز يتمسحوا (ومعاهم كل حاجة مرتبطة بـ CASCADE). لازم <code>WHERE</code> دايمًا.</details>
4. فايدة الـ `INDEX`؟
   <details><summary>الإجابة</summary>بيخلي البحث بالعمود ده أسرع بكتير، زي فهرس الكتاب.</details>
5. `JOIN` و `LEFT JOIN` الفرق؟
   <details><summary>الإجابة</summary><code>JOIN</code> بيرجّع الصفوف اللي ليها مقابل في الجدولين بس. <code>LEFT JOIN</code> بيرجّع كل صفوف الجدول الشمال، واللي مالوش مقابل بيبقى NULL.</details>
6. `findMany({ where: { role: "LAWYER" }, orderBy: { createdAt: "desc" }, take: 5 })` في SQL؟
   <details><summary>الإجابة</summary><code>SELECT * FROM users WHERE role = 'LAWYER' ORDER BY createdAt DESC LIMIT 5;</code></details>

---

## 8. Jest (الاختبارات)

```js
const request = require("supertest");     // بيبعت requests للسيرفر من غير ما يشتغل

describe("Admin", () => {                 // مجموعة اختبارات
  beforeAll(async () => { /* بيتنفذ مرة قبل الكل */ });

  it("returns the dashboard", async () => {       // اختبار واحد
    const res = await request(app).get("/api/v1/admin/dashboard").set("Authorization", "Bearer " + token);
    expect(res.status).toBe(200);                 // المتوقع
    expect(res.body.data.items).toContain(5);
    expect(list).toEqual([1, 2]);                 // مقارنة محتوى
  });
});
```
| الـ Syntax | فين |
|---|---|
| `describe` / `it` | [admin.test.js:19](backend/tests/admin.test.js:19) |
| `beforeAll` | [admin.test.js:11](backend/tests/admin.test.js:11) |
| `expect(...).toBe(...)` | [admin.test.js:22](backend/tests/admin.test.js:22) |

| الـ Matcher | معناه |
|---|---|
| `toBe(x)` | يساوي بالظبط (أرقام ونصوص) |
| `toEqual(obj)` | نفس المحتوى (Objects و Arrays) |
| `toContain(x)` | موجود جوه |
| `toBeGreaterThan(n)` | أكبر من |
| `toMatch(/regex/)` | يطابق |
| `.not.toBe(x)` | العكس |

الأوامر: `npm test` (الباك إند، من فولدر المشروع أو `backend/`)، و `npm run test:web` (الواجهة بـ Vitest، نفس الـ syntax).

### مراجعة Jest
1. `toBe` و `toEqual` الفرق؟
   <details><summary>الإجابة</summary><code>toBe</code> بيقارن إنهم نفس الحاجة بالظبط. <code>toEqual</code> بيقارن المحتوى، فلازم للـ Objects و Arrays.</details>
2. اكتب اختبار إن `GET /api/v1/lawyers` بيرجع 200.
   <details><summary>الإجابة</summary><code>it("lists lawyers", async () =&gt; { const res = await request(app).get("/api/v1/lawyers"); expect(res.status).toBe(200); });</code></details>

---

## 9. JSON + npm

### JSON
زي Object في JS بس: **المفاتيح لازم بين `"`**، ومفيش تعليقات، ومفيش فاصلة بعد آخر عنصر.
```json
{ "name": "law-pulse", "scripts": { "start": "npm --prefix backend start" }, "private": true }
```

### npm

| الأمر | معناه |
|---|---|
| `npm install` | نزّل المكتبات اللي في `package.json` (بتتحط في `node_modules/`) |
| `npm start` | شغّل الموقع |
| `npm run dev` | شغّل وأعد التشغيل مع كل تعديل في الباك إند |
| `npm run build:html` | جمّع `public/html/` في `public/index.html` |
| `npm test` | اختبارات الباك إند |
| `npm run check` | فحص الواجهة كلها (lint + format + tests) |
| `npm run format` | ظبّط التنسيق |
| `npm run user:delete -- email --yes` | امسح حساب |

### `.env`
```
PORT=4000
NEW_LAWYER_STATUS=PENDING
```
`KEY=value` في كل سطر، والكود بيقراها بـ `process.env.KEY`. **ما تنشرش الملف ده** (فيه أسرار).

---

## مراجعة شاملة: تتبّع رحلة واحدة من الأول للآخر

**العميل بيدوس "Find Lawyer" ويكتب "ali" في البحث.** رتّب اللي بيحصل:

<details><summary>الإجابة</summary>

1. **HTML**: لينك `href="#lawyers"` في [sidebar.html](public/html/portal/sidebar.html).
2. **JS**: `hashchange` ← `route()` في `navigation.js` بيظهر `<section id="lawyers">` ويشغّل `loadDirectory` من `PAGE_LOADERS` في [main.js:42](public/js/main.js:42).
3. **JS**: `$("#lawyerSearch").addEventListener("input", ...)` في [directory.js:74](public/js/directory.js:74)، وبعدين `Api.get("/lawyers?q=ali")`.
4. **api.js**: `fetch("/api/v1/lawyers?q=ali")`.
5. **Express**: `router.get("/", validate({ query: schemas.searchQuery }), asyncHandler(controller.search))` في [lawyer.routes.js:92](backend/src/modules/lawyers/lawyer.routes.js:92).
6. **Zod**: بيتأكد إن `q` نص وإن `page` رقم.
7. **Prisma**: `prisma.lawyerProfile.findMany({ where: { verificationStatus: "APPROVED", OR: [{ user: { fullName: { contains: "ali" } } }, { title: { contains: "ali" } }, ...] } })` في [lawyer.public.service.js:68](backend/src/modules/lawyers/lawyer.public.service.js:68).
8. **SQL**: `SELECT ... FROM lawyer_profiles JOIN users ... WHERE verificationStatus = 'APPROVED' AND (fullName LIKE '%ali%' OR title LIKE '%ali%' ...)`.
9. **MySQL** بيرجّع الصفوف ← Prisma ← Express `res.json(...)` ← المتصفح.
10. **JS**: `clone("t-directory-card")` لكل محامي، و`textContent` للاسم، و`replaceChildren` في الـ grid.
11. **CSS**: `<div class="row g-3" id="lawyerGrid">` بيترتب بـ `display: flex` + `flex-wrap: wrap` في [08-portal-layout.css:52](public/css/08-portal-layout.css:52)، وشكل الكارت نفسه في `13-directory-reviews.css`.

</details>
