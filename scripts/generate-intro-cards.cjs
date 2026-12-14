#!/usr/bin/env node
/**
 * İlk açılıştaki tanıtım kartlarının görselleri (4 kart × 17 uygulama dili).
 * Her kart 1080×1160 PNG (RGB): eğik duran telefonun içinde uygulama ekranı, kartta yazı yok.
 *   1) Ana sayfa: nakit akışı, kasa, müşteri listesi
 *   2) Müşteri sayfası: son işlemler, toplam, tutar girişi ve işlem türleri
 *   3) Ana sayfa: kasa tutarı açık
 *   4) Ekiplerim: üye ekleme ve bekleyen davet
 * Örnek veri mağaza görsellerinin dil paketlerinden gelir (scripts/store-shots/lang).
 *
 * Kullanım:
 *   npx vite --port 5199                                  (ayrı terminalde)
 *   node scripts/generate-intro-cards.cjs [tr en de ...]
 * Çıktı: store/tanitim-17/<dil>/kart-1.png … kart-4.png ve store/tanitim-17/_ozet.jpg
 */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { build } = require("./store-shots/data.cjs");

const root = path.join(__dirname, "..");
const langDir = path.join(__dirname, "store-shots", "lang");
const outRoot = process.env.INTRO_OUT || path.join(root, "store", "tanitim-17");
const base = process.env.SHOTS_BASE || "http://localhost:5199/";

