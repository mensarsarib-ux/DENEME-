// İngilizce App Store ekran görüntüleri (6,9 inç: 1320x2868), Türkçe ve Almanca setle aynı düzen.
// Kullanım: npx vite --port 5199 (ayrı terminalde)  →  node scripts/generate-store-shots.cjs
// Çıktı: store/app-store-en/1-credit-ledger.png … 7-suppliers.png (en fazla 10 kabul edilir; ilk 3 aramada görünür)
const { chromium } = require("playwright");
// Ekran görüntüsünün sol üst pikselinin rengi (durum çubuğu arka planı için), tarayıcı tuvaliyle okunur
let topColor;
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "store", "app-store-en");
const base = "http://localhost:5199/";
fs.mkdirSync(out, { recursive: true });


// İngilizce örnek veri: İngilizce konuşulan pazarlara uygun işletme adları ve açıklamalar (uygulama kodu değişmez; yalnızca görsel çekilirken)
const DE = [
  ["Kaya Kumaş'tan 30 top pamuklu kumaş için fiyat teklifi iste.", "Ask Brown Textiles for a quote on 30 rolls of cotton fabric."],
  ["KDV beyannamesini ayın 26'sından önce muhasebeciye ilet.", "Send the sales tax figures to the accountant before the 20th."],
  ["Ahmet Yılmaz Ticaret", "Miller Trading Co."], ["Ayşe Demir Mobilya", "Taylor Furniture"], ["Mehmet Kaya İnşaat", "Johnson Builders"],
  ["Zeynep Çelik Gıda", "Green Valley Foods"], ["Ali Vural Lojistik", "Swift Logistics"], ["Elif Arslan Tekstil", "Rose Textiles"],
  ["Burak Öztürk Market", "Corner Market"], ["Derya Aydın Kırtasiye", "Parker Office Supply"],
  ["Demir Aksesuar San.", "Iron Hardware Ltd."], ["Kaya Kumaş Toptan", "Brown Textiles"], ["Öz Boya Kimya", "Bright Paints"],
  ["Yıldız Ambalaj", "Star Packaging"], ["Örnek Ticaret A.Ş.", "Sample Trading"], ["Mehmet Yıldız", "James Carter"],
  ["Takım satışı, 30 ve 20 cm", "Set sale, 30 and 20 cm"], ["Takım satışı", "Set sale"],
  ["Aksesuar alımı", "Accessories purchase"], ["Ambalaj malzemesi", "Packaging material"], ["Boya alımı", "Paint purchase"],
  ["Fermuar ve düğme", "Zippers and buttons"], ["Hammadde alımı", "Raw material purchase"], ["Kumaş alımı", "Fabric purchase"],
  ["Kumaş satışı", "Fabric sale"], ["Kumaş siparişi", "Fabric order"], ["Kırtasiye siparişi", "Office supply order"],
  ["Kısmi ödeme", "Partial payment"], ["Malzeme alımı", "Material purchase"], ["Montaj hizmeti", "Assembly service"],
  ["Sipariş ödemesi", "Order payment"], ["Toplu sipariş", "Bulk order"], ["Çek tahsilatı", "Bank transfer received"],
  ["Ürün satışı", "Product sale"], ["Vergi beyannamesi", "Tax return"], ['description: "Ödeme"', 'description: "Payment"'],
];

const W = 440; // mantıksal genişlik; 3x ölçekle 1320
const H = 956; // 3x ölçekle 2868

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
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
  const app = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: "en-US" });
  await app.addInitScript(() => { try { localStorage.setItem("hesabim:language", "en"); } catch {} });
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
  await p.locator('button:has-text("Suppliers")').first().click();
  shots.suppliers = await grab();
  await go();
  await slide(1);
  shots.columns = await grab();
  await slide(2);
  shots.pie = await grab();
  await go();
  await p.locator('button[aria-label*="Cash box"]').click();
  await p.waitForTimeout(400);
  await p.locator('button[aria-label*="Cash box"]').click();
  shots.cash = await grab();
  await go();
  await p.locator('button:has-text("Miller Trading")').first().click();
  shots.entry = await grab();
  await p.locator('button[aria-label="Share"]').first().click();
  await p.waitForTimeout(500);
  await p.locator('button:has-text("Create PDF")').first().click();
  await p.waitForTimeout(800);
  await p.locator('button:has-text("Create PDF")').last().click();
  await p.waitForTimeout(3500);
  shots.pdf = await grab();
  await app.close();

  // 2) Mağaza görselleri: sıra önemli, ilk 3 tanesi aramada görünür
  const list = [
    ["1-credit-ledger.png", "Your credit ledger <em>in your pocket</em>", shots.list],
    ["2-sale-payment.png", "Sales and payments <em>in one tap</em>", shots.entry],
    ["3-statement.png", "Account statements <em>as PDF</em>", shots.pdf],
    ["4-receivables.png", "See who <em>owes you most</em>", shots.pie],
    ["5-cash.png", "Cash and bank <em>on one screen</em>", shots.cash],
    ["6-income-expenses.png", "Income & expenses <em>month by month</em>", shots.columns],
    ["7-suppliers.png", "Supplier debts <em>under control</em>", shots.suppliers],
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
