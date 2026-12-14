// App Store ekran görüntüleri, bütün diller için tek betik (6,9 inç: 1320x2868, PNG, RGB).
// Dile özgü her şey scripts/store-shots/lang/<kod>.json dosyasındadır (başlıklar, örnek veri metinleri, para birimi).
// Aynı dilin iki mağazası için (ör. en-US, en-GB) dosya adı mağaza kodudur; uygulama dili ilk iki harften ya da appLang alanından alınır.
// Örnek veri scripts/store-shots/data.cjs ile üretilir; ekranlar uygulamanın kendisinden o dilde çekilir.
//
// Kullanım:
//   npx vite --port 5199                                  (ayrı terminalde)
//   node scripts/generate-store-shots-all.cjs             (lang/ altındaki bütün diller)
//   node scripts/generate-store-shots-all.cjs tr en       (yalnızca verilen diller)
// Latin dışı diller için sistemde Noto yazı tipleri gerekir: apt-get install fonts-noto-core fonts-noto-cjk
// Çıktı: store/app-store-17/<kod>/01-…png … 10-…png ve store/app-store-17/_ozet/<kod>.jpg (10'u yan yana özet)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { build } = require("./store-shots/data.cjs");

const root = path.join(__dirname, "..");
const langDir = process.env.SHOTS_LANG_DIR || path.join(__dirname, "store-shots", "lang");
const outRoot = process.env.SHOTS_OUT || path.join(root, "store", "app-store-17");
const base = process.env.SHOTS_BASE || "http://localhost:5199/";

// Mağaza görseli: 440x956 mantıksal, 3x ölçekle 1320x2868
const W = 440, H = 956;
// Telefon ekranı: iPhone 16 Pro oranı (402x874). Üstteki 54 pt durum çubuğudur, kalanını uygulama doldurur.
const APP_W = 402, APP_H = 874, BAR = 54, FOOT = 20;
const SCREEN_W = 330, K = SCREEN_W / APP_W, SCREEN_H = Math.round(APP_H * K);
const BEZEL = 9, PHONE_W = SCREEN_W + BEZEL * 2, PHONE_H = SCREEN_H + BEZEL * 2, PHONE_TOP = 200;

// Sıra önemlidir: ilk üçü aramada görünür
const SHOTS = ["veresiye", "satis-tahsilat", "hatirlatma", "ekstre", "stok", "urun-kari", "gider", "raporlar", "geciken", "ekip"];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Durum çubuğu simgeleri (sinyal, Wi-Fi, dolu pil) */
const STATUS_ICONS = `<svg width="78" height="14" viewBox="0 0 78 14" fill="#fff">
  <rect x="0" y="9" width="3.4" height="4.5" rx="1"/><rect x="5" y="6.6" width="3.4" height="6.9" rx="1"/><rect x="10" y="3.9" width="3.4" height="9.6" rx="1"/><rect x="15" y="1" width="3.4" height="12.5" rx="1"/>
  <path d="M33.5 3.2c2.5 0 4.8 1 6.5 2.6l.9-1C38.9 2.9 36.3 1.8 33.5 1.8s-5.4 1.1-7.4 3l.9 1c1.7-1.6 4-2.6 6.5-2.6Zm0 3.6c1.5 0 2.9.6 3.9 1.6l.9-1c-1.3-1.2-3-2-4.8-2s-3.5.8-4.8 2l.9 1c1-1 2.4-1.6 3.9-1.6Zm0 3.5c-.8 0-1.5.3-2 .9l2 2.3 2-2.3c-.5-.6-1.2-.9-2-.9Z"/>
  <rect x="48.5" y="1.5" width="24" height="11.5" rx="3.6" fill="none" stroke="#fff" stroke-opacity=".45"/><rect x="50.2" y="3.2" width="20.6" height="8.1" rx="2.2"/><path d="M74.3 5.2v4.2c.8-.3 1.4-1.1 1.4-2.1s-.6-1.8-1.4-2.1Z" fill-opacity=".5"/>
</svg>`;

