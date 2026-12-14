/**
 * Arapça "fısıltılı" reklam için uygulama ekran kayıtları (iki parça):
 *   1) satis-tahsilat: ana sayfa (müşteriler ve bakiyeleri) → müşteri → satış gir → tahsilat gir → bakiye anında değişir → ana sayfa
 *   2) ekip: Ekiplerim → çalışan telefonla davet edilir → üyeye dokunulur → "hangi işletmeleri görsün?" anahtarı açılır
 * Yerel demo modu: sunucuya bağlanmaz (sunucu çağrıları örnek veriyle karşılanır). Tüm isimler, numaralar ve tutarlar uydurmadır.
 *
 * Önce (depo kökünde, iki ayrı terminalde):
 *   npx vite --port 5199                                                              (uygulama, yerel demo)
 *   VITE_SUPABASE_URL=https://demo.invalid VITE_SUPABASE_ANON_KEY=demo npx vite --port 5198   (ekip sayfası)
 *   (ekip sayfası sunucu adresi tanımlı değilse açılmaz; çağrılar tarayıcıda yakalanır, dışarı çıkmaz)
 * Kullanım: node video/ar-kayit/kaydet-fisilti.cjs
 * Çıktı: video/ar-kayit/out-fisilti/<parça>.mp4 (1206x2622, 30 kare/sn), <parça>-NN-….png, dokunuslar.json
 */
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");
const { build } = require("./data.cjs");
const L = require("./ar-SA.json");

const OUT = path.join(__dirname, "out-fisilti");
const BASE = process.env.KAYIT_BASE || "http://localhost:5199/";
// Ekip sayfası için sunucu adresi tanımlı ikinci geliştirme sunucusu (uygulama ise adres tanımlıyken giriş ister)
const TEAM_BASE = process.env.KAYIT_EKIP_BASE || "http://localhost:5198/";
const W = 402, H = 874, SCALE = 3;
const TOUCH_CSS = `.pv-touch{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.85);pointer-events:none;z-index:2147483647;animation:pvt .55s ease-out forwards}@keyframes pvt{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.4);opacity:0}}`;

// Ekip örnek verisi (Suudi numaraları, uydurma)
const BIZ = [
  { id: "b1", name: L.business.name },
  { id: "b2", name: "أسواق الريم – فرع العليا" },
  { id: "b3", name: "مستودع الريم" },
];
const MEMBERS = [
  { user_id: "u1", email: "+966552104471" },
  { user_id: "u2", email: "+966503779182" },
];

