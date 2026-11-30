// Almanca App Store ekran görüntüleri (6,9 inç: 1320x2868), Türkçe setle aynı düzen. Uygulamanın kendi örnek (demo) verisi kullanılır; gerçek kişi bilgisi yok.
// Kullanım: npx vite --port 5199 (ayrı terminalde)  →  node scripts/generate-store-shots.cjs
// Çıktı: store/app-store-de/1-anschreiben.png … 7-lieferanten.png (en fazla 10 kabul edilir; ilk 3 aramada görünür)
const { chromium } = require("playwright");
// Ekran görüntüsünün sol üst pikselinin rengi (durum çubuğu arka planı için), tarayıcı tuvaliyle okunur
let topColor;
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "store", "app-store-de");
const base = "http://localhost:5199/";
fs.mkdirSync(out, { recursive: true });


// Almanca örnek veri: Alman pazarına uygun işletme adları ve açıklamalar (uygulama kodu değişmez; yalnızca görsel çekilirken)
const DE = [
  ["Kaya Kumaş'tan 30 top pamuklu kumaş için fiyat teklifi iste.", "Bei Braun Stoffgroßhandel ein Angebot für 30 Ballen Baumwollstoff anfragen."],
  ["KDV beyannamesini ayın 26'sından önce muhasebeciye ilet.", "Umsatzsteuer-Voranmeldung bis zum 10. an den Steuerberater senden."],
  ["Ahmet Yılmaz Ticaret", "Müller Handel GmbH"], ["Ayşe Demir Mobilya", "Schneider Möbel"], ["Mehmet Kaya İnşaat", "Fischer Bau GmbH"],
  ["Zeynep Çelik Gıda", "Weber Feinkost"], ["Ali Vural Lojistik", "Wagner Logistik"], ["Elif Arslan Tekstil", "Becker Textil"],
  ["Burak Öztürk Market", "Hoffmann Getränkemarkt"], ["Derya Aydın Kırtasiye", "Schulz Bürobedarf"],
  ["Demir Aksesuar San.", "Krause Zubehör GmbH"], ["Kaya Kumaş Toptan", "Braun Stoffgroßhandel"], ["Öz Boya Kimya", "Richter Farben"],
  ["Yıldız Ambalaj", "Wolf Verpackung"], ["Örnek Ticaret A.Ş.", "Muster Handel"], ["Mehmet Yıldız", "Jonas Keller"],
  ["Takım satışı, 30 ve 20 cm", "Verkauf Set, 30 und 20 cm"], ["Takım satışı", "Verkauf Set"],
  ["Aksesuar alımı", "Einkauf Zubehör"], ["Ambalaj malzemesi", "Verpackungsmaterial"], ["Boya alımı", "Einkauf Farben"],
  ["Fermuar ve düğme", "Reißverschlüsse und Knöpfe"], ["Hammadde alımı", "Einkauf Rohstoffe"], ["Kumaş alımı", "Einkauf Stoffe"],
  ["Kumaş satışı", "Verkauf Stoffe"], ["Kumaş siparişi", "Stoffbestellung"], ["Kırtasiye siparişi", "Bestellung Bürobedarf"],
  ["Kısmi ödeme", "Teilzahlung"], ["Malzeme alımı", "Materialeinkauf"], ["Montaj hizmeti", "Montageleistung"],
  ["Sipariş ödemesi", "Zahlung Bestellung"], ["Toplu sipariş", "Großbestellung"], ["Çek tahsilatı", "Überweisung erhalten"],
  ["Ürün satışı", "Warenverkauf"], ["Vergi beyannamesi", "Steuererklärung"], ['description: "Ödeme"', 'description: "Zahlung"'],
];

const W = 440; // mantıksal genişlik; 3x ölçekle 1320
const H = 956; // 3x ölçekle 2868

