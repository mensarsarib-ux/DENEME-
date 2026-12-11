/**
 * Reklam için uygulama ekran kaydı (9:16). Yerel demo modu: sunucuya bağlanmaz, canlı veriye dokunmaz.
 * Tüm isimler ve tutarlar uydurmadır.
 * Önce: npx vite --port 5198   Kullanım: node video/stok-kayit/kaydet.cjs  (SHOTS=1 ile adım görüntüleri)
 */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const OUT = path.join(__dirname, "out");
const URL = "http://localhost:5198/";
const W = 405, H = 720; // 9:16, 2x -> 810x1440; video 1080x1920'ye ölçeklenir

const musteriler = ["Akın Tekstil","Bora Konfeksiyon","Ceylan Butik","Defne Moda","Efe Kumaşçılık","Ferah Perde","Gül Örme","Hilal Triko","Işık Gömlek","İnci Abiye","Kartal Denim","Lale Çeyiz","Mavi Örgü","Nehir Tül","Okyanus Spor Giyim","Papatya Bebe","Rüzgar Eşofman","Serin Keten","Toprak İş Elbisesi","Umut Çorap","Vadi Ev Tekstili","Yaprak Nevresim","Zümrüt Dantel","Arı Düğme","Bulut Fermuar","Çınar Astar","Damla Etiket","Ekin Pamuk","Fidan Kadife","Güneş Şal","Hazal Eşarp","Irmak Havlu"];
const tedarikciler = ["Kuzey İplik","Güney Boyahane","Doğu Kumaş Toptan","Batı Aksesuar"];

function ago(days, h) { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, 15, 0, 0); return d.toISOString(); }
function seed() {
  const parties = [], tx = [];
  let n = 1;
  musteriler.forEach((name, i) => {
    const id = "m" + i; parties.push({ id, name, kind: "customer" });
    const amt = 2500 + ((i * 7919) % 40) * 750;
    tx.push({ id: "t" + n++, customerId: id, type: "SATIŞ", date: ago(3 + (i % 20), 11), description: "Kumaş satışı", amount: amt });
    if (i % 3 === 0) tx.push({ id: "t" + n++, customerId: id, type: "TAHSİLAT", date: ago(1 + (i % 5), 15), description: "Ödeme", amount: Math.round(amt * 0.4), account: i % 2 ? "bank" : "cash" });
  });
  tedarikciler.forEach((name, i) => {
    const id = "s" + i; parties.push({ id, name, kind: "supplier" });
    tx.push({ id: "t" + n++, customerId: id, type: "ALIŞ", date: ago(4 + i, 10), description: "Mal alımı", amount: 18000 + i * 6500 });
  });
  return { parties, tx };
}

const TOUCH_CSS = `.pv-touch{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.85);pointer-events:none;z-index:99999;animation:pvt .5s ease-out forwards}@keyframes pvt{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.4);opacity:0}}`;
async function tapAt(p, x, y) {
  await p.evaluate(([x, y]) => { const d = document.createElement("div"); d.className = "pv-touch"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 600); }, [x, y]);
  await p.touchscreen.tap(x, y);
}
async function tap(p, loc) { await loc.scrollIntoViewIfNeeded().catch(() => {}); const b = await loc.boundingBox(); if (!b) throw new Error("öğe yok"); await tapAt(p, b.x + b.width / 2, b.y + b.height / 2); }
const wait = (p, ms) => p.waitForTimeout(ms);
async function smoothScroll(p, dy, steps = 40, ms = 2200) {
  for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, dy / steps); await p.waitForTimeout(ms / steps); }
}
async function shot(p, name) { if (process.env.SHOTS) await p.screenshot({ path: path.join(OUT, name + ".png") }); }


async function yeniKayit(p, ad) {
  await tap(p, p.locator('.topbar-actions .icon-btn').nth(1)); await wait(p, 1100);
  await tap(p, p.locator("#customer-name")); await wait(p, 300);
  await p.keyboard.type(ad, { delay: 95 }); await wait(p, 900);
  await tap(p, p.locator(".header-add")); await wait(p, 1700);
  await tap(p, p.getByText(ad, { exact: true }).last()); await wait(p, 1400);
}
async function tutar(p, rakamlar) {
  await tap(p, p.locator(".amount-field")); await wait(p, 600);
  for (const k of rakamlar) { await tap(p, p.locator(".keypad button", { hasText: new RegExp(`^${k}$`) }).first()); await wait(p, 330); }
  await wait(p, 300);
}
async function aciklama(p, metin) {
  await tap(p, p.locator('textarea[aria-label="Açıklama"]')); await wait(p, 300);
  await p.keyboard.type(metin, { delay: 70 }); await wait(p, 500);
}
async function tur(p, ad) { await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: new RegExp(`^${ad}$`) }).first()); await wait(p, 700); }
async function kapatKlavye(p) { await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); await wait(p, 800); }


