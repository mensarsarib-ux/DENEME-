/**
 * Stok reklamı için iPhone 16 Pro ölçüsünde (1206×2622) ekran kaydı. Yerel demo modu: sunucuya bağlanmaz.
 * Uygulama 402×781 nokta (güvenli alan içi) olarak 3x çizilir; kareler tam çözünürlükte yakalanır (CDP screencast),
 * sonra birlestir.py üstte 59 pt durum çubuğu (9:41) ve altta 34 pt ev çizgisi payını ekleyip videoyu üretir.
 * Tüm isimler ve tutarlar uydurmadır.
 * Önce: npx vite --port 5198   Kullanım: node video/stok-kayit/kaydet-native.cjs
 */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const OUT = path.join(__dirname, "out", "native");
const FRAMES = path.join(OUT, "frames");
const URL = "http://localhost:5198/";
const W = 402, H = 781, DPR = 3; // 874 − 59 (durum çubuğu) − 34 (ev çizgisi)
const TOP = 59; // kayıttaki y koordinatları için (nokta)

const musteriler = ["Ayşe Yılmaz", "Bora Konfeksiyon", "Ceylan Butik", "Defne Moda", "Efe Tekstil", "Ferah Perde", "Gül Örme", "Hilal Triko", "Işık Gömlek", "Kartal Denim", "Lale Çeyiz", "Mavi Örgü"];
const tedarikciler = ["Demir Tekstil", "Kuzey İplik", "Güney Boyahane", "Batı Aksesuar"];

function ago(days, h) { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, 15, 0, 0); return d.toISOString(); }
function seed() {
  const parties = [], tx = [];
  let n = 1;
  musteriler.forEach((name, i) => {
    const id = "m" + i; parties.push({ id, name, kind: "customer" });
    const amt = 2500 + ((i * 7919) % 40) * 750;
    tx.push({ id: "t" + n++, customerId: id, type: "SATIŞ", date: ago(3 + (i % 20), 11), description: "Satış", amount: amt });
    if (i % 3 === 0) tx.push({ id: "t" + n++, customerId: id, type: "TAHSİLAT", date: ago(1 + (i % 5), 15), description: "Ödeme", amount: Math.round(amt * 0.4), account: i % 2 ? "bank" : "cash" });
  });
  tedarikciler.forEach((name, i) => {
    const id = "s" + i; parties.push({ id, name, kind: "supplier" });
    tx.push({ id: "t" + n++, customerId: id, type: "ALIŞ", date: ago(4 + i, 10), description: "Mal alımı", amount: 18000 + i * 6500 });
  });
  return { parties, tx };
}

