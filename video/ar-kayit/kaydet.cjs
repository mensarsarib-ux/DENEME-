/**
 * Arapça reklam için uygulama ekran kaydı: müşteri → Paylaş → PDF oluştur → dönem seç → PDF önizleme → Paylaş / Kaydet.
 * Yerel demo modu: sunucuya bağlanmaz, canlı veriye dokunmaz. Tüm isimler ve tutarlar uydurmadır.
 * Örnek veri: data.cjs + ar-SA.json (mağaza görselleri ile aynı).
 *
 * Önce (depo kökünde): npx vite --port 5199
 * Kullanım: node video/ar-kayit/kaydet.cjs
 * Gerekli yazı tipi: fonts-noto-core (Arapça)
 * Çıktı: video/ar-kayit/out/kayit.mp4 (1206x2622, 30 kare/sn), 01-…png … , dokunuslar.json
 */
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");
const { build } = require("./data.cjs");
const L = require("./ar-SA.json");

const OUT = path.join(__dirname, "out");
const BASE = process.env.KAYIT_BASE || "http://localhost:5199/";
const W = 402, H = 874, SCALE = 3;

const TOUCH_CSS = `.pv-touch{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.85);pointer-events:none;z-index:2147483647;animation:pvt .55s ease-out forwards}@keyframes pvt{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.4);opacity:0}}`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, f));
  const data = build(L);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true,
    locale: L.locale, colorScheme: "dark",
  });
  await ctx.addInitScript(({ data, lang }) => {
    if (sessionStorage.getItem("pv-init")) return;
    localStorage.clear();
    localStorage.setItem("hesabim:language", lang);
    localStorage.setItem("hesabim:tanitim", "1");
    localStorage.setItem("hesabim:onboarded", "1");
    localStorage.setItem("hesabim:auth", JSON.stringify({ userId: "demo" }));
    localStorage.setItem("hesabim:plan", JSON.stringify({ plan: "premium", userId: "demo" }));
    for (const [k, v] of Object.entries(data)) localStorage.setItem("hesabim:v1:" + k, JSON.stringify(v));
    sessionStorage.setItem("pv-init", "1");
  }, { data, lang: L.appLang });
  // Web'de sistem paylaşım sayfası yok: iOS benzeri Arapça paylaşım sayfası gösterilir
  await ctx.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = () => new Promise(() => {
      const s = document.createElement("div");
      s.innerHTML = `<div style="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99998"></div>
      <div id="pv-sheet" dir="rtl" style="position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;font-family:system-ui,sans-serif;transform:translateY(110%);transition:transform .35s ease-out">
        <div style="background:#2c2c2e;border-radius:14px;padding:14px 14px 18px;color:#fff">
          <div style="display:flex;gap:10px;align-items:center;padding-bottom:12px;border-bottom:1px solid #3a3a3c">
            <div style="width:40px;height:48px;background:#fff;border-radius:4px;color:#d33;font:700 11px sans-serif;display:flex;align-items:center;justify-content:center">PDF</div>
            <div><div style="font-weight:600;font-size:14px">كشف حساب.pdf</div><div style="color:#98989f;font-size:12px">مستند PDF</div></div></div>
          <div style="display:flex;gap:18px;padding-top:14px;font-size:11px;text-align:center">
            <div id="pv-wa"><div style="width:58px;height:58px;border-radius:14px;background:#25d366;display:flex;align-items:center;justify-content:center"><svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg></div><div style="margin-top:5px">واتساب</div></div>
            <div><div style="width:58px;height:58px;border-radius:14px;background:#34c759"></div><div style="margin-top:5px">الرسائل</div></div>
            <div><div style="width:58px;height:58px;border-radius:14px;background:#0a84ff"></div><div style="margin-top:5px">البريد</div></div>
            <div><div style="width:58px;height:58px;border-radius:14px;background:#636366"></div><div style="margin-top:5px">المزيد</div></div>
          </div></div></div>`;
      document.body.appendChild(s);
      requestAnimationFrame(() => requestAnimationFrame(() => { document.getElementById("pv-sheet").style.transform = "none"; }));
    });
  });
  // Oluşturulan PDF dosyasının kendisi yakalanır (videoda büyütmek için)
  await ctx.addInitScript(() => {
    const orig = URL.createObjectURL;
    URL.createObjectURL = function (b) { if (b && b.type === "application/pdf") window.__pvPdf = b; return orig.call(URL, b); };
  });
  // Sunucu çağrıları boş yanıtla karşılanır (demo)
  await ctx.route("**/rest/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));

  const p = await ctx.newPage();
  // Kayıt: ekran kare kare tam çözünürlükte (1206x2622) yakalanır; Playwright'ın video kaydı ölçeklemediği için
  const FR = path.join(OUT, "kareler");
  fs.mkdirSync(FR, { recursive: true });
  const frames = [];
  const cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", async (f) => {
    const file = path.join(FR, String(frames.length).padStart(5, "0") + ".jpg");
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, ts: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const t0 = Date.now();
  const taps = [];
  const now = () => +((Date.now() - t0) / 1000).toFixed(2);
  const wait = (ms) => p.waitForTimeout(ms);
  const t = (key) => p.evaluate(async (k) => (await import("/src/lib/i18n.ts")).t(k), key);
  const shot = (name) => p.screenshot({ path: path.join(OUT, name + ".png") });
  async function tapAt(step, x, y) {
    await p.evaluate(([x, y, css]) => {
      if (!document.getElementById("pv-touch-css")) { const st = document.createElement("style"); st.id = "pv-touch-css"; st.textContent = css; document.head.appendChild(st); }
      const d = document.createElement("div"); d.className = "pv-touch"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 650);
    }, [x, y, TOUCH_CSS]);
    taps.push({ adim: step, x: Math.round(x), y: Math.round(y), x3: Math.round(x * SCALE), y3: Math.round(y * SCALE), zaman: now() });
    await p.touchscreen.tap(x, y);
  }
  async function tap(step, loc) {
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    // Açılır pencereler kayarken konum değişir: konum iki ölçümde aynı kalana kadar beklenir
    let b = await loc.boundingBox(), prev = null;
    for (let i = 0; i < 40 && b && (!prev || Math.abs(prev.y - b.y) > 0.5 || Math.abs(prev.x - b.x) > 0.5); i++) {
      prev = b; await wait(60); b = await loc.boundingBox();
    }
    if (!b) throw new Error("öğe yok: " + step);
    await tapAt(step, b.x + b.width / 2, b.y + b.height / 2);
  }
  const byText = (text) => p.locator("button", { hasText: text }).first();

  // 1) Ana sayfa
  await p.goto(BASE);
  await p.waitForSelector(".stats-track");
  await wait(400);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: W * SCALE, maxHeight: H * SCALE, everyNthFrame: 1 });
  const tStart = Date.now();
  await wait(1200);
  await shot("01-ana-sayfa");
  await tap("musteri", byText(L.names.c1));
  // 2) Müşteri sayfası: bakiye görünür
  await wait(1100);
  await shot("02-musteri");
  await tap("paylas", p.locator(`button[aria-label="${await t("Paylaş")}"]`).first());
  // 3) Paylaş menüsü
  await wait(1000);
  await shot("03-paylas-menusu");
  await tap("pdf-olustur", byText(await t("PDF oluştur")));
  // 4) Dönem seçimi: "Belirli bir tarihten itibaren", gün tekerleği yavaşça 1'e (bu ayın başı).
  // Böylece PDF'teki yürüyen bakiye hiç eksiye düşmez.
  await wait(1000);
  await tap("donem-secenegi", byText(await t("Belirli bir tarihten itibaren")));
  await wait(900);
  const day = p.locator(".wheel-col.is-day");
  const db = await day.boundingBox();
  const dx = db.x + db.width / 2, dy = db.y + db.height / 2 - 40;
  taps.push({ adim: "gun-tekerlegi-surukle-basla", x: Math.round(dx), y: Math.round(dy), x3: Math.round(dx * SCALE), y3: Math.round(dy * SCALE), zaman: now() });
  // Parmak aşağı kayar, tekerlek 1'e döner (1,6 sn); parmak halkası tekerlekle birlikte görünür
  await p.evaluate(async ([x, y, css]) => {
    if (!document.getElementById("pv-touch-css")) { const st = document.createElement("style"); st.id = "pv-touch-css"; st.textContent = css; document.head.appendChild(st); }
    const el = document.querySelector(".wheel-col.is-day");
    const ring = document.createElement("div");
    ring.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.85);pointer-events:none;z-index:2147483647`;
    document.body.appendChild(ring);
    const start = el.scrollTop, steps = 48, travel = 80;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps, e = 1 - Math.pow(1 - k, 3);
      el.scrollTop = start * (1 - e);
      ring.style.top = y + travel * e + "px";
      await new Promise((r) => setTimeout(r, 33));
    }
    ring.style.transition = "opacity .3s"; ring.style.opacity = "0";
    setTimeout(() => ring.remove(), 350);
  }, [dx, dy, TOUCH_CSS]);
  taps.push({ adim: "gun-tekerlegi-surukle-bitis", x: Math.round(dx), y: Math.round(dy + 80), x3: Math.round(dx * SCALE), y3: Math.round((dy + 80) * SCALE), zaman: now() });
  await wait(1100);
  await shot("04-donem-secimi");
  await tap("pdf-i-olustur", byText(await t("PDF'i oluştur")));
  // 5) PDF önizleme
  await p.waitForSelector(".statement-preview img", { timeout: 20000 });
  await wait(2000);
  await shot("05-pdf-onizleme-ust");
  const pdf64 = await p.evaluate(async () => {
    const b = window.__pvPdf; if (!b) return null;
    const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s);
  });
  if (pdf64) fs.writeFileSync(path.join(OUT, "hesap-ekstresi.pdf"), Buffer.from(pdf64, "base64"));
  else console.warn("PDF dosyası yakalanamadı");
  // PDF sayfasının kendisi (önizleme görseli) ayrı ve yüksek çözünürlüklü kaydedilir
  const src = await p.locator(".statement-preview img").first().getAttribute("src");
  if (src && src.startsWith("data:image/")) fs.writeFileSync(path.join(OUT, "06-pdf-sayfasi.png"), Buffer.from(src.split(",")[1], "base64"));
  // 6) Paylaş / Kaydet → paylaşım sayfası
  await tap("paylas-kaydet", byText(await t("Paylaş / Kaydet")));
  await wait(1500);
  await shot("07-paylasim-sayfasi");
  await wait(600);

  await cdp.send("Page.stopScreencast");
  await wait(300);
  await ctx.close();
  await browser.close();
  // Kareler gerçek zaman damgalarıyla birleştirilir (sabit 30 kare/sn)
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1] ? frames[i + 1].ts : f.ts + 0.5) - f.ts).toFixed(4)}`).join("\n") + `\nfile '${frames[frames.length - 1].file}'\n`;
  const lf = path.join(FR, "liste.txt");
  fs.writeFileSync(lf, list);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lf, "-vf", `scale=${W * SCALE}:${H * SCALE}:flags=lanczos,fps=30`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "14", "-preset", "slow", path.join(OUT, "kayit.mp4")]);
  fs.rmSync(FR, { recursive: true });
  // Dokunuş zamanları videonun başına göre
  for (const d of taps) d.zaman = +(d.zaman - (tStart - t0) / 1000).toFixed(2);
  fs.writeFileSync(path.join(OUT, "dokunuslar.json"), JSON.stringify({ ekran: { w: W, h: H, olcek: SCALE }, not: "zaman: kayıt başlangıcından saniye; x,y: 402x874 noktası; x3,y3: 1206x2622 piksel", dokunuslar: taps }, null, 2));
  console.log("bitti", now(), "sn; sayfa hataları:", errors.length ? errors : "yok");
})().catch((e) => { console.error(e); process.exit(1); });