async function sec(p, rx) { await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: rx }).first()); await wait(p, 900); }
async function tus(p, rakamlar) {
  for (const k of rakamlar) { await tap(p, p.locator(".keypad button", { hasText: new RegExp(`^${k}$`) }).first()); await wait(p, 300); }
  await wait(p, 300);
}
async function miktar(p, r) { await tap(p, p.locator('.stock-field[aria-label="Miktar"]')); await wait(p, 600); await tus(p, r); }
async function fiyat(p, r) {
  await tap(p, p.locator('.stock-field[aria-label="Birim fiyat"]')); await wait(p, 500);
  // önerilen fiyat silinir, yenisi yazılır
  const sil = p.locator(".keypad button[aria-label='Sil'], .keypad .key-del, .keypad .key-fn").last();
  for (let i = 0; i < 6; i++) { if (await sil.count()) await sil.click().catch(() => {}); }
  await tus(p, r);
}
async function ekle(p) { await tap(p, p.locator(".entry-dock .save-btn")); await wait(p, 1500); }
async function geri(p) { await tap(p, p.locator("[data-back]").first()); await wait(p, 1500); }
async function yaz(p, sel, metin, d = 90) { await tap(p, p.locator(sel)); await wait(p, 250); await p.keyboard.type(metin, { delay: d }); await wait(p, 500); }

