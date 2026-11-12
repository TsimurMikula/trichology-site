// Генератор макетов 7д: node site/mockup/7d/build.mjs → a.html, b.html, c.html.
// Общие куски (шапка, товары, карточка, подвал) — одни; у вариантов свой первый экран и стиль.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const u = (id, w, h) => `https://images.unsplash.com/photo-${id}?w=${w}${h ? `&h=${h}` : ''}&fit=crop&q=70&auto=format`;
const PH = {
  heroBack: '1522337360788-8b13dee7a37e', // девушка со спины, руки в волосах (Element5 Digital)
  heroSmile: '1546877625-cb8c71916608', // улыбается, руки в волосах (Pablo Merchán Montes)
  man: '1552642986-ccb41e7059e7', // мужчина поправляет волосы
  lotion: '1707539160277-e39464517645', // флакон с пипеткой на бежевом
  serum: '1710410815589-dd83514104d0', // прозрачный флакон с пипеткой
  minox: '1679394270597-e90694d70350', // пипетка, серый фон
  person: '1544005313-94ddf0286df2', // портрет — консультант (пример)
  texture: '1517931465348-90458682a9a6', // густые волосы со спины
};

const ic = {
  check: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".14"/><path d="m6 10.2 2.6 2.6L14 7.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrow: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7 4l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  burger: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  mark: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 21c0-6 1-11 2-17M10 21c0-7 .5-12 1.5-18M15 21c0-7-.3-12 .5-18M19.5 21c0-6-.5-10 0-15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  gift: '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true"><path d="M3 9h14v8H3zM2 6h16v3H2zM10 6v11M10 6C8 2 5 3 6.5 6M10 6c2-4 5-3 3.5 0" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
};

// Линии-волосы: густеют слева направо (фирменная деталь)
function hairline(color = 'currentColor', n = 64) {
  let d = '';
  let x = 4;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const h = 18 + t * 34 + ((i * 37) % 7);
    const bend = ((i * 53) % 9) - 4;
    d += `M${x.toFixed(1)} 56 q${bend} ${-h / 2} ${bend * 0.4} ${-h}`;
    x += 34 - t * 29;
  }
  return `<svg class="hairline" viewBox="0 0 1000 56" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
}

const trust = (cls = '') => `<ul class="checks ${cls}">
  <li>${ic.check}<span><b>Оплата при получении.</b> Платите на почте, когда заберёте посылку.</span></li>
  <li>${ic.check}<span><b>Только оригинал.</b> Паспорт партии к каждой поставке — иначе вернём деньги.</span></li>
  <li>${ic.check}<span><b>Белпочта по всей Беларуси.</b> Обычно 2–4 дня, доставка 5 BYN.</span></li>
</ul>`;

const header = (cls = '') => `<header class="top ${cls}"><div class="wrap">
  <a class="logo" href="#">${ic.mark}густота</a>
  <nav class="nav" aria-label="Разделы"><a href="#">Товары</a><a href="#">Подбор</a><a href="#">Доставка и оплата</a><a href="#">Контакты</a></nav>
  <a class="btn btn-small" href="#">Подобрать средство</a>
  <button class="burger" type="button" aria-label="Меню">${ic.burger}</button>
</div></header>`;

const goals = [
  ['vypadenie', 'Волосы выпадают сильнее обычного', 'Остаются на расчёске и подушке'],
  ['rost', 'Волос стало меньше', 'Макушка, пробор, залысины'],
  ['gusche', 'Хочу гуще и крепче', 'Выпадения нет, но мало объёма'],
  ['boroda', 'Хочу отрастить бороду', 'Редкая или растёт пятнами'],
  ['neznayu', 'Пока не знаю', 'Подскажем по следующим вопросам'],
];
const chips = (title = 'Что вас беспокоит?') => `<section class="section" aria-labelledby="goal-t"><div class="wrap">
  <h2 class="h2" id="goal-t">${title}</h2>
  <p class="lead">Выберите — это первый вопрос подбора. Дальше ещё 4, займёт минуту.</p>
  <div class="chips">${goals
    .map(([id, t, h]) => `<a class="chip" href="#podbor?cel=${id}"><span><b>${t}</b><span>${h}</span></span>${ic.arrow}</a>`)
    .join('')}</div>
