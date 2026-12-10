import { balanceOf, signOf, transactionsOf, type Customer, type Transaction } from "../data/mock";
import { CASH_SALE_PARTY } from "../data/stock";

/** Yaş grupları (gün): 0–30, 31–60, 61–90, 90+ */
export const AGING_LIMITS = [30, 60, 90] as const;
export const AGING_LABELS = ["0–30", "31–60", "61–90", "90+"] as const;

export interface Aging {
  /** Her yaş grubundaki ödenmemiş alacak tutarı */
  buckets: [number, number, number, number];
  total: number;
  /** En uzun süredir ödenmeyen borcu olan kişi */
  oldest: { id: string; name: string; days: number } | null;
}

const DAY = 86_400_000;

/**
 * Alacak yaşlandırması. Vade tarihi tutulmadığı için ödemeler en eski borçtan düşülmüş sayılır (ilk giren ilk çıkar):
 * kalan bakiye en yeni borçlandıran işlemlerdendir. Her kalan parçanın yaşı o işlemin tarihinden bugüne geçen gündür.
 */
export function receivableAging(parties: Customer[], transactions: Transaction[], now = new Date()): Aging {
  const buckets: Aging["buckets"] = [0, 0, 0, 0];
  let oldest: Aging["oldest"] = null;
  for (const p of parties) {
    if (p.id === CASH_SALE_PARTY) continue;
    let remaining = balanceOf(transactions, p.id);
    if (remaining <= 0) continue;
    const debits = transactionsOf(transactions, p.id).filter((tx) => signOf(tx.type) > 0);
    let partyOldest = 0;
    for (let i = debits.length - 1; i >= 0 && remaining > 0.005; i--) {
      const take = Math.min(remaining, debits[i].amount);
      const days = Math.max(0, Math.floor((now.getTime() - new Date(debits[i].date).getTime()) / DAY));
      const index = days <= AGING_LIMITS[0] ? 0 : days <= AGING_LIMITS[1] ? 1 : days <= AGING_LIMITS[2] ? 2 : 3;
      buckets[index] += take;
      remaining -= take;
      partyOldest = Math.max(partyOldest, days);
    }
    // Borçlandıran işlemlerden fazla bakiye kalırsa (beklenmez) en eski gruba yazılır
    if (remaining > 0.005) buckets[3] += remaining;
    if (!oldest || partyOldest > oldest.days) oldest = { id: p.id, name: p.name, days: partyOldest };
  }
  const total = buckets.reduce((s, b) => s + b, 0);
  return { buckets, total, oldest: total > 0 ? oldest : null };
}