async function senaryo(p, mark) {
  // 1) Stok sekmesi oluştur
  const arti = p.locator('[aria-label="Yeni sekme ekle"]');
  await arti.scrollIntoViewIfNeeded(); await wait(p, 600);
  await tap(p, arti); await wait(p, 1100); await shot(p, "01-ne-eklemek");
  await tap(p, p.getByText("Stok sekmesi", { exact: true })); await wait(p, 900);
  await p.locator("#tab-name").fill(""); await p.keyboard.type("Kumaşlar", { delay: 110 }); await wait(p, 700); await shot(p, "02-sekme-adi");
  await tap(p, p.getByText("SEKME OLUŞTUR")); await wait(p, 1600); mark("stok sekmesi"); await shot(p, "03-sekme");

  // 2) Ürün ekle (başlangıç stoku ile)
  await tap(p, p.locator('.topbar-actions .icon-btn').nth(1)); await wait(p, 1200); await shot(p, "04-yeni-urun");
  await yaz(p, "#product-name", "Keten Kumaş");
  await tap(p, p.locator(".unit-grid button", { hasText: /^(Metre|m)$/ }).first()).catch(() => {}); await wait(p, 600);
  await yaz(p, "#product-buy", "85"); await yaz(p, "#product-sell", "140");
  await yaz(p, "#product-opening", "120"); await yaz(p, "#product-critical", "30");
  await kapatKlavye(p); await shot(p, "05-urun-form");
  await tap(p, p.locator(".header-add")); await wait(p, 1700); mark("ürün eklendi"); await shot(p, "06-urun-liste");

  // 3) Ürünü aç
  await tap(p, p.getByText("Keten Kumaş", { exact: true }).last()); await wait(p, 1500); await shot(p, "07-urun-sayfa");

  // 4) ALIŞ: tedarikçiden 100 m
  await sec(p, /^ALIŞ$/);
  await miktar(p, ["1", "0", "0"]);
  await tap(p, p.locator(".stock-party")); await wait(p, 1100); await shot(p, "08-tedarikci-sec");
  await tap(p, p.locator(".picker-list").getByText("Doğu Kumaş Toptan", { exact: true })); await wait(p, 900);
  await shot(p, "09-alis-hazir");
  await ekle(p); mark("alış"); await shot(p, "10-alis");

  // 5) SATIŞ: müşteriye 40 m
  await sec(p, /^SATIŞ$/);
  await miktar(p, ["4", "0"]);
  await tap(p, p.locator(".stock-party")); await wait(p, 1100); await shot(p, "11-musteri-sec");
  await tap(p, p.locator(".picker-list").getByText("Ceylan Butik", { exact: true })); await wait(p, 900);
  await shot(p, "12-satis-hazir");
  await ekle(p); mark("satış"); await shot(p, "13-satis");

  // 6) GİRİŞ: müşteri iadesi 5 m
  await sec(p, /^GİRİŞ$/);
  await miktar(p, ["5"]);
  await tap(p, p.locator(".stock-reasons button", { hasText: "Müşteri iadesi" })); await wait(p, 700); await shot(p, "14-giris-hazir");
  await ekle(p); mark("giriş"); await shot(p, "15-giris");

  // 7) ÇIKIŞ: fire 3 m
  await sec(p, /^ÇIKIŞ$/);
  await miktar(p, ["3"]);
  await tap(p, p.locator(".stock-reasons button", { hasText: "Fire" })); await wait(p, 700); await shot(p, "16-cikis-hazir");
  await ekle(p); mark("çıkış"); await shot(p, "17-cikis");
  await kapatKlavye(p); await wait(p, 1500); await shot(p, "18-gecmis");

  // 8) Müşterinin hesabında satış, tedarikçinin hesabında alış
  await geri(p); await shot(p, "19-liste");
  await tap(p, p.getByText("Müşteriler", { exact: true }).first()); await wait(p, 1200);
  await tap(p, p.locator(".row-name", { hasText: "Ceylan Butik" }).first()); await wait(p, 1800); await kapatKlavye(p); mark("müşteri hesabı"); await wait(p, 1200); await shot(p, "20-musteri");
  await geri(p);
  await tap(p, p.getByText("Tedarikçiler", { exact: true }).first()); await wait(p, 1200);
  await tap(p, p.locator(".row-name", { hasText: "Doğu Kumaş Toptan" }).first()); await wait(p, 1800); await kapatKlavye(p); mark("tedarikçi hesabı"); await wait(p, 1200); await shot(p, "21-tedarikci");
  await wait(p, 1200);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { parties, tx } = seed();
  const browser = await chromium.launch();
  const opts = { viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "tr-TR", colorScheme: "dark" };
  const ctx = await browser.newContext({ ...opts, recordVideo: { dir: OUT, size: { width: W * 2, height: H * 2 } } });
  await ctx.addInitScript(([pa, t]) => {
    if (sessionStorage.getItem("pv-init")) return;
    localStorage.clear();
    localStorage.setItem("hesabim:language", "tr");
    localStorage.setItem("hesabim:onboarded", "1");
    localStorage.setItem("hesabim:auth", JSON.stringify({ userId: "demo" }));
    localStorage.setItem("hesabim:plan", JSON.stringify({ plan: "premium", userId: "demo" }));
    localStorage.setItem("hesabim:v1:parties", pa);
    localStorage.setItem("hesabim:v1:transactions", t);
    localStorage.setItem("hesabim:v1:stockTabs", "[]");
    localStorage.setItem("hesabim:v1:products", "[]");
    localStorage.setItem("hesabim:v1:stockMoves", "[]");
    sessionStorage.setItem("pv-init", "1");
  }, [JSON.stringify(parties), JSON.stringify(tx)]);
  // Web'de sistem paylaşım penceresi yok: navigator.share yerine iOS benzeri paylaşım sayfası gösterilir
  await ctx.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = () => new Promise(() => {
      const s = document.createElement("div");
      s.innerHTML = `<div style="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99998"></div>
      <div id="pv-sheet" style="position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;font-family:-apple-system,system-ui,sans-serif;transform:translateY(110%);transition:transform .35s ease-out">
        <div style="background:#2c2c2e;border-radius:14px;padding:14px 14px 18px;color:#fff">
          <div style="display:flex;gap:10px;align-items:center;padding-bottom:12px;border-bottom:1px solid #3a3a3c">
            <div style="width:40px;height:48px;background:#fff;border-radius:4px;color:#d33;font:700 11px sans-serif;display:flex;align-items:center;justify-content:center">PDF</div>
            <div><div style="font-weight:600;font-size:14px">Cari hesap ekstresi.pdf</div><div style="color:#98989f;font-size:12px">PDF Belgesi</div></div></div>
          <div style="display:flex;gap:18px;padding-top:14px;font-size:11px;text-align:center">
            <div id="pv-wa"><div style="width:58px;height:58px;border-radius:14px;background:#25d366;display:flex;align-items:center;justify-content:center"><svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg></div><div style="margin-top:5px">WhatsApp</div></div>
            <div><div style="width:58px;height:58px;border-radius:14px;background:#34c759"></div><div style="margin-top:5px">Mesajlar</div></div>
            <div><div style="width:58px;height:58px;border-radius:14px;background:#0a84ff"></div><div style="margin-top:5px">Mail</div></div>
            <div><div style="width:58px;height:58px;border-radius:14px;background:#636366"></div><div style="margin-top:5px">Diğer</div></div>
          </div></div></div>`;
      document.body.appendChild(s);
      requestAnimationFrame(() => requestAnimationFrame(() => { document.getElementById("pv-sheet").style.transform = "none"; }));
    });
  });
  const p = await ctx.newPage();
  const t0 = Date.now();
  const mark = (s) => console.log(((Date.now() - t0) / 1000).toFixed(1) + "s " + s);
  await p.goto(URL, { waitUntil: "networkidle" });
  await p.addStyleTag({ content: TOUCH_CSS });
  const skip = p.getByText("Atla"); if (await skip.count()) await skip.first().click();
  await wait(p, 1200); mark("ana ekran"); await shot(p, "1-ana");

  await wait(p, 600);
  await senaryo(p, mark);

  const v = p.video(); await ctx.close(); await browser.close();
  const dest = path.join(OUT, "ham-stok.webm"); fs.renameSync(await v.path(), dest); console.log("kayıt:", dest);
})().catch((e) => { console.error("HATA", e.message.split("\n")[0]); process.exit(1); });