</div></section>`;

const products = `<section class="section" aria-labelledby="pr-t"><div class="wrap">
  <h2 class="h2" id="pr-t">С чего обычно начинают</h2>
  <div class="products">
    ${[
      [PH.lotion, 'Лосьон против выпадения, 100 мл', 'Когда волосы выпадают сильнее обычного', '95 BYN', 'курс 3 мес. — 270 BYN'],
      [PH.serum, 'Сыворотка в ампулах для густоты, 10 шт.', 'Ежедневный уход за кожей головы', '130 BYN', 'за 1 упаковку'],
      [PH.minox, 'Миноксидил 5 % Kirkland, 60 мл', 'Для роста волос на макушке', '55 BYN', 'курс 3 мес. — 150 BYN'],
    ]
      .map(
        ([ph, n, f, p, c]) => `<article class="pcard"><img src="${u(ph, 640, 480)}" alt="" width="640" height="480" loading="lazy">
      <div class="in"><h3><a href="#tovar">${n}</a></h3><p class="for">${f}</p><p class="price">${p} <small>${c}</small></p><a class="btn btn-ghost" href="#tovar">Подробнее</a></div></article>`,
      )
      .join('')}
  </div>
</div></section>`;

const course = (title = 'Как идёт курс') => `<section class="section course-sec" aria-labelledby="c-t"><div class="wrap">
  <h2 class="h2" id="c-t">${title}</h2>
  <p class="lead">Честно, без «результата за неделю». Волосы растут медленно, поэтому курс — от трёх месяцев.</p>
  <ol class="course">
    <li><p class="when">1-й месяц</p><p>Наносите каждый день по памятке. Видимых изменений пока обычно нет — так и должно быть.</p></li>
    <li><p class="when">2–3-й месяц</p><p>Чаще всего волос на расчёске становится меньше.</p></li>
    <li><p class="when">4–6-й месяц</p><p>Обычно становятся заметны новые короткие волосы.</p></li>
    <li><p class="when">Дальше</p><p>Поддерживающий уход. Напомним о докупке за неделю до конца флакона.</p></li>
  </ol>
  <p class="course-note">Сроки примерные: у всех по-разному. Если за 3 месяца изменений нет — напишите консультанту.</p>
</div></section>`;

const person = (text = 'Помогу выбрать средство и схему, отвечу на вопросы до и после покупки. Пишите в Telegram или Viber, с 9 до 21.') => `<div class="person">
  <img src="${u(PH.person, 240, 240)}" alt="Анна, консультант" width="112" height="112" loading="lazy">
  <div><p class="name">Анна</p><p class="role">Консультант «Густоты»</p><p>${text}</p></div>
  <a class="btn btn-ghost act" href="#">Написать в Telegram</a>
</div>`;

const consultant = `<section class="section" aria-labelledby="p-t"><div class="wrap">
  <h2 class="h2" id="p-t">Есть вопрос — спросите человека</h2>
  <div style="margin-top:1.25rem">${person()}</div>
</div></section>`;

const steps = `<section class="section" aria-labelledby="s-t"><div class="wrap">
  <h2 class="h2" id="s-t">Как заказать</h2>
  <ol class="steps">
    <li><span><b>Выберите средство</b><span>Сами или через подбор за минуту.</span></span></li>
    <li><span><b>Оставьте имя и телефон</b><span>Имя и фамилия, телефон, город. Платить сейчас не нужно.</span></span></li>
    <li><span><b>Заберите на почте</b><span>Перезвоним, уточним заказ и отправим Белпочтой. Оплата при получении.</span></span></li>
  </ol>
