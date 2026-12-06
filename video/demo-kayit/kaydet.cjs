/**
 * Reklam için uygulama ekran kaydı (9:16). Yerel demo modu: sunucuya bağlanmaz, canlı veriye dokunmaz.
 * Tüm isimler ve tutarlar uydurmadır.
 * Önce: npx vite --port 5198   Kullanım: node video/demo-kayit/kaydet.cjs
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

  // 1) Müşteriler listesi aşağı kaydırılır
  await p.mouse.move(W / 2, H * 0.7);
  await smoothScroll(p, 1800, 60, 3200); await wait(p, 500);
  await shot(p, "2-kaydir");
  await smoothScroll(p, -1800, 30, 1200); await wait(p, 500);
  mark("müşteri listesi");

  // 2) Tedarikçiler
  await tap(p, p.getByText("Tedarikçiler", { exact: true }).first()); await wait(p, 1500);
  await shot(p, "3-tedarikci"); mark("tedarikçiler");
  await tap(p, p.getByText("Müşteriler", { exact: true }).first()); await wait(p, 900);

  // 3) Artı düğmesi -> yeni müşteri
  const add = p.locator('[aria-label="Müşteri ekle"], .fab, [aria-label*="ekle"]').first();
  await tap(p, add); await wait(p, 1000); await shot(p, "4-arti"); mark("artı");
  const nm = p.locator("#customer-name");
  if (await nm.count() === 0) { const opt = p.getByText(/Müşteri/).last(); await tap(p, opt); await wait(p, 900); }
  await tap(p, p.locator("#customer-name")); await p.keyboard.type("Yıldız Kumaş Butik", { delay: 80 }); await wait(p, 500);
  await shot(p, "5-ad");
  await tap(p, p.locator(".header-add")); await wait(p, 1400); mark("müşteri eklendi"); await shot(p, "6-cari");

  // 4) Satış kaydı
  const cust = p.getByText("Yıldız Kumaş Butik", { exact: true });
  if (!(await p.locator(".amount-field").count())) { await tap(p, cust.last()); await wait(p, 1200); }
  await tap(p, p.locator(".amount-field")); await wait(p, 600);
  for (const k of ["1", "2", "5", "0", "0"]) { await tap(p, p.locator(".keypad button", { hasText: new RegExp(`^${k}$`) }).first()); await wait(p, 300); }
  const desc = p.locator('textarea[aria-label="Açıklama"]');
  await tap(p, desc); await p.keyboard.type("40 metre keten kumaş", { delay: 60 }); await wait(p, 400);
  await tap(p, p.locator(".save-btn")); await wait(p, 1600); mark("satış"); await shot(p, "7-satis");
  await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur()); await wait(p, 900);
  await shot(p, "8-detay"); mark("detay");

  // 5) Paylaş -> PDF
  await tap(p, p.locator('[aria-label="Paylaş"]').first()); await wait(p, 1000); await shot(p, "9-paylas");
  const pdfBtn = p.getByText("PDF'i oluştur");
  if (await pdfBtn.count()) { await tap(p, pdfBtn.first()); }
  else { const pdfOpt = p.getByText(/PDF|Ekstre/).first(); await tap(p, pdfOpt); await wait(p, 900); if (await pdfBtn.count()) await tap(p, pdfBtn.first()); }
  await p.getByText("Paylaş / Kaydet").waitFor({ timeout: 15000 }); await wait(p, 1800); mark("pdf"); await shot(p, "10-pdf");

  // 6) WhatsApp paylaşım penceresi
  await tap(p, p.getByText("Paylaş / Kaydet").first()); await wait(p, 1200);
  await tap(p, p.locator("#pv-wa")); await wait(p, 1500); mark("whatsapp"); await shot(p, "11-wa");

  const v = p.video(); await ctx.close(); await browser.close();
  const dest = path.join(OUT, "ham.webm"); fs.renameSync(await v.path(), dest); console.log("kayıt:", dest);
})().catch((e) => { console.error("HATA", e.message.split("\n")[0]); process.exit(1); });
