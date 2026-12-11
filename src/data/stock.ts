/**
 * Stok: ürün kartları ve stok hareketleri.
 *
 * Tasarım notları
 * - Stok verisi işletme verisinde üç ayrı listede tutulur: stockTabs (stok sekmeleri), products (ürünler),
 *   stockMoves (hareketler). Eski sürümler bu listeleri tanımaz; sunucudaki koruma kuralı, eski sürümden gelen
 *   ve bu listeleri içermeyen bir kaydın stok verisini silmesini engeller.
 * - Mevcut miktar saklanmaz; hareketlerin toplamıdır. İki telefon aynı anda hareket girse de ikisi korunur.
 * - Para tarafı cari hesaplardaki normal işlemlerle tutulur: müşteriye stok satışı bir SATIŞ, tedarikçiden
 *   stok alışı bir ALIŞ işlemi yazar (işlemde stockMoveId, harekette txId). Böylece bakiye, ekstre, rapor ve
 *   kasa hesapları değişmeden doğru kalır.
 */
import { locale, t } from "../lib/i18n";
import type { AccountId } from "./mock";

/** Birimler: en çok kullanılanlar önce. Kısa ad listede, uzun ad seçimde görünür. */
export const UNITS = [
  { id: "adet", short: "adet", label: "Adet" },
  { id: "m", short: "m", label: "Metre" },
  { id: "top", short: "top", label: "Top" },
  { id: "kg", short: "kg", label: "Kilogram" },
  { id: "lt", short: "lt", label: "Litre" },
  { id: "paket", short: "paket", label: "Paket" },
  { id: "koli", short: "koli", label: "Koli" },
  { id: "kutu", short: "kutu", label: "Kutu" },
  { id: "m2", short: "m²", label: "Metrekare" },
  { id: "m3", short: "m³", label: "Metreküp" },
  { id: "rulo", short: "rulo", label: "Rulo" },
  { id: "g", short: "g", label: "Gram" },
  { id: "ton", short: "ton", label: "Ton" },
  { id: "cm", short: "cm", label: "Santimetre" },
  { id: "duzine", short: "düzine", label: "Düzine" },
  { id: "cift", short: "çift", label: "Çift" },
  { id: "takim", short: "takım", label: "Takım" },
  { id: "set", short: "set", label: "Set" },
  { id: "cuval", short: "çuval", label: "Çuval" },
  { id: "bidon", short: "bidon", label: "Bidon" },
] as const;

export type UnitId = (typeof UNITS)[number]["id"];

export function unitShort(id: string): string {
  const s = UNITS.find((u) => u.id === id)?.short ?? id;
  return t(s);
}

/** Stok sekmesi (Müşteriler ve Tedarikçiler'in yanında görünür) */
export interface StockTab {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  /** Hangi stok sekmesinde */
  tabId: string;
  name: string;
  unit: string;
  /** Varsayılan alış ve satış birim fiyatı (girişte önerilir) */
  buyPrice?: number;
  sellPrice?: number;
  /** Bu miktarın altına düşünce listede uyarı */
  critical?: number;
  note?: string;
}

/**
 * Hareket türleri. Ekranda girilebilenler ENTRY_KINDS sırasıyla gösterilir:
 * SATIŞ ve ALIŞ müşteri/tedarikçi hesabına yazılır; GİRİŞ, ÇIKIŞ ve BAŞLANGIÇ (DEVİR) yalnızca miktarı değiştirir,
 * müşteriyle ve kasayla bağlantısı yoktur. SAYIM ve FİRE eski kayıtlar içindir (görünür ve düzenlenebilir, yeni girilmez).
 */
export const STOCK_KINDS = ["SATIŞ", "ALIŞ", "GİRİŞ", "ÇIKIŞ", "DEVİR", "SAYIM", "FİRE"] as const;
export type StockKind = (typeof STOCK_KINDS)[number];
export const ENTRY_KINDS: StockKind[] = ["SATIŞ", "ALIŞ", "GİRİŞ", "ÇIKIŞ", "DEVİR"];