</div></section>`;

const faq = `<section class="section" aria-labelledby="f-t"><div class="wrap">
  <h2 class="h2" id="f-t">Вопросы</h2>
  <div class="faq">
    <details><summary>Как оплатить?</summary><p>На почте при получении, наличными или картой. Предоплата не нужна.</p></details>
    <details><summary>Сколько идёт доставка?</summary><p>Обычно 2–4 дня после подтверждения заказа. Доставка 5 BYN, от 300 BYN — бесплатно.</p></details>
    <details><summary>Как понять, что это оригинал?</summary><p>К каждой поставке есть паспорт партии: номер партии и срок годности на упаковке совпадают с документом поставщика. Если окажется не оригинал — вернём деньги.</p></details>
    <details><summary>Можно вернуть?</summary><p>Да, в течение 14 дней, если упаковка не вскрыта. Подробно — на странице «Возврат».</p></details>
  </div>
</div></section>`;

const footer = `<footer class="foot"><div class="wrap">
  <div class="cols">
    <div><a class="logo" href="#">${ic.mark}густота</a><p style="margin-top:.75rem;max-width:22rem">Средства против выпадения и для роста волос. Оплата при получении по всей Беларуси.</p></div>
    <div><h3>Покупателям</h3><ul><li><a href="#">Подбор средства</a></li><li><a href="#">Все товары и цены</a></li><li><a href="#">Доставка и оплата</a></li><li><a href="#">Возврат</a></li></ul></div>
    <div><h3>Связаться</h3><ul><li><a href="#">Telegram</a></li><li><a href="#">Viber</a></li><li><a href="#">+375 (00) 000-00-00</a></li><li>Ежедневно 9–21</li></ul></div>
    <div><h3>Продавец</h3><ul><li>ИП Фамилия И. О.</li><li>УНП 000000000</li><li>Минск</li></ul></div>
  </div>
  <p class="legal">© 2026 Густота · <a href="#">Политика обработки данных</a> · Фото и имена на макете — примеры</p>
</div></footer>`;

const productPage = `<main id="tovar"><div class="wrap">
  <nav class="crumbs" aria-label="Путь"><a href="#">Главная</a> / <a href="#">Против выпадения</a> / Лосьон</nav>
  <div class="pp">
    <div class="gallery"><div class="main"><img src="${u(PH.lotion, 900, 900)}" alt="Лосьон против выпадения" width="900" height="900"></div>
      <div class="thumbs"><img src="${u(PH.lotion, 144, 144)}" alt=""><img src="${u(PH.serum, 144, 144)}" alt=""><img src="${u(PH.texture, 144, 144)}" alt=""></div></div>
    <div class="buy">
      <p class="brand">Бренд-пример · Лосьон</p>
      <h1>Лосьон против выпадения, 100 мл</h1>
      <p class="for">Когда волосы выпадают сильнее обычного. Наносить на кожу головы раз в день, хватает на 4 недели.</p>
      <fieldset class="seg" style="border:0;padding:0;margin-inline:0"><legend class="sr">Сколько флаконов</legend>
        <label><input type="radio" name="p"><b>1 флакон</b>95 BYN</label>
        <label><input type="radio" name="p" checked><span class="badge">курс 3 мес.</span><b>3 флакона</b>270 BYN</label>
        <label><input type="radio" name="p"><span class="badge">выгоднее</span><b>6 флаконов</b>510 BYN</label>
      </fieldset>
      <div class="priceline"><span class="big">270 BYN</span><span class="old">285 BYN</span><span class="day">≈ 3,2 BYN в день</span></div>
      <p class="gift">${ic.gift} В подарок: мерная пипетка и памятка по применению</p>
      <p class="stock">В наличии, доставим 17–19 ноября</p>
      <a class="btn btn-wide" href="#">Заказать</a>
      ${trust()}
    </div>
  </div>
  <div class="info">
    <section><h2>Кому подходит</h2><p>Тем, у кого волосы выпадают сильнее обычного: после стресса, болезни, родов, смены сезона. Женщинам и мужчинам.</p><p>Не подходит при беременности и кормлении — спросите консультанта, что можно.</p></section>
    <section><h2>Как применять</h2><ol class="howto"><li>Нанесите 1 мл пипеткой на сухую кожу головы по проборам.</li><li>Помассируйте 1–2 минуты. Смывать не нужно.</li><li>Каждый день, курс — от 3 месяцев.</li></ol></section>
    <section class="full"><h2>Когда ждать результат</h2>
      <ol class="course"><li><p class="when">1-й месяц</p><p>Изменений обычно не видно.</p></li><li><p class="when">2–3-й месяц</p><p>Чаще всего выпадает меньше.</p></li><li><p class="when">4–6-й месяц</p><p>Заметны новые волосы.</p></li><li><p class="when">Дальше</p><p>Поддерживающий уход.</p></li></ol></section>
    <section><h2>Вопросы</h2><div class="faq"><details><summary>Можно вместе с миноксидилом?</summary><p>Да, в разное время суток. Подробно — у консультанта.</p></details><details><summary>Что если не поможет?</summary><p>Если за 3 месяца изменений нет, напишите — подскажем, что попробовать или к кому обратиться.</p></details></div></section>
    <section><h2>Спросить о средстве</h2>${person('Подскажу, подойдёт ли лосьон именно вам и как совместить с другим уходом.')}</section>
  </div>