/** Mağaza görselinin sayfası: başlık + iPhone çerçevesi içinde uygulama ekranı */
function storePage({ title, img, bar, foot, rtl, lang, fontStack }) {
  return `<!doctype html><html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${W}px;height:${H}px;overflow:hidden}
  body{font-family:${fontStack};color:#f3f8f8;position:relative;
    background:
      radial-gradient(70% 34% at 50% 58%,rgba(61,219,176,.16) 0%,rgba(61,219,176,0) 100%),
      radial-gradient(130% 60% at 50% -6%,#1b5a5c 0%,#113a40 42%,rgba(11,24,30,0) 100%),
      linear-gradient(180deg,#0f2f35 0%,#0b1c23 55%,#081318 100%);}
  .head{position:absolute;top:44px;left:26px;right:26px;height:${PHONE_TOP - 44 - 24}px;display:flex;align-items:center;justify-content:center}
  html[lang=ja] h1,html[lang=zh] h1,html[lang=ko] h1{word-break:keep-all;line-break:strict}
  h1{text-align:center;font-size:40px;line-height:1.14;font-weight:800;letter-spacing:-.6px;text-wrap:balance;max-width:100%}
  h1 em{font-style:normal;color:#3DDBB0}
  .phone{position:absolute;left:50%;top:${PHONE_TOP}px;margin-left:${-PHONE_W / 2}px;width:${PHONE_W}px;height:${PHONE_H}px}
  /* Yan tuşlar gövdenin arkasında kalır */
  .btn{position:absolute;width:5px;border-radius:2px;background:linear-gradient(90deg,#3d4448,#868d90 45%,#4a5155)}
  .btn.l{left:-2.4px}.btn.r{right:-2.4px;background:linear-gradient(270deg,#3d4448,#868d90 45%,#4a5155)}
  .body{position:absolute;inset:0;border-radius:${46.5 + BEZEL}px;
    background:linear-gradient(135deg,#8d9497 0%,#565d61 22%,#9aa1a4 50%,#4c5357 78%,#858c8f 100%);
    box-shadow:0 36px 70px rgba(0,0,0,.55),0 10px 22px rgba(0,0,0,.35)}
  .body::before{content:"";position:absolute;inset:2.4px;border-radius:${46.5 + BEZEL - 2.4}px;background:#020304;box-shadow:inset 0 0 0 1px #1c2124}
  .screen{position:absolute;left:${BEZEL}px;top:${BEZEL}px;width:${SCREEN_W}px;height:${SCREEN_H}px;border-radius:46.5px;overflow:hidden;background:linear-gradient(${bar} 0 50%,${foot} 50% 100%)}
  .app{position:absolute;left:0;top:${BAR * K}px;width:${SCREEN_W}px;height:${(APP_H - BAR - FOOT) * K}px;display:block}
  .status{position:absolute;left:0;top:0;width:${APP_W}px;height:${BAR}px;transform:scale(${K});transform-origin:0 0;direction:ltr;
    display:flex;align-items:center;justify-content:space-between;padding:17px 30px 0 48px;
    font:600 17px/1 "Inter",-apple-system,"Helvetica Neue",Arial,sans-serif;letter-spacing:-.2px;color:#fff}
  .island{position:absolute;left:50%;top:${11 * K}px;width:${124 * K}px;height:${36 * K}px;margin-left:${-62 * K}px;border-radius:${18 * K}px;background:#000}
  .island::after{content:"";position:absolute;right:${9 * K}px;top:50%;width:${11 * K}px;height:${11 * K}px;margin-top:${-5.5 * K}px;border-radius:50%;
    background:radial-gradient(circle at 35% 35%,#1d2a3a 0%,#0a0f16 55%,#05070a 100%)}
  .home{position:absolute;left:50%;bottom:${8 * K}px;width:${140 * K}px;height:${5 * K}px;margin-left:${-70 * K}px;border-radius:3px;background:rgba(255,255,255,.92)}
</style></head><body>
  <div class="head"><h1 id="t">${title}</h1></div>
  <div class="phone">
    <i class="btn l" style="top:${118 * K}px;height:${30 * K}px"></i><i class="btn l" style="top:${178 * K}px;height:${58 * K}px"></i><i class="btn l" style="top:${250 * K}px;height:${58 * K}px"></i>
    <i class="btn r" style="top:${205 * K}px;height:${92 * K}px"></i>
    <div class="body"></div>
    <div class="screen">
      <img class="app" src="data:image/png;base64,${img}">
      <div class="status"><span>9:41</span>${STATUS_ICONS}</div>
      <div class="island"></div><div class="home"></div>
    </div>
  </div>
  <script>
    // Başlık en fazla iki satır olur ve ayrılan alana sığana kadar küçülür (uzun dillerde)
    (async () => {
      await document.fonts.ready;
      const h = document.getElementById("t"), box = h.parentElement;
      let size = 40;
      const lines = () => Math.round(h.getBoundingClientRect().height / (size * 1.14));
      const fit = () => { while (size > 22 && (lines() > 2 || h.scrollWidth > box.clientWidth || h.getBoundingClientRect().height > box.clientHeight)) { size -= 1; h.style.fontSize = size + "px"; } };
      // Vurgulu kısım iki satıra bölünmesin: bölünürse önüne satır sonu konur, yine bölünürse yazı küçülür
      const emSplit = () => [...h.querySelectorAll("em")].some((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size > 1);
      fit();
      const em = h.querySelector("em");
      if (emSplit() && em && !h.querySelector("br") && em.previousSibling && em.previousSibling.textContent.trim()) {
        em.before(document.createElement("br")); size = 40; h.style.fontSize = size + "px"; fit();
      }
      // Vurgu başlığın başındaysa iki satıra doğal olarak bölünebilir; küçültme yalnızca vurgu ortada/sondayken
      const emFirst = em && !(em.previousSibling && em.previousSibling.textContent.trim());
      while (!emFirst && size > 22 && emSplit()) { size -= 1; h.style.fontSize = size + "px"; }
      document.body.dataset.size = size; document.body.dataset.lines = lines();
    })();
  </script>
</body></html>`;
}

