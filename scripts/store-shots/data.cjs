// Mağaza görselleri için örnek (demo) veri. Tek kaynak budur; metinler dil dosyasından (lang/<kod>.json) gelir,
// tutarlar dilin para birimine göre ölçeklenir. Gerçek kişi ya da işletme bilgisi içermez.
// Çıktı: uygulamanın tarayıcıda sakladığı anahtarlar (hesabim:v1:<anahtar>) için hazır değerler.

/** Bugünden `days` gün önce, verilen saatte ISO tarih */
function ago(days, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
/** Bugünden `days` gün sonrası (YYYY-AA-GG), ödenecek giderin vadesi */
function due(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// [cari, tür, kaç gün önce, saat, açıklama anahtarı, tutar (TRY), hesap]
const S = "SATIŞ", A = "ALIŞ", T = "TAHSİLAT", O = "ÖDEME";
const ROWS = [
  // Bu ay
  ["c1", S, 0, 9, "fabricSale", 18400], ["c1", T, 0, 12, "partial", 10000, "cash"],
  ["c3", S, 0, 11, "bulkOrder", 26750], ["s2", A, 0, 10, "accessoryBuy", 6900],
  ["c5", S, 1, 16, "fabricSale", 41200], ["c5", T, 1, 17, "transfer", 25000, "bank"],
  ["c7", S, 2, 9, "productSale", 13300], ["s1", A, 2, 11, "rawBuy", 38500],
  ["c2", S, 3, 14, "liningSale", 9800], ["c2", T, 3, 15, "cashPay", 9800, "cash"],
  ["c8", S, 4, 10, "bulkOrder", 32600], ["s1", O, 4, 13, "transfer", 30000, "bank"],
  ["c4", S, 5, 15, "fabricSale", 15900], ["c6", T, 6, 11, "cheque", 20000, "bank"],
  ["c1", S, 7, 10, "productSale", 22300], ["s3", A, 7, 12, "packagingBuy", 4350],
  ["c3", T, 8, 16, "transfer", 35000, "bank"], ["c7", T, 9, 10, "cashPay", 8000, "cash"],
  ["c6", S, 10, 9, "liningSale", 12450], ["s4", A, 10, 14, "dyeBuy", 11200],
  ["c1", S, 5, 13, "bulkOrder", 64500], ["c5", S, 8, 11, "productSale", 58200], ["c8", S, 9, 15, "fabricSale", 47300], ["c3", S, 6, 10, "fabricSale", 39900],
  ["c5", T, 2, 14, "transfer", 60000, "bank"], ["c3", T, 4, 12, "transfer", 45000, "bank"], ["c8", T, 6, 16, "transfer", 40000, "bank"], ["c4", T, 7, 11, "transfer", 25000, "bank"],
  // Geçen ay
  ["c1", S, 16, 10, "bulkOrder", 54800], ["c1", T, 18, 11, "transfer", 40000, "bank"],
  ["c5", S, 20, 15, "fabricSale", 63500], ["c5", T, 24, 12, "partial", 30000, "bank"],
  ["c3", S, 22, 9, "productSale", 48200], ["c8", S, 25, 16, "fabricSale", 27900],
  ["c8", T, 27, 10, "cashPay", 15000, "cash"], ["c4", S, 28, 13, "bulkOrder", 38100],
  ["c4", T, 30, 11, "transfer", 20000, "bank"], ["c7", S, 31, 9, "liningSale", 19700],
  ["c2", S, 33, 14, "fabricSale", 31200], ["c2", T, 35, 15, "cheque", 25000, "bank"],
  ["s1", A, 19, 9, "rawBuy", 72000], ["s1", O, 26, 13, "transfer", 50000, "bank"],
  ["s2", A, 23, 10, "accessoryBuy", 14800], ["s2", O, 29, 12, "cashPay", 10000, "cash"],
  ["s3", A, 32, 11, "packagingBuy", 8200], ["s4", A, 34, 15, "dyeBuy", 21500], ["s4", O, 36, 10, "transfer", 15000, "bank"],
  // 2 ay önce
  ["c1", S, 48, 10, "fabricSale", 44300], ["c1", T, 52, 11, "transfer", 44300, "bank"],
  ["c5", S, 50, 15, "bulkOrder", 71800], ["c5", T, 58, 12, "transfer", 50000, "bank"],
  ["c3", S, 55, 9, "fabricSale", 36400], ["c3", T, 60, 16, "cashPay", 20000, "cash"],
  ["c6", S, 57, 13, "productSale", 28900], ["c7", S, 62, 9, "bulkOrder", 33600], ["c7", T, 64, 10, "transfer", 25000, "bank"],
  ["c8", S, 53, 14, "liningSale", 17300], ["c2", S, 61, 15, "productSale", 23800], ["c2", T, 63, 11, "cashPay", 15000, "cash"],
  ["s1", A, 49, 9, "rawBuy", 64000], ["s1", O, 56, 13, "transfer", 60000, "bank"],
  ["s2", A, 54, 10, "accessoryBuy", 12300], ["s3", A, 59, 11, "packagingBuy", 6900], ["s3", O, 65, 12, "cashPay", 9000, "cash"],
  // 3 ay önce
  ["c1", S, 78, 10, "bulkOrder", 39600], ["c1", T, 82, 11, "transfer", 30000, "bank"],
  ["c5", S, 80, 15, "fabricSale", 52700], ["c5", T, 88, 12, "transfer", 45000, "bank"],
  ["c4", S, 84, 9, "productSale", 29800], ["c4", T, 90, 16, "cashPay", 20000, "cash"],
  ["c3", S, 86, 13, "liningSale", 21400], ["c8", S, 91, 10, "fabricSale", 34200], ["c8", T, 93, 11, "transfer", 22000, "bank"],
  ["s1", A, 79, 9, "rawBuy", 58000], ["s1", O, 87, 13, "transfer", 45000, "bank"], ["s4", A, 85, 15, "dyeBuy", 17800], ["s4", O, 92, 10, "transfer", 12000, "bank"],
  // 4 ay önce
  ["c1", S, 108, 10, "fabricSale", 33900], ["c1", T, 112, 11, "transfer", 33900, "bank"],
  ["c5", S, 110, 15, "bulkOrder", 47600], ["c5", T, 118, 12, "transfer", 40000, "bank"],
  ["c7", S, 114, 9, "productSale", 26300], ["c7", T, 120, 10, "cashPay", 18000, "cash"],
  ["c6", S, 116, 13, "fabricSale", 24700], ["c6", T, 121, 11, "transfer", 15000, "bank"],
  ["s1", A, 109, 9, "rawBuy", 49000], ["s1", O, 117, 13, "transfer", 40000, "bank"], ["s2", A, 113, 10, "accessoryBuy", 9800], ["s2", O, 119, 12, "cashPay", 9800, "cash"],
  // Geciken alacak dilimleri dolsun diye ödenmemiş eski satışlar
  ["c4", S, 72, 11, "productSale", 12400], ["c6", S, 101, 10, "liningSale", 18600], ["c2", S, 44, 13, "fabricSale", 9300],
  // 5 ay önce
  ["c1", S, 138, 10, "bulkOrder", 29800], ["c1", T, 142, 11, "transfer", 25000, "bank"],
  ["c5", S, 140, 15, "fabricSale", 38400], ["c5", T, 148, 12, "transfer", 30000, "bank"],
  ["c3", S, 144, 9, "productSale", 22900], ["c3", T, 150, 16, "cashPay", 15000, "cash"],
  ["s1", A, 139, 9, "rawBuy", 41000], ["s1", O, 147, 13, "transfer", 35000, "bank"],
];

// Gider kalemleri: [kalem, kaç gün önce, tutar, ödendi mi (hesap) | vade (gün sonra)]
const EXPENSES = [
  ["e1", 3, 28000, { due: 2 }], ["e2", 5, 6450, "bank"], ["e3", 1, 86000, "bank"], ["e4", 2, 4800, "cash"], ["e5", 6, 1950, "bank"],
  ["e4", 9, 3600, "cash"], ["e6", 4, 23400, { due: 6 }], ["e2", 0, 7120, { due: 2 }],
  ["e1", 33, 28000, "bank"], ["e2", 35, 5980, "bank"], ["e3", 31, 84000, "bank"], ["e4", 38, 5200, "cash"], ["e5", 36, 1950, "bank"], ["e6", 40, 21800, "bank"],
  ["e1", 63, 26000, "bank"], ["e2", 65, 5400, "bank"], ["e3", 61, 84000, "bank"], ["e4", 66, 4300, "cash"], ["e5", 67, 1850, "bank"], ["e6", 70, 20900, "bank"],
  ["e1", 93, 26000, "bank"], ["e3", 91, 80000, "bank"], ["e2", 95, 4900, "bank"],
  ["e1", 123, 26000, "bank"], ["e3", 121, 80000, "bank"], ["e2", 125, 5100, "bank"],
];

// Ürünler: [kimlik, ad anahtarı, birim anahtarı, alış, satış, kritik, açılış miktarı]
const ALL_PRODUCTS = [
  ["p1", "linen", "m", 85, 125, 150, 620],
  ["p2", "cotton", "kg", 210, 290, 60, 240],
  ["p3", "gabardine", "roll", 2400, 3150, 4, 14],
  ["p4", "lining", "m", 38, 60, 200, 900],
  ["p5", "zipper", "pcs", 4.5, 7.5, 500, 2400],
  ["p6", "button", "box", 120, 185, 10, 46],
  ["p7", "thread", "pcs", 18, 28, 100, 640],
  ["p8", "elastic", "m", 6, 10, 200, 1200],
];
// Stok hareketleri: [ürün, tür, miktar, kaç gün önce, açıklama anahtarı, cari]
const MOVES = [
  ["p1", "SATIŞ", 140, 0, "fabricSale", "c1"], ["p1", "SATIŞ", 210, 5, "fabricSale", "c4"], ["p1", "ALIŞ", 300, 12, "rawBuy", "s1"], ["p1", "ÇIKIŞ", 6, 3, "damaged"],
  ["p2", "SATIŞ", 95, 1, "fabricSale", "c5"], ["p2", "SATIŞ", 110, 7, "productSale", "c1"], ["p2", "ALIŞ", 80, 10, "rawBuy", "s1"],
  ["p3", "SATIŞ", 6, 2, "bulkOrder", "c3"], ["p3", "SATIŞ", 5, 8, "bulkOrder", "c8"],
  ["p4", "SATIŞ", 320, 3, "liningSale", "c2"], ["p4", "SATIŞ", 280, 10, "liningSale", "c6"], ["p4", "GİRİŞ", 150, 6, "fromWorkshop"],
  ["p5", "SATIŞ", 900, 2, "productSale", "c7"], ["p5", "ALIŞ", 1000, 9, "accessoryBuy", "s2"], ["p5", "SATIŞ", 650, 11, "productSale", "c3"],
  ["p6", "SATIŞ", 18, 4, "productSale", "c8"], ["p6", "SATIŞ", 21, 9, "productSale", "c5"],
  ["p7", "SATIŞ", 120, 3, "productSale", "c4"], ["p8", "SATIŞ", 260, 6, "productSale", "c6"],
];

/**
 * @param L dil dosyası: { names, desc, units, products, expenses, expenseDesc, tabs, accounts, notes, business, owner, money: { code, scale, step } }
 */
function build(L) {
  const { scale = 1, step = 1 } = L.money;
  // Tutar para birimine çevrilir ve yuvarlak bir basamağa oturtulur (ör. $ için 5'in katı)
  const amt = (v) => Math.max(step, Math.round((v * scale) / step) * step);
  const price = (v) => {
    const x = v * scale;
    const s = step >= 100 ? step / 10 : x < 20 ? 0.05 : 1;
    return Math.max(s, Math.round(x / s) * s);
  };
  const need = (group, key) => {
    const v = L[group] && L[group][key];
    if (!v) throw new Error(`Dil dosyasında eksik metin: ${group}.${key}`);
    return v;
  };

  const groups = [
    { id: "customer", name: need("tabs", "customers") },
    { id: "supplier", name: need("tabs", "suppliers") },
    { id: "gexp", name: need("tabs", "expenses"), type: "expense" },
  ];
  const parties = [
    ...["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"].map((id) => ({ id, name: need("names", id), kind: "customer" })),
    ...["s1", "s2", "s3", "s4"].map((id) => ({ id, name: need("names", id), kind: "supplier" })),
    ...["e1", "e2", "e3", "e4", "e5", "e6"].map((id) => ({ id, name: need("expenses", id), kind: "gexp" })),
  ];
  if (L.phone) parties[0].phone = L.phone;
  // Kira sabit giderdir: her ay kendiliğinden ödenecek olarak yazılır (bu ayınki yazılmış durumda)
  const rentDay = due(-3);
  parties.find((x) => x.id === "e1").recurring = { amount: amt(28000), period: "month", start: rentDay, last: rentDay }; // hatırlatma ekranı için (kurgusal numara)

  const transactions = ROWS.map(([party, type, d, h, desc, amount, account], i) => ({
    id: `t${i + 1}`,
    customerId: party,
    type,
    date: ago(d, h, (i * 7) % 60),
    description: need("desc", desc),
    amount: amt(amount),
    ...(account ? { account } : {}),
  }));
  EXPENSES.forEach(([item, d, amount, pay], i) => {
    const id = `x${i + 1}`;
    const base = { customerId: item, date: ago(d, 10 + (i % 6), (i * 11) % 60), description: need("expenseDesc", item), amount: amt(amount) };
    if (typeof pay === "string") {
      transactions.push({ id, type: A, ...base, pair: `${id}p` });
      transactions.push({ id: `${id}p`, type: O, ...base, account: pay, pair: id });
    } else {
      transactions.push({ id, type: A, ...base, due: due(pay.due) });
    }
  });

  const stockTabs = [{ id: "st1", name: need("tabs", "stock") }];
  // Dil dosyası ürüne kendi para biriminde fiyat verebilir (prices: { ad: [alış, satış] }); yoksa TRY fiyatı ölçeklenir
  const own = (name) => (L.prices && L.prices[name]) || null;
  const buyOf = (p) => (own(p[1]) ? own(p[1])[0] : price(p[3]));
  const sellOf = (p) => (own(p[1]) ? own(p[1])[1] : price(p[4]));
  // Satırları uzun yazılarda (CJK) stok listesi ekrana sığsın diye bazı ürünler çıkarılabilir (stockSkip: ["elastic"])
  const skip = new Set(L.stockSkip || []);
  const PRODUCTS = ALL_PRODUCTS.filter((p) => !skip.has(p[1]));
  const products = PRODUCTS.map((p) => ({
    id: p[0], tabId: "st1", name: need("products", p[1]), unit: need("units", p[2]), buyPrice: buyOf(p), sellPrice: sellOf(p), critical: p[5],
  }));
  const stockMoves = PRODUCTS.map((p, i) => ({
    id: `m0${i}`, productId: p[0], kind: "DEVİR", qty: p[6], price: buyOf(p), date: ago(45, 9), description: need("desc", "opening"),
  }));
  MOVES.forEach(([pid, kind, qty, d, desc, party], i) => {
    const p = PRODUCTS.find((x) => x[0] === pid);
    if (!p) return;
    const unit = kind === "SATIŞ" ? sellOf(p) : kind === "ALIŞ" ? buyOf(p) : undefined;
    stockMoves.push({
      id: `m${i + 1}`, productId: pid, kind, qty, ...(unit ? { price: unit } : {}), date: ago(d, 9 + (i % 8), (i * 13) % 60),
      description: need("desc", desc), ...(party ? { partyId: party } : {}), ...(kind === "ÇIKIŞ" ? { reason: "fire" } : {}), ...(kind === "GİRİŞ" ? { reason: "uretim" } : {}),
    });
  });

  return {
    groups, parties, transactions, stockTabs, products, stockMoves,
    accounts: [
      { id: "cash", name: need("accounts", "cash"), opening: amt(85000) },
      { id: "bank", name: need("accounts", "bank"), opening: amt(520000) },
    ],
    profile: { name: need("business", "name"), owner: need("business", "owner"), phone: "", email: "", address: "", taxNo: "" },
    notes: (L.notes || []).map((n, i) => ({ id: `n${i + 1}`, title: n.title, text: n.text, pinned: i === 0, updated: ago(i + 1, 9, 30) })),
    readIds: [],
    settings: { currency: L.money.code, textSize: "small", listSort: "balance-desc", haptics: true, notifyReceivable: false, receivableLimit: 1e12, notifyPayable: false, payableLimit: 1e12, notifyLowCash: false, lowCashLimit: 0, supportEmail: "" },
  };
}

module.exports = { build };