const page = (title, body) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${W}px;height:${H}px;overflow:hidden}
  body{font-family:"Inter","Segoe UI","Helvetica Neue",Arial,sans-serif;color:#f4f8f8;
       background:radial-gradient(120% 70% at 50% 0%,#1d5a5f 0%,#123a3f 45%,#0d1a1f 100%);}
  h1{position:absolute;top:58px;left:28px;right:28px;text-align:center;font-size:37px;line-height:1.12;font-weight:800;letter-spacing:-.5px}
  h1 em{font-style:normal;color:#3DDBB0}
  .phone{position:absolute;left:50%;top:205px;transform:translateX(-50%);width:338px;height:732px;border-radius:54px;
         background:#05080a;padding:11px;box-shadow:0 30px 70px rgba(0,0,0,.55),0 0 0 2px #2b3a40 inset}
  .screen{width:100%;height:100%;border-radius:44px;overflow:hidden;position:relative;background:#11161b}
  .screen img{width:100%;height:calc(100% - 46px);object-fit:cover;object-position:top;display:block}
  .status{height:46px;display:flex;align-items:center;justify-content:space-between;padding:6px 26px 0 34px;font-size:15px;font-weight:700}
  .ic{display:flex;align-items:flex-end;gap:2px}
  .ic i{display:block;width:3px;background:#f4f8f8;border-radius:1px}
  .ic i:nth-child(1){height:4px}.ic i:nth-child(2){height:6px}.ic i:nth-child(3){height:8px}.ic i:nth-child(4){height:10px}
  .ic b{display:block;width:22px;height:11px;margin-left:6px;border:1.5px solid #f4f8f8;border-radius:3px;position:relative}
  .ic b::after{content:"";position:absolute;inset:1.5px 5px 1.5px 1.5px;background:#f4f8f8;border-radius:1px}
  .island{position:absolute;top:22px;left:50%;transform:translateX(-50%);width:92px;height:27px;border-radius:14px;background:#000}
</style></head><body><h1>${title}</h1>${body}</body></html>`;

// Durum çubuğu: adanın uygulama başlığını kapatmaması için ekran içeriği çubuğun altından başlar
const phone = (img, bar) => `<div class="phone"><div class="screen" style="background:${bar}">
  <div class="status"><span>9:41</span><span class="ic"><i></i><i></i><i></i><i></i><b></b></span></div>
  <img src="data:image/png;base64,${img}"></div><div class="island"></div></div>`;

(async () => {
  const b = await chromium.launch();
  // 1) Uygulama ekranlarını demo veriyle al
  const app = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: "de-DE" });
  await app.addInitScript(() => { try { localStorage.setItem("hesabim:language", "de"); } catch {} });
  await app.route("**/src/data/mock.ts*", async (route) => {
    const r = await route.fetch();
    let body = await r.text();
    for (const [a, b] of DE) body = body.split(a).join(b);
    await route.fulfill({ response: r, body });
  });
  const p = await app.newPage();
  const go = async () => {
    await p.goto(base);
    await p.evaluate(() => localStorage.setItem("hesabim:tanitim", "1"));
    await p.reload();
    await p.waitForTimeout(1200);
  };
  const grab = async () => {
    await p.waitForTimeout(900);
    return (await p.screenshot()).toString("base64");
  };
  const slide = async (n) => {
    await p.evaluate((i) => {
      const t = document.querySelector(".stats-track");
      t.scrollLeft = t.clientWidth * i;
    }, n);
  };
  const shots = {};
  await go();
  shots.list = await grab();
  await p.locator('button:has-text("Lieferanten")').first().click();
  shots.suppliers = await grab();
  await go();
  await slide(1);
  shots.columns = await grab();
  await slide(2);
  shots.pie = await grab();
  await go();
  await p.locator('button[aria-label*="Kasse"]').click();
  await p.waitForTimeout(400);
  await p.locator('button[aria-label*="Kasse"]').click();
  shots.cash = await grab();
  await go();
  await p.locator('button:has-text("Müller Handel")').first().click();
  shots.entry = await grab();
  await p.locator('button[aria-label="Teilen"]').first().click();
  await p.waitForTimeout(500);
  await p.locator('button:has-text("PDF erstellen")').first().click();
  await p.waitForTimeout(800);
  await p.locator('button:has-text("PDF erstellen")').last().click();
  await p.waitForTimeout(3500);
  shots.pdf = await grab();
  await app.close();

  // 2) Mağaza görselleri: sıra önemli, ilk 3 tanesi aramada görünür
  const list = [
    ["1-anschreiben.png", "Ihr Anschreibebuch <em>immer dabei</em>", shots.list],
    ["2-verkauf-zahlung.png", "Verkauf und Zahlung <em>mit einem Tipp</em>", shots.entry],
    ["3-kontoauszug.png", "Kontoauszug <em>als PDF</em> teilen", shots.pdf],
    ["4-forderungen.png", "Sehen Sie, wer Ihnen <em>am meisten schuldet</em>", shots.pie],
    ["5-kasse.png", "Bar und Bank <em>auf einen Blick</em>", shots.cash],
    ["6-einnahmen-ausgaben.png", "Ein- und Ausgaben <em>Monat für Monat</em>", shots.columns],
    ["7-lieferanten.png", "Lieferantenschulden <em>im Griff</em>", shots.suppliers],
  ];
  for (const f of fs.readdirSync(out)) if (f.endsWith(".png")) fs.unlinkSync(path.join(out, f));
  const store = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3 });
  const s = await store.newPage();
  topColor = (b64) =>
    s.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 20;
      c.height = 20;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(10, 10, 1, 1).data;
      return `rgb(${d[0]},${d[1]},${d[2]})`;
    }, `data:image/png;base64,${b64}`);
  for (const [file, title, img] of list) {
    await s.setContent(page(title, phone(img, await topColor(img))), { waitUntil: "load" });
    await s.waitForTimeout(300);
    await s.screenshot({ path: path.join(out, file) });
  }
  await b.close();
  console.log("App Store görselleri:", fs.readdirSync(out).join(", "));
})();