export interface StockMove {
  id: string;
  productId: string;
  kind: StockKind;
  /** Her zaman pozitif; yön türden (SAYIM'da dir alanından) gelir */
  qty: number;
  /** Sayım farkında fazla (+) ya da eksik (−) */
  dir?: 1 | -1;
  /** Birim fiyat (satışta satış, alışta ve devirde maliyet fiyatı) */
  price?: number;
  /** ISO tarih-saat */
  date: string;
  description: string;
  /** Satışta müşteri, alışta tedarikçi (cari hesaba işlendiyse) */
  partyId?: string;
  /** Cari hesaba yazılan işlemin kimliği */
  txId?: string;
  /** Peşin satışta paranın girdiği kasa hesabı (nakit, banka…) */
  account?: AccountId;
  /** Peşin satışta kasaya yazılan tahsilat işleminin kimliği */
  payTxId?: string;
  /** Giriş ve çıkışta sebep (STOCK_REASONS kimliği) */
  reason?: string;
  /**
   * Sayımda sayılan miktar. Varsa stok o andan itibaren bu miktara eşitlenir (fark değil, sonuç saklanır):
   * iki telefon aynı sayımı girse ya da başka telefonda henüz gelmemiş bir satış olsa da sonuç doğru kalır.
   * Eski sürümler bu alanı tanımaz; onlar için dir/qty farkı da yazılır.
   */
  count?: number;
}

/**
 * Parasız giriş ve çıkışın sebepleri (profesyonel stok programlarında olduğu gibi her düzeltme bir sebeple kaydedilir).
 * Satın alma ALIŞ, satış SATIŞ ile girilir; buradaki sebepler para hareketi olmayan durumlar içindir.
 */
export const STOCK_REASONS: Partial<Record<StockKind, { id: string; label: string }[]>> = {
  GİRİŞ: [
    { id: "uretim", label: "Üretim / atölyeden" },
    { id: "iade", label: "Müşteri iadesi" },
    { id: "numune", label: "Numune" },
    { id: "diger", label: "Diğer" },
  ],
  ÇIKIŞ: [
    { id: "fire", label: "Fire / hasar" },
    { id: "fason", label: "Atölyeye / fasona" },
    { id: "kullanim", label: "Kendi kullanım" },
    { id: "numune", label: "Numune" },
    { id: "diger", label: "Diğer" },
  ],
};

export function reasonLabel(kind: StockKind, id?: string): string {
  if (!id) return "";
  return STOCK_REASONS[kind]?.find((r) => r.id === id)?.label ?? "";
}

/** Her türün ne zaman kullanılacağını anlatan tek satır (yanlış türle çift kayıt olmasın) */
export const KIND_HINT: Record<StockKind, string> = {
  SATIŞ: "Müşteriye satış: stok azalır, tutar müşterinin hesabına ya da kasaya yazılır.",
  ALIŞ: "Tedarikçiden satın alma: stok artar, tutar tedarikçinin hesabına yazılır.",
  GİRİŞ: "Üretim, numune ya da müşteri iadesi. Satın aldıysanız ALIŞ'ı seçin.",
  ÇIKIŞ: "Satış dışı çıkış: fire, fason, numune. Sattıysanız SATIŞ'ı seçin.",
  DEVİR: "Ürünün ilk stok miktarı. Sayım farkı için menüden Stoku düzelt'i kullanın.",
  SAYIM: "Sayım farkı: kayıtlı stok eldeki miktara eşitlenir.",
  FİRE: "Fire: bozulan ya da kaybolan mal.",
};

/**
 * Peşin satışların yazıldığı sabit kayıt (Müşteriler sekmesinde görünür). Peşin satış bu kayda SATIŞ,
 * aynı tutarda seçilen kasa hesabına TAHSİLAT yazar; bakiyesi hep sıfırdır, gelir ve kasa doğru görünür.
 */
export const CASH_SALE_PARTY = "pesin-satis";

/** Stoğa etkisi: + giriş, − çıkış */
export function moveSign(m: Pick<StockMove, "kind" | "dir">): number {
  switch (m.kind) {
    case "ALIŞ":
    case "GİRİŞ":
    case "DEVİR":
      return 1;
    case "SATIŞ":
    case "ÇIKIŞ":
    case "FİRE":
      return -1;
    case "SAYIM":
      return m.dir ?? 1;
  }
}

/** Müşteri iadesi: stok geri girer; müşteri seçilirse tutar onun hesabından düşülür (cari İADE) */
export function isCustomerReturn(kind: StockKind, reason?: string | null): boolean {
  return kind === "GİRİŞ" && reason === "iade";
}