</div>
<div class="sticky"><p class="sum">с доставкой<b>275 BYN</b></p><a class="btn" href="#">Заказать</a></div>
</main>`;

function page({ id, title, note, style, body }) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Макет ${id.toUpperCase()} — ${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="base.css"><style>${style}</style></head>
<body class="v-${id}">
<div class="mock-note"><span>Макет ${id.toUpperCase()} — ${title}. ${note}</span><span><a href="a.html">A</a> · <a href="b.html">B</a> · <a href="c.html">C</a> · <a href="#tovar">карточка ↓</a></span></div>
${body}
<p class="mock-divider">Карточка товара</p>
${header()}
${productPage}
${footer}
</body></html>`;
}

// ===== A — «Светлый шалфей»: спокойно, крупно, фото справа =====
const A = page({
  id: 'a',
  title: 'Светлый шалфей',
  note: 'Эволюция нынешнего стиля: крупный заголовок, фото, чипы подбора.',
  style: `
.hero{padding:1.5rem 0 0}
.hero .grid{display:grid;gap:1.5rem}
.hero h1{font-size:2.375rem;line-height:1.04;letter-spacing:-.035em;font-weight:800}
.hero .lead{font-size:1.125rem;color:var(--muted);margin-top:1rem}
.hero .btn{margin-top:1.5rem}
.hero .checks{margin-top:1.5rem}
.hero .photo{border-radius:var(--r-big);overflow:hidden;background:var(--soft)}
.hero .photo img{width:100%;aspect-ratio:4/3;object-fit:cover;object-position:50% 30%}
.v-a .band{color:var(--primary);margin-top:2rem}
@media (min-width:900px){
 .hero{padding:3.5rem 0 0}
 .hero .grid{grid-template-columns:1.2fr 1fr;gap:4rem;align-items:center}
 .hero h1{font-size:3.5rem}
 .hero .photo img{aspect-ratio:5/6}
}`,
  body: `${header()}
<main>
<section class="hero"><div class="wrap"><div class="grid">
  <div>
    <h1>Волосы выпадают сильнее обычного?</h1>
    <p class="lead">Ответьте на 5 коротких вопросов — подскажем средство и сколько месяцев его применять. Без регистрации.</p>
    <a class="btn btn-wide" href="#">Подобрать средство за 1 минуту</a>
    ${trust()}
  </div>
  <div class="photo"><img src="${u(PH.heroBack, 960, 1152)}" alt="" width="960" height="1152" fetchpriority="high"></div>
</div>
<div class="band">${hairline()}</div>
</div></section>
${chips()}
${products}
<div style="background:var(--surface)">${course()}</div>
${consultant}
${steps}
${faq}
<div class="sticky"><a class="btn" href="#">Подобрать средство за 1 минуту</a></div>
</main>
${footer}`,
});