let t0 = null;
const taps = [];
const now = () => (t0 === null ? 0 : (Date.now() - t0) / 1000);
const wait = (p, ms) => p.waitForTimeout(ms);
/** Her dokunuştan önce ~1 sn bekler, dokunur, kaydeder, sonra ~1 sn bekler */
async function tap(p, loc, what, after = 1100) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const b = await loc.boundingBox();
  if (!b) throw new Error("öğe yok: " + what);
  await wait(p, 900);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  taps.push({ t: +now().toFixed(2), what, x: Math.round(x * DPR), y: Math.round((y + TOP) * DPR) });
  await p.touchscreen.tap(x, y);
  await wait(p, after);
}
async function key(p, digits, what) {
  for (const k of digits) await tap(p, p.locator(".keypad button", { hasText: new RegExp(`^${k}$`) }).first(), `${what}: ${k}`, 550);
  await wait(p, 600);
}
async function type(p, sel, text, what) {
  await tap(p, p.locator(sel), what, 500);
  taps.push({ t: +now().toFixed(2), what: `${what}: "${text}" yazılıyor`, x: null, y: null });
  await p.keyboard.type(text, { delay: 140 });
  await wait(p, 900);
}

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  const { parties, tx } = seed();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true, locale: "tr-TR", colorScheme: "dark" });
  await ctx.addInitScript(([pa, t]) => {
    if (sessionStorage.getItem("pv-init")) return;
    localStorage.clear();
    localStorage.setItem("hesabim:language", "tr");
    localStorage.setItem("hesabim:onboarded", "1");
    localStorage.setItem("hesabim:tanitim", "1");
    localStorage.setItem("hesabim:auth", JSON.stringify({ userId: "demo" }));
    localStorage.setItem("hesabim:plan", JSON.stringify({ plan: "premium", userId: "demo" }));
    localStorage.setItem("hesabim:v1:parties", pa);
    localStorage.setItem("hesabim:v1:transactions", t);
    localStorage.setItem("hesabim:v1:stockTabs", "[]");
    localStorage.setItem("hesabim:v1:products", "[]");
    localStorage.setItem("hesabim:v1:stockMoves", "[]");
    sessionStorage.setItem("pv-init", "1");
  }, [JSON.stringify(parties), JSON.stringify(tx)]);
  const p = await ctx.newPage();
  await p.goto(URL, { waitUntil: "networkidle" });
  const skip = p.getByText("Atla", { exact: true });
  if (await skip.count()) await skip.first().click();
  await wait(p, 1500);

  // Kare yakalama: tam çözünürlükte (1206×2343) sürekli ekran görüntüsü (JPEG %95), zaman damgasıyla (~12 kare/sn).
  // Geçişler akıcı görünsün diye CSS animasyonları yarı hızda oynatılır (kayıt "yavaş ve net" istendiği için).
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.5 });
  const frames = [];
  let stop = false;
  const clip = { x: 0, y: 0, width: W, height: H, scale: DPR };
  t0 = Date.now();
  const loop = (async () => {
    while (!stop) {
      const t = (Date.now() - t0) / 1000;
      const r = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true, clip }).catch(() => null);
      if (!r) continue;
      const i = frames.length;
      frames.push({ i, t });
      fs.writeFileSync(path.join(FRAMES, `f${String(i).padStart(5, "0")}.jpg`), Buffer.from(r.data, "base64"));
    }
  })();
  await wait(p, 300);

  // 1) Ana ekran
  await wait(p, 2000);
  // 2) "+" → stok sekmesi
  await tap(p, p.locator('[aria-label="Yeni sekme ekle"]'), "+ (yeni sekme)");
  await tap(p, p.getByText("Stok sekmesi", { exact: true }), "Stok sekmesi");
  await p.locator("#tab-name").fill("");
  await type(p, "#tab-name", "Ürünler", "Sekme adı");
  await tap(p, p.getByText("SEKME OLUŞTUR"), "SEKME OLUŞTUR", 1600);
  // 3) Ürün ekle
  await tap(p, p.locator(".topbar-actions .icon-btn").nth(1), "+ (yeni ürün)", 1500);
  await type(p, "#product-name", "Pamuk İplik", "Ürün adı");
  await tap(p, p.locator(".unit-grid button", { hasText: /^Metre$/ }).first(), "Birim: Metre");
  await type(p, "#product-buy", "85", "Alış fiyatı");
  await type(p, "#product-sell", "140", "Satış fiyatı");
  await type(p, "#product-opening", "120", "Eldeki miktar");
  await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await wait(p, 1000);
  await tap(p, p.locator(".header-add"), "EKLE (ürün kaydedildi)", 1800);
  await tap(p, p.getByText("Pamuk İplik", { exact: true }).last(), "Pamuk İplik (ürünü aç) – stok 120", 2000);
  // 4) ALIŞ 100 ← Demir Tekstil
  await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: /^ALIŞ$/ }).first(), "ALIŞ sekmesi");
  await tap(p, p.locator('.stock-field[aria-label="Miktar"]'), "Miktar alanı", 700);
  await key(p, ["1", "0", "0"], "Miktar");
  await tap(p, p.locator(".stock-party"), "Tedarikçi seç", 1500);
  await tap(p, p.locator(".picker-list").getByText("Demir Tekstil", { exact: true }), "Demir Tekstil");
  await tap(p, p.locator(".entry-dock .save-btn"), "EKLE (alış) – stok 220", 2000);
  // 5) SATIŞ 40 → Ayşe Yılmaz
  await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: /^SATIŞ$/ }).first(), "SATIŞ sekmesi");
  await tap(p, p.locator('.stock-field[aria-label="Miktar"]'), "Miktar alanı", 700);
  await key(p, ["4", "0"], "Miktar");
  await tap(p, p.locator(".stock-party"), "Müşteri seç", 1500);
  await tap(p, p.locator(".picker-list").getByText("Ayşe Yılmaz", { exact: true }), "Ayşe Yılmaz");
  await tap(p, p.locator(".entry-dock .save-btn"), "EKLE (satış) – stok 180", 2000);
  // 6) GİRİŞ 5 (üretim)
  await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: /^GİRİŞ$/ }).first(), "GİRİŞ sekmesi");
  await tap(p, p.locator('.stock-field[aria-label="Miktar"]'), "Miktar alanı", 700);
  await key(p, ["5"], "Miktar");
  await tap(p, p.locator(".stock-reasons button", { hasText: "Üretim" }), "Sebep: Üretim / atölyeden");
  await tap(p, p.locator(".entry-dock .save-btn"), "EKLE (giriş) – stok 185", 2000);
  // 7) ÇIKIŞ 3 (fire)
  await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: /^ÇIKIŞ$/ }).first(), "ÇIKIŞ sekmesi");
  await tap(p, p.locator('.stock-field[aria-label="Miktar"]'), "Miktar alanı", 700);
  await key(p, ["3"], "Miktar");
  await tap(p, p.locator(".stock-reasons button", { hasText: "Fire" }), "Sebep: Fire / hasar");
  await tap(p, p.locator(".entry-dock .save-btn"), "EKLE (çıkış) – stok 182", 1500);
  // 8) Ürün detayı: güncel stok ve hareketler (tuş takımı kapanır)
  await tap(p, p.locator(".cust-name"), "Başlık (tuş takımı kapanır, hareketler görünür)", 2500);
  // 9) Müşterinin hesabı
  await tap(p, p.locator("[data-back]").first(), "Geri", 1500);
  await tap(p, p.getByText("Müşteriler", { exact: true }).first(), "Müşteriler sekmesi", 1300);
  await tap(p, p.locator(".row-name", { hasText: "Ayşe Yılmaz" }).first(), "Ayşe Yılmaz (cari hesap)", 1500);
  await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await tap(p, p.locator(".cust-name"), "Başlık (satış borç olarak görünür)", 2500);
  // 10) Tedarikçinin hesabı
  await tap(p, p.locator("[data-back]").first(), "Geri", 1500);
  await tap(p, p.getByText("Tedarikçiler", { exact: true }).first(), "Tedarikçiler sekmesi", 1300);
  await tap(p, p.locator(".row-name", { hasText: "Demir Tekstil" }).first(), "Demir Tekstil (cari hesap)", 1500);
  await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await tap(p, p.locator(".cust-name"), "Başlık (alış görünür)", 2500);
  await wait(p, 500);
  const end = now();

  stop = true;
  await loop;
  fs.writeFileSync(path.join(OUT, "frames.json"), JSON.stringify({ end, frames }));
  fs.writeFileSync(path.join(OUT, "taps.json"), JSON.stringify(taps, null, 1));
  console.log("kare:", frames.length, "süre:", end.toFixed(1), "sn, dokunuş:", taps.length);
  await browser.close();
})().catch((e) => { console.error("HATA", e.message.split("\n")[0]); process.exit(1); });