/** Bu tür cari hesaba işlenebilir mi (müşteri ya da tedarikçi sorulur); müşteri iadesinde de müşteri sorulur */
export function hasParty(kind: StockKind, reason?: string | null): boolean {
  return kind === "SATIŞ" || kind === "ALIŞ" || isCustomerReturn(kind, reason);
}

/** Bu türde fiyat sorulur mu */
export function hasPrice(kind: StockKind, reason?: string | null): boolean {
  return kind === "SATIŞ" || kind === "ALIŞ" || kind === "DEVİR" || isCustomerReturn(kind, reason);
}

export function movesOf(moves: StockMove[], productId: string): StockMove[] {
  return moves.filter((m) => m.productId === productId).sort((a, b) => a.date.localeCompare(b.date));
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const byTime = (a: StockMove, b: StockMove) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

/**
 * Mevcut miktar (küsurat hatası olmasın diye 3 haneye yuvarlanır). Hareketler tarih sırasıyla işlenir;
 * sayılan miktarı taşıyan sayım stoku o ana eşitler. `at` verilirse o andan sonraki (ileri tarihli) hareketler sayılmaz.
 */
export function qtyOf(moves: StockMove[], productId: string, at?: Date): number {
  const own = moves.filter((m) => m.productId === productId && (!at || new Date(m.date) <= at));
  if (!own.some((m) => m.kind === "SAYIM" && typeof m.count === "number")) {
    let q = 0;
    for (const m of own) q += moveSign(m) * m.qty;
    return round3(q);
  }
  let q = 0;
  for (const m of own.sort(byTime)) {
    if (m.kind === "SAYIM" && typeof m.count === "number") q = m.count;
    else q += moveSign(m) * m.qty;
  }
  return round3(q);
}

/** Hareketin stoka gerçek etkisi (sayımda o anki stoka göre fark); listede ± miktar olarak gösterilir */
export function moveEffect(moves: StockMove[], m: StockMove): number {
  if (m.kind !== "SAYIM" || typeof m.count !== "number") return moveSign(m) * m.qty;
  const before = qtyOf(
    moves.filter((x) => x.id !== m.id && byTime(x, m) < 0),
    m.productId,
  );
  return round3(m.count - before);
}

/**
 * Hareketli ağırlıklı ortalama maliyet: her fiyatlı alış/başlangıç, o anda eldeki stokla birlikte ortalamayı
 * yeniler; çıkışlar o anki ortalamayla maliyetlenir. Böylece satılıp biten eski alışlar bugünkü maliyeti,
 * sonradan yapılan alışlar da geçmiş dönemlerin kârını değiştirmez.
 * Hiç fiyatlı alış yoksa karttaki alış fiyatı kullanılır.
 */
function costTrack(p: Product, moves: StockMove[]): { unit: number; at: Map<string, number> } {
  const fallback = p.buyPrice ?? 0;
  let q = 0;
  let avg: number | null = null;
  const at = new Map<string, number>();
  for (const m of moves.filter((x) => x.productId === p.id).sort(byTime)) {
    if (m.kind === "SAYIM" && typeof m.count === "number") {
      at.set(m.id, avg ?? fallback);
      q = m.count;
      continue;
    }
    const sign = moveSign(m);
    if (sign > 0) {
      if ((m.kind === "ALIŞ" || m.kind === "DEVİR") && m.price) {
        avg = q > 0 && avg !== null ? (q * avg + m.qty * m.price) / (q + m.qty) : m.price;
      }
      at.set(m.id, avg ?? fallback);
      q += m.qty;
    } else {
      at.set(m.id, avg ?? fallback);
      q -= m.qty;
    }
  }
  return { unit: avg ?? fallback, at };
}

/** Bugünkü birim maliyet (hareketli ortalama) */
export function unitCost(p: Product, moves: StockMove[]): number {
  return costTrack(p, moves).unit;
}

/** Stok değeri: eldeki miktar × birim maliyet (eksi stok değeri sıfır sayılır) */
export function stockValue(p: Product, moves: StockMove[]): number {
  return Math.max(0, qtyOf(moves, p.id)) * unitCost(p, moves);
}

/** Ürün bazında satış kârı (dönem içindeki fiyatlı satışlar, müşteri iadeleri düşülür): ciro, maliyet ve brüt kâr */
export interface ProductProfit {
  id: string;
  name: string;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
}

export function productProfits(products: Product[], moves: StockMove[], [start, end]: [Date, Date]): ProductProfit[] {
  return products
    .map((p) => {
      const { at: costAt, unit } = costTrack(p, moves);
      let qty = 0;
      let revenue = 0;
      let cost = 0;
      for (const m of moves) {
        if (m.productId !== p.id || !m.price) continue;
        const sale = m.kind === "SATIŞ";
        const back = isCustomerReturn(m.kind, m.reason);
        if (!sale && !back) continue;
        const d = new Date(m.date);
        if (d < start || d >= end) continue;
        const sign = sale ? 1 : -1;
        qty += sign * m.qty;
        revenue += sign * m.qty * m.price;
        cost += sign * m.qty * (costAt.get(m.id) ?? unit);
      }
      return { id: p.id, name: p.name, qty: round3(qty), revenue, cost, profit: revenue - cost };
    })
    .filter((r) => r.qty > 0 || r.revenue !== 0)
    .sort((a, b) => b.profit - a.profit);
}

/** Miktarı yerel biçimde yazar: 12,5 / 1.250 */
export function formatQty(q: number): string {
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: 3 }).format(q);
}