// ===== B — «Тёмная зелень»: контраст, пшеничный акцент =====
const B = page({
  id: 'b',
  title: 'Тёмная зелень',
  note: 'Смелее: первый экран и ход курса на тёмно-зелёном, пшеничный акцент.',
  style: `
.top.dark{background:var(--deep);border-color:#2d4a3e}
.top.dark .logo,.top.dark .nav a,.top.dark .burger{color:var(--on-deep)}
.top.dark .btn{background:var(--wheat);color:var(--deep)}
.hero{background:var(--deep);color:var(--on-deep);overflow:hidden}
.hero .grid{display:grid}
.hero .txt{padding:1.75rem 0 2rem}
.hero h1{font-size:2.5rem;line-height:1.02;letter-spacing:-.035em;font-weight:800}
.hero .lead{color:var(--on-deep-muted);font-size:1.125rem;margin-top:1rem}
.hero .btn{margin-top:1.5rem;background:var(--wheat);color:var(--deep)}
.hero .btn:hover{background:#f0dcae}
.hero .checks{margin-top:1.5rem}
.hero .checks svg{color:var(--wheat)}
.hero .photo{position:relative;margin:0 calc(-1 * var(--gutter))}
.hero .photo img{width:100%;aspect-ratio:1;object-fit:cover;object-position:50% 25%}
.hero .hair{position:absolute;left:0;right:0;bottom:0;color:var(--wheat)}
.hero .hair .hairline{height:4.5rem}
.v-b .course-sec{background:var(--deep);color:var(--on-deep)}
.v-b .course-sec .lead,.v-b .course-sec .course p,.v-b .course-sec .course-note{color:var(--on-deep-muted)}
.v-b .course-sec .course li::before{background:var(--wheat);box-shadow:0 0 0 4px #2d4a3e}
.v-b .course-sec .course li::after{background:#3b5a4d}
.v-b .chip{border:0;box-shadow:inset 0 0 0 1px var(--line)}
@media (min-width:900px){
 .hero .grid{grid-template-columns:1fr 1fr;gap:3rem;align-items:stretch;min-height:36rem}
 .hero .txt{padding:4.5rem 0;align-self:center}
 .hero h1{font-size:4rem}
 .hero .photo{margin:0 calc(-1 * var(--gutter)) 0 0;border-radius:0}
 .hero .photo img{height:100%;aspect-ratio:auto}
}`,
  body: `${header('dark')}
<main>
<section class="hero"><div class="wrap"><div class="grid">
  <div class="txt">
    <h1>Выпадают волосы? Разберёмся, что поможет именно вам</h1>
    <p class="lead">Подбор за минуту: 5 вопросов — и готовый курс с ценой. Платите на почте, когда заберёте посылку.</p>
    <a class="btn btn-wide" href="#">Подобрать средство за 1 минуту</a>
    ${trust()}
  </div>
  <div class="photo"><img src="${u(PH.heroSmile, 960, 1100)}" alt="" width="960" height="1100" fetchpriority="high"><div class="hair">${hairline()}</div></div>
</div></div></section>
${chips()}
${products}
${course()}
${consultant}
${steps}
${faq}
<div class="sticky"><a class="btn" href="#">Подобрать средство за 1 минуту</a></div>
</main>
${footer}`,
});

