/**
 * Gider sekmesi reklamı için iPhone 16 Pro ölçüsünde (1206×2622) ekran kaydı. Yerel demo modu: sunucuya bağlanmaz.
 * Uygulama 402×781 nokta (güvenli alan içi) olarak 3x çizilir; kareler tam çözünürlükte yakalanır (CDP screencast),
 * sonra birlestir.py üstte 59 pt durum çubuğu (9:41) ve altta 34 pt ev çizgisi payını ekleyip videoyu üretir.
 * Tüm isimler ve tutarlar uydurmadır.
 * Önce: npx vite --port 5198   Kullanım: node video/gider-kayit/kaydet.cjs  ardından  python3 video/gider-kayit/birlestir.py
 */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const OUT = path.join(__dirname, "out");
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
  const browser = await chromium.launch({ args: ["--lang=tr-TR"], env: { ...process.env, LANG: "tr_TR.UTF-8", LANGUAGE: "tr", LC_ALL: "tr_TR.UTF-8" } });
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
  await wait(p, 3000);
  // 2) Gider sekmesi
  await tap(p, p.locator('[aria-label="Yeni sekme ekle"]'), "+ (yeni sekme)");
  await tap(p, p.getByText("Gider sekmesi", { exact: true }), "Gider sekmesi");
  await p.locator("#tab-name").fill("");
  await type(p, "#tab-name", "Giderler", "Sekme adı");
  await tap(p, p.getByText("SEKME OLUŞTUR"), "SEKME OLUŞTUR", 1600);
  // 3) Kira: hazır kalem + sabit gider (aylık, 22.000, banka)
  await tap(p, p.locator(".topbar-actions .icon-btn").nth(1), "+ (yeni gider kalemi)", 1500);
  await tap(p, p.locator(".expense-suggest button", { hasText: /^Kira$/ }), "Hazır kalem: Kira", 1300);
  await tap(p, p.locator(".recur-toggle"), "Sabit gider anahtarı", 1300);
  await tap(p, p.locator(".recur-box .unit-grid button", { hasText: /^Aylık$/ }), "Tekrar: Aylık");
  await type(p, "#recur-amount", "22000", "Tutar");
  await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await wait(p, 600);
  await tap(p, p.locator(".recur-box .unit-grid button", { hasText: "Banka ile ödendi" }), "Banka ile ödendi", 1800);
  await tap(p, p.locator(".header-add"), "EKLE (Kira sabit gider)", 1800);
  // 4) Kira kalemi: sabit gider şeridi ve yazılmış kira
  await tap(p, p.locator(".row-name", { hasText: "Kira" }).first(), "Kira (kalemi aç)", 1500);
  await tap(p, p.locator(".cust-name"), "Başlık (sabit gider şeridi ve yazılan kira görünür)", 2500);
  await tap(p, p.locator("[data-back]").first(), "Geri", 1500);
  // 5) Elektrik: ödenecek, vade 2 gün sonra
  await tap(p, p.locator(".topbar-actions .icon-btn").nth(1), "+ (yeni gider kalemi)", 1500);
  await tap(p, p.locator(".expense-suggest button", { hasText: "Elektrik" }), "Hazır kalem: Elektrik, su, doğalgaz", 1300);
  await tap(p, p.locator(".header-add"), "EKLE (Elektrik kalemi)", 1800);
  await tap(p, p.locator(".row-name", { hasText: "Elektrik" }).first(), "Elektrik (kalemi aç)", 1800);
  await tap(p, p.locator(".entry-tabs [role=tab]", { hasText: /^ÖDENECEK$/ }).first(), "ÖDENECEK sekmesi");
  await key(p, ["3", "4", "5", "0"], "Tutar");
  const due = (() => { const d = new Date(); d.setDate(d.getDate() + 2); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  await tap(p, p.locator('.expense-due input[type="date"]'), "Vade tarihi", 700);
  await p.locator('.expense-due input[type="date"]').fill(due);
  taps.push({ t: +now().toFixed(2), what: `Vade seçildi: ${due}`, x: null, y: null });
  await wait(p, 1200);
  await tap(p, p.locator(".entry-dock .save-btn"), "EKLE (ödenecek 3.450 ₺)", 1800);
  await tap(p, p.locator(".cust-name"), "Başlık (ÖDENECEK satırı ve ÖDE düğmesi)", 1800);
  // 6) Ana ekranda vade hatırlatması
  await tap(p, p.locator("[data-back]").first(), "Geri (ana ekranda 'Ödenecek · vade' satırı)", 3000);
  // 7) ÖDE
  await tap(p, p.locator(".row-name", { hasText: "Elektrik" }).first(), "Elektrik (kalemi aç)", 1800);
  await tap(p, p.locator(".cust-name"), "Başlık (tuş takımı kapanır)", 1300);
  await tap(p, p.locator(".tx-pay").first(), "ÖDE", 1500);
  await tap(p, p.locator(".action-sheet .account-btn", { hasText: "Banka" }), "Banka", 2500);
  // 8) Giderler listesi: bu ayın toplamları
  await tap(p, p.locator("[data-back]").first(), "Geri (Giderler listesi ve bu ayın toplamları)", 3000);
  // 9) Raporlar → Giderler kartı
  await tap(p, p.locator(".topbar-menu").first(), "Menü", 1500);
  await tap(p, p.getByText("Raporlar", { exact: true }).first(), "Raporlar", 2000);
  const card = p.getByText("Satış − alış − gider").first();
  await card.scrollIntoViewIfNeeded();
  taps.push({ t: +now().toFixed(2), what: "Kaydırma: Giderler kartı", x: null, y: null });
  await wait(p, 3500);
  await tap(p, p.locator("[data-back]").first(), "Geri", 1500);
  await p.keyboard.press("Escape").catch(() => {});
  await wait(p, 2500);
  await wait(p, 500);
  const end = now();

  stop = true;
  await loop;
  fs.writeFileSync(path.join(OUT, "frames.json"), JSON.stringify({ end, frames }));
  fs.writeFileSync(path.join(OUT, "taps.json"), JSON.stringify(taps, null, 1));
  console.log("kare:", frames.length, "süre:", end.toFixed(1), "sn, dokunuş:", taps.length);
  await browser.close();
})().catch((e) => { console.error("HATA", e.message.split("\n")[0]); process.exit(1); });