async function captureLanguage(browser, L) {
  const data = build(L);
  const ctx = await browser.newContext({ viewport: { width: APP_W, height: APP_H - BAR - FOOT }, deviceScaleFactor: 3, locale: L.locale, colorScheme: "dark" });
  // Örnek veri ve dil, uygulama açılmadan önce tarayıcı deposuna yazılır (yalnızca ilk açılışta)
  await ctx.addInitScript(({ data, lang }) => {
    if (localStorage.getItem("hesabim:v1:parties")) return;
    localStorage.setItem("hesabim:language", lang);
    localStorage.setItem("hesabim:tanitim", "1");
    // Paket sınırı uyarıları görünmesin diye en geniş paket (yalnızca bu tarayıcı oturumunda)
    localStorage.setItem("hesabim:auth", JSON.stringify({ userId: "demo" }));
    localStorage.setItem("hesabim:plan", JSON.stringify({ plan: "premium", userId: "demo" }));
    for (const [k, v] of Object.entries(data)) localStorage.setItem("hesabim:v1:" + k, JSON.stringify(v));
  }, { data, lang: L.appLang || L.code.slice(0, 2) });
  // Ekip sayfasının sunucu çağrıları örnek veriyle karşılanır
  const team = L.team || { members: [], pending: [] };
  await ctx.route("**/rest/v1/rpc/**", (route) => {
    const url = route.request().url();
    const json = (v) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
    if (url.includes("team_people")) return json(team.members.map((m, i) => ({ user_id: "u" + i, email: m })));
    if (url.includes("my_sent_invites")) return json(team.pending.map((m, i) => ({ id: "i" + i, phone: m, business_id: "demo", created_at: new Date().toISOString() })));
    return json([]);
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));

  const home = async () => {
    await p.goto(base);
    await p.waitForSelector(".stats-track");
    await p.waitForTimeout(900);
  };
  /** Uygulamanın kendi çevirisi: düğmeler o dildeki adıyla bulunur */
  const t = (key) => p.evaluate(async (k) => (await import("/src/lib/i18n.ts")).t(k), key);
  const grab = async (wait = 900) => {
    await p.waitForTimeout(wait);
    return (await p.screenshot()).toString("base64");
  };
  const slide = (n) => p.evaluate((i) => { const el = document.querySelector(".stats-track"); el.scrollLeft = (document.dir === "rtl" ? -1 : 1) * el.clientWidth * i; }, n);
  const byText = (text) => p.locator("button", { hasText: text }).first();
  const openMenu = async (item) => {
    await p.locator(`button[aria-label="${await t("Menüyü aç")}"]`).last().click();
    await p.waitForTimeout(500);
    await byText(await t(item)).click();
  };
  const openCustomer = async () => {
    await byText(L.names.c1).click();
    await p.waitForTimeout(700);
  };

  /** İşlem listesini en yeni kayda kaydırır; en üstte yarım satır kalmasın diye satır sınırına hizalar */
  const toLatest = () => p.evaluate(() => {
    const el = document.querySelector(".tx-list");
    let n = el;
    while (n && n.scrollHeight <= n.clientHeight + 1) n = n.parentElement;
    if (!n) return;
    n.scrollTop = 1e6;
    const top = n.getBoundingClientRect().top;
    const first = [...el.children].find((li) => li.getBoundingClientRect().top >= top - 8);
    // En üstteki satır yarım kesildiyse liste bir önceki satırın başına geri kaydırılır (kesik satır yalnızca altta kalabilir)
    const cut = [...el.children].find((li) => li.getBoundingClientRect().bottom > top + 1);
    if (cut && cut !== first && n.scrollTop > 0) n.scrollTop -= top - cut.getBoundingClientRect().top;
  });

  const shots = {};
  // 1) Ana sayfa: müşteri listesi ve nakit akışı
  await home();
  shots.veresiye = await grab();
  // 9) Geciken alacaklar: borcun yaşına göre dilimler
  await slide(2);
  shots.geciken = await grab();
  // 5) Stok sekmesi
  await byText(L.tabs.stock).click();
  await slide(0);
  shots.stok = await grab();
  // 7) Gider kalemi sayfası: sabit gider, vadesi yaklaşan ödenecek ve geçmiş ödemeler
  await byText(L.tabs.expenses).click();
  await p.waitForTimeout(400);
  await byText(L.expenses.e1).click();
  await p.waitForTimeout(600);
  // Tuş takımı kapatılır ki gider listesi görünsün; liste en yeni kayda kaydırılır
  await p.locator(`button[aria-label="${await t("Tuş takımını aç")}"]`).click();
  await p.waitForTimeout(500);
  // Ödenecek türü seçilir: giriş kutusu kırmızı (ödendi) çerçeveyle hata gibi görünmesin
  await p.locator(".entry-tabs button").nth(1).click();
  await p.waitForTimeout(300);
  await toLatest();
  shots.gider = await grab();
  // 2) Müşteri hesabı: satış tutarı yazılırken
  await home();
  await openCustomer();
  await toLatest();
  for (const d of L.entryDigits || "12500") await p.locator(".keypad button, [class*=keypad] button").filter({ hasText: new RegExp(`^${d}$`) }).first().click();
  shots["satis-tahsilat"] = await grab();
  // 3) Paylaş menüsü: ödeme hatırlatması
  await home();
  await openCustomer();
  await p.locator(`button[aria-label="${await t("Paylaş")}"]`).first().click();
  // Arka plan biraz daha az karartılır ve hatırlatma satırı vurgulanır (göz ilk oraya gitsin)
  await p.addStyleTag({ content: `.action-backdrop{background:rgba(4,10,14,.38)!important;backdrop-filter:none!important}
    .share-option.is-shot{background:rgba(61,219,176,.13);box-shadow:inset 0 0 0 1.5px rgba(61,219,176,.75);border-radius:16px}
    .share-option.is-shot svg{color:#3DDBB0;stroke:#3DDBB0}` });
  await p.locator(".share-option").nth(1).evaluate((el) => el.classList.add("is-shot"));
  shots.hatirlatma = await grab(700);
  // 4) PDF hesap ekstresi
  await byText(await t("PDF oluştur")).click();
  await p.waitForTimeout(800);
  await byText(await t("PDF'i oluştur")).click();
  shots.ekstre = await grab(3500);
  // Raporlar sayfasını verilen bölümün kartı en üstte tam görünecek şekilde kaydırır (üstte yarım kart kalmaz)
  const toCard = async (titleKey) => {
    const title = await t(titleKey);
    await p.evaluate((title) => {
      const el = [...document.querySelectorAll("h2,h3,strong,span,div")].find((n) => n.childElementCount === 0 && n.textContent.trim() === title);
      const card = el.closest("section") || el.parentElement;
      let sc = card.parentElement;
      while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
      // Son kartlar da en üste gelebilsin diye kaydırma alanının altına geçici boşluk eklenir
      if (sc) sc.style.paddingBottom = "600px";
      if (sc) sc.scrollTop += card.getBoundingClientRect().top - sc.getBoundingClientRect().top - 14;
      else window.scrollBy(0, card.getBoundingClientRect().top - 14);
    }, title);
  };
  await home();
  await openMenu("Raporlar");
  await p.waitForTimeout(600);
  // 8) Raporlar: nakit akışı (kasaya giren, çıkan, net)
  await toCard("Nakit akışı");
  shots.raporlar = await grab();
  // 6) Raporlar: ürün ürün brüt kâr (satış ve ortalama maliyet)
  await toCard("Ürünlerden brüt kâr");
  shots["urun-kari"] = await grab();
  // 10) Ekiplerim
  await p.goto(base + "scripts/store-shots/team.html");
  await p.waitForSelector(".team-row");
  shots.ekip = await grab();

  await ctx.close();
  if (errors.length) console.warn(`[${L.code}] sayfa hataları:`, errors);
  return shots;
}