// ===== C — «Подбор на первом экране»: вопрос вместо заголовка =====
const C = page({
  id: 'c',
  title: 'Подбор на первом экране',
  note: 'Самый «продающий»: первый вопрос подбора — прямо в первом экране, как у Keeps.',
  style: `
.hero{padding:1.25rem 0 2rem;background:linear-gradient(var(--bg),var(--bg))}
.hero .grid{display:grid;gap:1.5rem}
.hero .kicker{display:flex;align-items:center;gap:.625rem;color:var(--muted);font-size:.9375rem}
.hero .faces{display:flex}
.hero .faces img{width:2.25rem;height:2.25rem;border-radius:50%;object-fit:cover;border:2px solid var(--bg)}
.hero .faces img+img{margin-left:-.625rem}
.hero h1{font-size:2.25rem;line-height:1.04;letter-spacing:-.035em;font-weight:800;margin-top:.75rem}
.hero .lead{margin-top:.625rem}
.hero .chips{margin-top:1.25rem;grid-template-columns:1fr}
.hero .chip{min-height:4rem}
.hero .meter{display:flex;align-items:center;gap:.75rem;margin-top:1rem;color:var(--muted);font-size:.875rem}
.hero .meter i{flex:1;height:.375rem;border-radius:99px;background:var(--line);position:relative;overflow:hidden}
.hero .meter i::before{content:'';position:absolute;inset:0 80% 0 0;background:var(--primary);border-radius:99px}
.hero .side{display:none}
.trustbar{background:var(--surface);border-block:1px solid var(--line);padding:1.25rem 0}
.trustbar .checks{gap:.875rem}
@media (min-width:900px){
 .hero{padding:3rem 0 3.5rem}
 .hero .grid{grid-template-columns:1.15fr .85fr;gap:3.5rem;align-items:start}
 .hero h1{font-size:3.25rem}
 .hero .side{display:block;position:relative}
 .hero .side .ph{border-radius:var(--r-big);overflow:hidden}
 .hero .side .ph img{width:100%;aspect-ratio:4/5;object-fit:cover}
 .hero .side .person{position:absolute;left:-2rem;right:2rem;bottom:-1.5rem;grid-template-columns:4rem 1fr;padding:1rem 1.25rem;box-shadow:0 12px 32px rgb(28 38 33 / 12%)}
 .hero .side .person img{width:4rem;height:4rem}
 .hero .side .person .act{display:none}
 .trustbar .checks{grid-template-columns:repeat(3,1fr);gap:2rem}
}`,
  body: `${header()}
<main>
<section class="hero"><div class="wrap"><div class="grid">
  <div>
    <p class="kicker"><span class="faces"><img src="${u(PH.person, 80, 80)}" alt=""><img src="${u(PH.man, 80, 80)}" alt=""><img src="${u(PH.heroSmile, 80, 80)}" alt=""></span>Подбор средства от выпадения — 1 минута</p>
    <h1>Что происходит с волосами?</h1>
    <p class="lead">Выберите ответ — это первый вопрос. Ещё 4, и покажем средство, курс и цену. Платить сейчас не нужно.</p>
    <div class="chips">${goals
      .map(([id, t, h]) => `<a class="chip" href="#podbor?cel=${id}"><span><b>${t}</b><span>${h}</span></span>${ic.arrow}</a>`)
      .join('')}</div>
    <p class="meter"><i></i>Вопрос 1 из 5</p>
  </div>
  <aside class="side"><div class="ph"><img src="${u(PH.heroBack, 800, 1000)}" alt="" width="800" height="1000"></div>${person('Подбор проверяю я. Если ситуация сложная — напишу и подскажу, к кому обратиться.')}</aside>
</div></div></section>
<div class="trustbar"><div class="wrap">${trust()}</div></div>
${products}
<div style="background:var(--surface)">${course()}</div>
<div class="wrap" style="color:var(--primary)">${hairline()}</div>
${consultant}
${steps}
${faq}
</main>
${footer}`,
});

const index = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Макеты 7д</title>
<link href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;700;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="base.css"></head>
<body><main class="wrap section"><h1 class="h2">Редизайн «Густоты»: 3 варианта</h1><p class="lead">В каждом файле — главная и карточка товара. Смотреть на телефоне и на компьютере: вёрстка настоящая, подстраивается под ширину.</p>
<ul class="chips" style="list-style:none;padding:0"><li><a class="chip" href="a.html"><span><b>A — Светлый шалфей</b><span>Спокойно, крупный заголовок, фото справа</span></span>${ic.arrow}</a></li>
<li><a class="chip" href="b.html"><span><b>B — Тёмная зелень</b><span>Контраст, пшеничный акцент</span></span>${ic.arrow}</a></li>
<li><a class="chip" href="c.html"><span><b>C — Подбор на первом экране</b><span>Первый вопрос сразу, как у Keeps</span></span>${ic.arrow}</a></li></ul></main></body></html>`;

for (const [f, html] of [['a.html', A], ['b.html', B], ['c.html', C], ['index.html', index]]) writeFileSync(join(here, f), html);
console.log('ok');
