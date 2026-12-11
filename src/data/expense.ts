import { balanceOf, type Customer, type Group, type PartyKind, type Transaction } from "./mock";

/**
 * Gider sekmesi. Sekme bir cari grubudur (Group.type = "expense"), kayıtları gider kalemidir (Kira, Elektrik…).
 * Kayıtlar mevcut işlem türleriyle tutulur, böylece kasa, nakit akışı, eşitleme ve eski sürümler değişmeden çalışır:
 * - Ödenen gider: ALIŞ (gider) + aynı tutarda ÖDEME (kasadan çıkış); ikisi `pair` ile bağlıdır, kalemin bakiyesi değişmez.
 * - Ödenecek gider: yalnızca ALIŞ (kalemin bakiyesi eksiye düşer = borç), isteğe bağlı vade (`due`).
 * - Ödeme: ödenecek gideri kapatan ÖDEME (kasadan çıkış).
 */

/** Gider sekmesi açılınca tek dokunuşla eklenebilen hazır kalemler */
export const EXPENSE_SUGGESTIONS = [
  "Kira",
  "Elektrik, su, doğalgaz",
  "Personel maaşı",
  "SGK ve vergi",
  "Yakıt ve ulaşım",
  "Telefon ve internet",
  "Diğer giderler",
];

export function isExpenseGroup(groups: Group[], kind: PartyKind | undefined): boolean {
  return !!kind && groups.some((g) => g.id === kind && g.type === "expense");
}

/** Gider sekmelerindeki tüm kalemlerin kimlikleri (raporlarda satış/alıştan ayrı tutulur) */
export function expensePartyIds(groups: Group[], parties: Customer[]): Set<string> {
  const kinds = new Set(groups.filter((g) => g.type === "expense").map((g) => g.id));
  return new Set(parties.filter((p) => kinds.has(p.kind)).map((p) => p.id));
}

/** Verilen kalemlerin tarih aralığındaki gider toplamı (ödenen ve ödenecek; devir/iade gibi ek işlemler hariç) */
export function expenseTotal(transactions: Transaction[], ids: Set<string>, [start, end]: [Date, Date]): number {
  let sum = 0;
  for (const tx of transactions) {
    if (tx.type !== "ALIŞ" || tx.sub || !ids.has(tx.customerId)) continue;
    const at = new Date(tx.date);
    if (at >= start && at < end) sum += tx.amount;
  }
  return sum;
}

/** Kalemin henüz ödenmemiş tutarı (bakiye eksiyse); fazla ödemede 0 */
export function unpaidOf(transactions: Transaction[], partyId: string): number {
  return Math.max(0, -balanceOf(transactions, partyId));
}

/** Ekranda tek satır: ödenen gider (gider + ödemesi birlikte), ödenecek gider ya da ayrı ödeme */
export interface ExpenseEntry {
  kind: "GİDER" | "ÖDENECEK" | "ÖDEME" | "DİĞER";
  /** Satırın ana kaydı: giderde ALIŞ, ödemede ÖDEME */
  main: Transaction;
  /** Ödenen giderin kasadan çıkan kaydı */
  payment?: Transaction;
  /**
   * Ödenecek giderin kalan tutarı. Kayda bağlı olmayan eski ödemeler (ÖDEME satırları) en eski ödenecekten
   * başlayarak düşülür; tamamı karşılanmışsa 0'dır.
   */
  remaining?: number;
}

/** Kalemin kayıtları, eşler birleştirilmiş olarak; en eski üstte */
export function expenseEntries(transactions: Transaction[], partyId: string): ExpenseEntry[] {
  const own = transactions
    .filter((tx) => tx.customerId === partyId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const byId = new Map(own.map((tx) => [tx.id, tx]));
  const used = new Set<string>();
  const out: ExpenseEntry[] = [];
  for (const tx of own) {
    if (used.has(tx.id)) continue;
    const partner = tx.pair ? byId.get(tx.pair) : undefined;
    // Eşin karşılığı da bu kaydı göstermeli; bozuk ya da tek kalmış eş normal kayıt gibi gösterilir
    const paired = partner && partner.pair === tx.id && !used.has(partner.id) ? partner : undefined;
    if (paired) {
      const gider = tx.type === "ALIŞ" ? tx : paired.type === "ALIŞ" ? paired : null;
      const odeme = tx.type === "ÖDEME" ? tx : paired.type === "ÖDEME" ? paired : null;
      if (gider && odeme) {
        used.add(tx.id);
        used.add(paired.id);
        out.push({ kind: "GİDER", main: gider, payment: odeme });
        continue;
      }
    }
    used.add(tx.id);
    if (tx.type === "ALIŞ" && !tx.sub) out.push({ kind: "ÖDENECEK", main: tx });
    else if (tx.type === "ÖDEME") out.push({ kind: "ÖDEME", main: tx });
    else out.push({ kind: "DİĞER", main: tx });
  }
  // Bağlı olmayan ödemeler (eski sürümde ayrı girilen ÖDEME ya da kalan borca yapılan ödeme) bir havuzdur.
  // 1) Önce ÖDE ile kalanı kapatılmış giderlerin (ödemesi giderden az) aradaki farkı havuzdan ayrılır;
  //    havuz yetmezse (eski ödeme sonradan silindi/azaldı) o giderde kalan borç `remaining` olarak görünür.
  // 2) Kalan havuz ödenecek giderlere eskiden yeniye dağıtılır.
  let pool = out.filter((e) => e.kind === "ÖDEME").reduce((sum, e) => sum + e.main.amount, 0);
  const round = (n: number) => Math.round(n * 100) / 100;
  for (const e of out) {
    if (e.kind !== "GİDER" || !e.payment || e.payment.amount >= e.main.amount) continue;
    const gap = round(e.main.amount - e.payment.amount);
    const take = Math.min(pool, gap);
    pool = round(pool - take);
    if (gap - take > 0) e.remaining = round(gap - take);
  }
  for (const e of out) {
    if (e.kind !== "ÖDENECEK") continue;
    const used = Math.min(pool, e.main.amount);
    pool = round(pool - used);
    e.remaining = round(e.main.amount - used);
  }
  return out;
}

/** Ödenmemiş tutarı kalan kayıt mı (ÖDE ile kapatılabilir) */
export function isOpenEntry(e: ExpenseEntry): boolean {
  return (e.kind === "ÖDENECEK" || e.kind === "GİDER") && (e.remaining ?? 0) > 0;
}

/** Kalemin açık giderleri içinde vadesi en yakın olanın vadesi (YYYY-AA-GG); vadesiz ise null */
export function nearestDue(transactions: Transaction[], partyId: string): string | null {
  let best: string | null = null;
  for (const e of expenseEntries(transactions, partyId)) {
    if (!isOpenEntry(e) || !e.main.due) continue;
    if (!best || e.main.due < best) best = e.main.due;
  }
  return best;
}