async function clip(browser, name, run) {
  const ctx = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true,
    locale: L.locale, colorScheme: "dark",
  });
  const data = build(L);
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

  // Sunucu çağrıları: örnek ekip verisi; paylaşım anahtarları gerçekten açılıp kapanır
  const shared = new Set(["u1|b1"]);
  const invites = [];
  await ctx.route("**/auth/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route("**/rest/v1/**", async (route) => {
    const req = route.request();
    const url = req.url();
    const json = (v, status = 200) => route.fulfill({ status, contentType: "application/json", body: v === undefined ? "" : JSON.stringify(v) });
    if (url.includes("/rpc/team_people")) return json(MEMBERS);
    if (url.includes("/rpc/my_sent_invites")) return json(invites);
    if (url.includes("/rpc/invite_member")) {
      const a = JSON.parse(req.postData() || "{}");
      invites.push({ id: "i" + invites.length, phone: a.p, business_id: a.biz, created_at: new Date().toISOString() });
      return json(undefined);
    }
    if (url.includes("/rpc/team_overview")) {
      const rows = BIZ.map((b) => ({ business_id: b.id, business_name: b.name, user_id: "demo", email: "", role: "owner" }));
      for (const k of shared) { const [u, b] = k.split("|"); rows.push({ business_id: b, business_name: BIZ.find((x) => x.id === b).name, user_id: u, email: MEMBERS.find((m) => m.user_id === u).email, role: "member" }); }
      return json(rows);
    }
    if (url.includes("/business_members")) {
      const q = new URL(url).searchParams;
      if (req.method() === "POST") { const a = JSON.parse(req.postData() || "{}"); shared.add(a.user_id + "|" + a.business_id); return json(undefined, 201); }
      if (req.method() === "DELETE") { shared.delete(q.get("user_id").slice(3) + "|" + q.get("business_id").slice(3)); return json(undefined, 204); }
      return json([]);
    }
    return json([]);
  });

  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const FR = path.join(OUT, "kareler-" + name);
  fs.mkdirSync(FR, { recursive: true });
  const frames = [];
  const cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", async (f) => {
    const file = path.join(FR, String(frames.length).padStart(5, "0") + ".jpg");
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, ts: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  let tStart = 0;
  const taps = [];
  const now = () => +((Date.now() - tStart) / 1000).toFixed(2);
  const wait = (ms) => p.waitForTimeout(ms);
  const t = (key) => p.evaluate(async (k) => (await import("/src/lib/i18n.ts")).t(k), key);
  let n = 0;
  const shot = (label) => p.screenshot({ path: path.join(OUT, `${name}-${String(++n).padStart(2, "0")}-${label}.png`) });
  async function tapAt(step, x, y) {
    await p.evaluate(([x, y, css]) => {
      if (!document.getElementById("pv-touch-css")) { const st = document.createElement("style"); st.id = "pv-touch-css"; st.textContent = css; document.head.appendChild(st); }
      const d = document.createElement("div"); d.className = "pv-touch"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 650);
    }, [x, y, TOUCH_CSS]);
    taps.push({ parca: name, adim: step, x: Math.round(x), y: Math.round(y), x3: Math.round(x * SCALE), y3: Math.round(y * SCALE), zaman: now() });
    await p.touchscreen.tap(x, y);
  }
  async function tap(step, loc) {
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    let b = await loc.boundingBox(), prev = null;
    for (let i = 0; i < 40 && b && (!prev || Math.abs(prev.y - b.y) > 0.5 || Math.abs(prev.x - b.x) > 0.5); i++) {
      prev = b; await wait(60); b = await loc.boundingBox();
    }
    if (!b) throw new Error("öğe yok: " + step);
    await tapAt(step, b.x + b.width / 2, b.y + b.height / 2);
  }
  /** İşlem listesini en yeni kayda kaydırır */
  const toLatest = () => p.evaluate(() => {
    const el = document.querySelector(".tx-list");
    let n = el;
    while (n && n.scrollHeight <= n.clientHeight + 1) n = n.parentElement;
    if (n) n.scrollTo({ top: 1e6, behavior: "smooth" });
  });
  const start = async () => {
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: W * SCALE, maxHeight: H * SCALE, everyNthFrame: 1 });
    tStart = Date.now();
  };

  await run({ p, wait, t, shot, tap, start, toLatest });

  await cdp.send("Page.stopScreencast");
  await wait(300);
  await ctx.close();
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1] ? frames[i + 1].ts : f.ts + 0.5) - f.ts).toFixed(4)}`).join("\n") + `\nfile '${frames[frames.length - 1].file}'\n`;
  const lf = path.join(FR, "liste.txt");
  fs.writeFileSync(lf, list);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lf, "-vf", `scale=${W * SCALE}:${H * SCALE}:flags=lanczos,fps=30`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "14", "-preset", "slow", path.join(OUT, name + ".mp4")]);
  fs.rmSync(FR, { recursive: true });
  if (errors.length) console.warn(name, "sayfa hataları:", errors);
  return taps;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, f), { recursive: true });
  const browser = await chromium.launch();
  const taps = [];

  // 1) Satış ve tahsilat: bakiye anında güncellenir
  taps.push(...await clip(browser, "satis-tahsilat", async ({ p, wait, t, shot, tap, start, toLatest }) => {
    await p.goto(BASE);
    await p.waitForSelector(".stats-track");
    await wait(400);
    await start();
    await wait(1500);
    await shot("ana-sayfa");
    await tap("musteri", p.locator("button", { hasText: L.names.c1 }).first());
    await wait(300);
    await toLatest();
    await wait(800);
    await shot("musteri");
    const key = (d) => p.locator(".keypad button").filter({ hasText: new RegExp(`^${d}$`) }).first();
    const typeAmount = async (digits, label) => { for (const d of digits) { await tap(`${label}-tus-${d}`, key(d)); await wait(330); } };
    // Satış (seçili sekme): 1.840
    await tap("sekme-satis", p.locator(".entry-tabs button", { hasText: await t("SATIŞ") }).first());
    await wait(500);
    await typeAmount("1840", "satis");
    await wait(400);
    await shot("satis-tutar");
    await tap("ekle-satis", p.locator("button", { hasText: await t("EKLE") }).first());
    await wait(300);
    await toLatest();
    await wait(1100);
    await shot("satis-eklendi");
    // Tahsilat: 1.000
    await tap("sekme-tahsilat", p.locator(".entry-tabs button", { hasText: await t("TAHSİLAT") }).first());
    await wait(600);
    await typeAmount("1000", "tahsilat");
    await wait(400);
    await shot("tahsilat-tutar");
    await tap("ekle-tahsilat", p.locator("button", { hasText: await t("EKLE") }).first());
    // Tahsilat nereye girdi: kasa
    await wait(900);
    await tap("kasa", p.locator("button", { hasText: L.accounts.cash }).last());
    await wait(300);
    await toLatest();
    await wait(1200);
    await shot("tahsilat-eklendi");
    // Ana sayfaya dönüş: müşterinin yeni bakiyesi listede
    await tap("geri", p.locator("button[data-back]").first());
    await p.waitForSelector(".stats-track");
    await wait(1600);
    await shot("ana-sayfa-son");
  }));

  // 2) Ekip: çalışan davet edilir, hangi işletmeyi göreceği seçilir
  taps.push(...await clip(browser, "ekip", async ({ p, wait, t, shot, tap, start }) => {
    await p.goto(TEAM_BASE + "video/ar-kayit/ekip.html");
    await p.waitForSelector(".team-row");
    await wait(400);
    await start();
    await wait(1300);
    await shot("ekiplerim");
    const input = p.locator("#team-invite-phone");
    await tap("telefon-kutusu", input);
    await wait(400);
    for (const ch of "551234567") { await p.keyboard.type(ch); await wait(120); }
    await wait(500);
    await shot("telefon-yazildi");
    await tap("davet-et", p.locator("button", { hasText: await t("DAVET ET") }).first());
    await wait(1600);
    await shot("davet-edildi");
    await tap("uye", p.locator(".team-row", { hasText: "4471" }).first());
    await p.waitForSelector(".setting-row");
    await wait(1300);
    await shot("uye-erisim");
    await tap("isletme-2-ac", p.locator(".setting-row").nth(1));
    await wait(1600);
    await shot("uye-erisim-acildi");
  }));

  await browser.close();
  fs.writeFileSync(path.join(OUT, "dokunuslar.json"), JSON.stringify({ ekran: { w: W, h: H, olcek: SCALE }, not: "zaman: o parçanın videosunun başından saniye; x,y: 402x874 noktası; x3,y3: 1206x2622 piksel", dokunuslar: taps }, null, 2));
  console.log("bitti");
})().catch((e) => { console.error(e); process.exit(1); });