/** Kritik seviyede ya da altında mı */
export function isCritical(p: Product, qty: number): boolean {
  return p.critical !== undefined && p.critical !== null && qty <= p.critical;
}

/** Cari hesaba yazılan işlemin açıklaması: "Keten kumaş · 12,5 m × 85,00 ₺ · not" */
export function moveTxDescription(p: Product, qty: number, priceText: string, note: string): string {
  const head = `${p.name} · ${formatQty(qty)} ${unitShort(p.unit)} × ${priceText}`;
  // Not yalnızca ürünün adıysa tekrar yazılmaz
  const extra = note.trim();
  return extra && extra !== p.name.trim() ? `${head} · ${extra}` : head;
}

/** Örnek veriler: yalnızca hesapsız denemede (demo) gösterilir */
function ago(days: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const sampleStockTabs: StockTab[] = [{ id: "st1", name: "Stok" }];

export const sampleProducts: Product[] = [
  { id: "p1", tabId: "st1", name: "Keten kumaş", unit: "m", buyPrice: 85, sellPrice: 120, critical: 50 },
  { id: "p2", tabId: "st1", name: "Pamuklu penye", unit: "kg", buyPrice: 210, sellPrice: 285, critical: 40 },
  { id: "p3", tabId: "st1", name: "Gabardin", unit: "top", buyPrice: 2400, sellPrice: 3100, critical: 3 },
  { id: "p4", tabId: "st1", name: "Metal fermuar 20 cm", unit: "adet", buyPrice: 4.5, sellPrice: 7 },
];

export const sampleMoves: StockMove[] = [
  { id: "sm1", productId: "p1", kind: "DEVİR", qty: 300, price: 85, date: ago(30, 9), description: "Açılış" },
  { id: "sm2", productId: "p1", kind: "SATIŞ", qty: 60, price: 120, date: ago(5, 11), description: "Örnek satış" },
  { id: "sm3", productId: "p1", kind: "ÇIKIŞ", qty: 4, date: ago(3, 16), description: "Lekeli parça (fire)" },
  { id: "sm4", productId: "p2", kind: "DEVİR", qty: 120, price: 210, date: ago(30, 9), description: "Açılış" },
  { id: "sm5", productId: "p2", kind: "ALIŞ", qty: 50, price: 205, date: ago(8, 10), description: "Örnek alış" },
  { id: "sm6", productId: "p2", kind: "SATIŞ", qty: 140, price: 285, date: ago(2, 14), description: "Örnek satış" },
  { id: "sm7", productId: "p3", kind: "DEVİR", qty: 8, price: 2400, date: ago(30, 9), description: "Açılış" },
  { id: "sm8", productId: "p4", kind: "DEVİR", qty: 1500, price: 4.5, date: ago(30, 9), description: "Açılış" },
  { id: "sm9", productId: "p4", kind: "GİRİŞ", qty: 200, date: ago(1, 18), description: "Atölyeden geldi" },
];