async function main() {
  const wanted = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const langs = (wanted.length ? wanted : fs.readdirSync(langDir).filter((f) => f.endsWith(".json")).map((f) => f.replace(".json", ""))).sort();
  const browser = await chromium.launch();
  for (const code of langs) {
    const L = JSON.parse(fs.readFileSync(path.join(langDir, `${code}.json`), "utf8"));
    if (!Array.isArray(L.headlines) || L.headlines.length !== SHOTS.length) throw new Error(`${code}: ${SHOTS.length} başlık gerekli`);
    // Başlık yazı tipi: Latin ve Kiril için Inter; diğer yazılar için Noto (fonts-noto-core, fonts-noto-cjk kurulu olmalı)
    const script = { ar: `"Noto Sans Arabic"`, hi: `"Noto Sans Devanagari"`, ja: `"Noto Sans CJK JP"`, ko: `"Noto Sans CJK KR"`, zh: `"Noto Sans CJK SC"` }[code.slice(0, 2)];
    const fontStack = L.font || `${script ? script + "," : ""}"Inter","Noto Sans","Helvetica Neue",Arial,sans-serif`;
    const shots = await captureLanguage(browser, L);
    const out = path.join(outRoot, code);
    fs.mkdirSync(out, { recursive: true });
    for (const f of fs.readdirSync(out)) if (f.endsWith(".png")) fs.unlinkSync(path.join(out, f));

    const store = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3 });
    const s = await store.newPage();
    // Durum çubuğunun rengi uygulama ekranının sol üst pikselinden alınır
    // (alt kenardaki boşluk için de sol alt pikselden)
    const edgeColors = (b64) => s.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const px = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
      return { bar: px(4, 1), foot: px(4, c.height - 2) };
    }, `data:image/png;base64,${b64}`);
    const files = [];
    for (let i = 0; i < SHOTS.length; i++) {
      const name = SHOTS[i], img = shots[name];
      const file = `${String(i + 1).padStart(2, "0")}-${name}.png`;
      await s.setContent(storePage({ title: L.headlines[i], img, ...(await edgeColors(img)), rtl: !!L.rtl, lang: L.appLang || code.slice(0, 2), fontStack }), { waitUntil: "load" });
      await s.waitForFunction(() => document.body.dataset.size);
      const info = await s.evaluate(() => ({ size: +document.body.dataset.size, lines: +document.body.dataset.lines }));
      if (info.lines > 2) throw new Error(`${code} ${file}: başlık iki satıra sığmadı`);
      await s.screenshot({ path: path.join(out, file) });
      files.push({ file, size: info.size });
    }
    await store.close();

    // Özet sayfası: 10 görsel yan yana (gözle kontrol için)
    const sheetDir = path.join(outRoot, "_ozet");
    fs.mkdirSync(sheetDir, { recursive: true });
    const sheet = await browser.newContext({ viewport: { width: 10 * 264 + 11 * 16, height: 574 + 32 }, deviceScaleFactor: 1 });
    const sp = await sheet.newPage();
    const imgs = files.map(({ file }) => `<img src="data:image/png;base64,${fs.readFileSync(path.join(out, file)).toString("base64")}">`).join("");
    await sp.setContent(`<body style="margin:0;background:#1a1d21;display:flex;gap:16px;padding:16px">${imgs}<style>img{width:264px;height:574px;border-radius:6px}</style></body>`, { waitUntil: "load" });
    await sp.screenshot({ path: path.join(sheetDir, `${code}.jpg`), type: "jpeg", quality: 88 });
    await sheet.close();
    console.log(`${code}: ${files.length} görsel · başlık boyutları ${files.map((f) => f.size).join(",")}`);
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