/** Uygulama dili → örnek veri paketi */
const PACKS = { tr: "tr", en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-MX", it: "it", pt: "pt-BR", ru: "ru", uk: "uk", pl: "pl", nl: "nl-NL", ar: "ar-SA", id: "id", hi: "hi", ja: "ja", ko: "ko", zh: "zh-Hans" };

const APP_W = 402, APP_H = 874, BAR = 54, FOOT = 20, VIEW_H = APP_H - BAR - FOOT;
const CARD_W = 1080, CARD_H = 1160;

/** Kartların duruşu: ölçek, dönüş (derece), telefonun sol üst köşesinin kart üzerindeki yeri ve ekranın yukarı kaydırılması (pt) */
const POSE = {
  1: { s: 2.16, rot: -4, x: 26, y: 50, up: 0 },
  2: { s: 2.16, rot: 3.5, x: 96, y: -20, up: 165 },
  3: { s: 2.16, rot: -4, x: 26, y: 50, up: 0 },
  4: { s: 2.16, rot: 3.5, x: 120, y: -60, up: 0 },
};

const STATUS_ICONS = `<svg width="78" height="14" viewBox="0 0 78 14" fill="#fff">
  <rect x="0" y="9" width="3.4" height="4.5" rx="1"/><rect x="5" y="6.6" width="3.4" height="6.9" rx="1"/><rect x="10" y="3.9" width="3.4" height="9.6" rx="1"/><rect x="15" y="1" width="3.4" height="12.5" rx="1"/>
  <path d="M33.5 3.2c2.5 0 4.8 1 6.5 2.6l.9-1C38.9 2.9 36.3 1.8 33.5 1.8s-5.4 1.1-7.4 3l.9 1c1.7-1.6 4-2.6 6.5-2.6Zm0 3.6c1.5 0 2.9.6 3.9 1.6l.9-1c-1.3-1.2-3-2-4.8-2s-3.5.8-4.8 2l.9 1c1-1 2.4-1.6 3.9-1.6Zm0 3.5c-.8 0-1.5.3-2 .9l2 2.3 2-2.3c-.5-.6-1.2-.9-2-.9Z"/>
  <rect x="48.5" y="1.5" width="24" height="11.5" rx="3.6" fill="none" stroke="#fff" stroke-opacity=".45"/><rect x="50.2" y="3.2" width="20.6" height="8.1" rx="2.2"/><path d="M74.3 5.2v4.2c.8-.3 1.4-1.1 1.4-2.1s-.6-1.8-1.4-2.1Z" fill-opacity=".5"/>
</svg>`;

/** Kart sayfası: koyu turkuaz zemin, eğik telefon, altta zemine karışan geçiş */
function cardPage({ img, bar, pose }) {
  const B = 12; // çerçeve kalınlığı (pt)
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${CARD_W}px;height:${CARD_H}px;overflow:hidden}
  body{position:relative;background:
    radial-gradient(80% 55% at 30% 8%,#1c6470 0%,rgba(21,83,95,0) 70%),
    linear-gradient(180deg,#15535f 0%,#103f49 45%,#0a242a 100%)}
  .phone{position:absolute;left:${pose.x}px;top:${pose.y}px;width:${APP_W + B * 2}px;height:${APP_H + B * 2}px;
    transform-origin:0 0;transform:rotate(${pose.rot}deg) scale(${pose.s}) translateY(${-pose.up}px)}
  .body{position:absolute;inset:0;border-radius:${55 + B}px;
    background:linear-gradient(135deg,#8d9497 0%,#565d61 22%,#9aa1a4 50%,#4c5357 78%,#858c8f 100%);
    box-shadow:0 30px 60px rgba(0,0,0,.5),0 8px 18px rgba(0,0,0,.35)}
  .body::before{content:"";position:absolute;inset:2.6px;border-radius:${55 + B - 2.6}px;background:#020304}
  .screen{position:absolute;left:${B}px;top:${B}px;width:${APP_W}px;height:${APP_H}px;border-radius:55px;overflow:hidden;background:${bar}}
  .app{position:absolute;left:0;top:${BAR}px;width:${APP_W}px;height:${VIEW_H}px;display:block}
  .status{position:absolute;left:0;top:0;width:${APP_W}px;height:${BAR}px;direction:ltr;display:flex;align-items:center;justify-content:space-between;
    padding:17px 30px 0 48px;font:600 17px/1 "Inter",-apple-system,"Helvetica Neue",Arial,sans-serif;letter-spacing:-.2px;color:#fff}
  .island{position:absolute;left:50%;top:11px;width:124px;height:36px;margin-left:-62px;border-radius:18px;background:#000}
  .fade{position:absolute;left:0;right:0;bottom:0;height:300px;background:linear-gradient(180deg,rgba(10,36,42,0) 0%,rgba(10,36,42,.55) 55%,rgba(10,36,42,.92) 100%)}
  </style></head><body>
  <div class="phone"><div class="body"></div><div class="screen">
    <img class="app" src="data:image/png;base64,${img}">
    <div class="status"><span>9:41</span>${STATUS_ICONS}</div><div class="island"></div>
  </div></div>
  <div class="fade"></div>
  </body></html>`;
}

async function capture(browser, L, appLang) {
  const data = build(L);
  const ctx = await browser.newContext({ viewport: { width: APP_W, height: VIEW_H }, deviceScaleFactor: 3, locale: L.locale, colorScheme: "dark" });
  await ctx.addInitScript(({ data, lang }) => {
    if (localStorage.getItem("hesabim:v1:parties")) return;
    localStorage.setItem("hesabim:language", lang);
    localStorage.setItem("hesabim:tanitim", "1");
    localStorage.setItem("hesabim:auth", JSON.stringify({ userId: "demo" }));
    localStorage.setItem("hesabim:plan", JSON.stringify({ plan: "premium", userId: "demo" }));
    for (const [k, v] of Object.entries(data)) localStorage.setItem("hesabim:v1:" + k, JSON.stringify(v));
  }, { data, lang: appLang });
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
  const t = (key) => p.evaluate(async (k) => (await import("/src/lib/i18n.ts")).t(k), key);
  const grab = async (wait = 900) => { await p.waitForTimeout(wait); return (await p.screenshot()).toString("base64"); };
  const home = async () => { await p.goto(base); await p.waitForSelector(".stats-track"); await p.waitForTimeout(900); };
  const byText = (text) => p.locator("button", { hasText: text }).first();

  const shots = {};
  // 1) Ana sayfa
  await home();
  shots[1] = await grab();
  // 3) Ana sayfa, kasa tutarı açık (ilk dokunuş tutarı gösterir)
  await p.locator(`button[aria-label="${await t("Kasa: nakit ve banka")}"]`).click();
  shots[3] = await grab(600);
  // 2) Müşteri sayfası: en yeni işlemler, toplam ve boş tutar girişi
  await home();
  await byText(L.names.c1).click();
  await p.waitForTimeout(700);
  await p.evaluate(() => {
    const el = document.querySelector(".tx-list");
    let n = el;
    while (n && n.scrollHeight <= n.clientHeight + 1) n = n.parentElement;
    if (n) n.scrollTop = 1e6;
  });
  shots[2] = await grab();
  // 4) Ekiplerim
  await p.goto(base + "scripts/store-shots/team.html");
  await p.waitForSelector(".team-row");
  shots[4] = await grab();
  await ctx.close();
  if (errors.length) console.warn(`[${appLang}] sayfa hataları:`, errors);
  return shots;
}

async function main() {
  const wanted = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const langs = wanted.length ? wanted : Object.keys(PACKS);
  const browser = await chromium.launch();
  const card = await (await browser.newContext({ viewport: { width: CARD_W, height: CARD_H }, deviceScaleFactor: 1 })).newPage();
  for (const lang of langs) {
    const pack = PACKS[lang];
    if (!pack) throw new Error(`${lang}: bilinmeyen dil`);
    const L = JSON.parse(fs.readFileSync(path.join(langDir, `${pack}.json`), "utf8"));
    const shots = await capture(browser, L, lang);
    const out = path.join(outRoot, lang);
    fs.mkdirSync(out, { recursive: true });
    for (const n of [1, 2, 3, 4]) {
      // Durum çubuğu rengi ekranın sol üst pikselinden
      const bar = await card.evaluate(async (src) => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement("canvas"); c.width = 8; c.height = 4;
        const g = c.getContext("2d"); g.drawImage(img, 0, 0, 8, 4, 0, 0, 8, 4);
        const d = g.getImageData(2, 1, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`;
      }, `data:image/png;base64,${shots[n]}`);
      await card.setContent(cardPage({ img: shots[n], bar, pose: POSE[n] }), { waitUntil: "load" });
      await card.screenshot({ path: path.join(out, `kart-${n}.png`) });
    }
    console.log(`${lang}: 4 kart (${pack})`);
  }
  // Özet: her dil bir satır, 4 kart yan yana
  const all = fs.readdirSync(outRoot).filter((d) => PACKS[d]).sort((a, b) => Object.keys(PACKS).indexOf(a) - Object.keys(PACKS).indexOf(b));
  const sheet = await (await browser.newContext({ viewport: { width: 4 * 270 + 140, height: 300 }, deviceScaleFactor: 1 })).newPage();
  const rows = all.map((d) => `<div class="r"><b>${d}</b>${[1, 2, 3, 4].map((n) => `<img src="data:image/png;base64,${fs.readFileSync(path.join(outRoot, d, `kart-${n}.png`)).toString("base64")}">`).join("")}</div>`).join("");
  await sheet.setContent(`<body style="margin:0;background:#1a1d21;color:#fff;font:600 22px sans-serif;padding:10px">${rows}<style>.r{display:flex;align-items:center;gap:8px;margin-bottom:8px}.r b{width:44px}img{width:262px;height:281px;border-radius:6px}</style></body>`, { waitUntil: "load" });
  await sheet.screenshot({ path: path.join(outRoot, "_ozet.jpg"), type: "jpeg", quality: 85, fullPage: true });
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
