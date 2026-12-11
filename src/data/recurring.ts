import type { AccountId, Customer, Transaction } from "./mock";

/**
 * Sabit gider: gider kalemine bağlı tekrarlayan tutar (kira, maaş, internet…).
 * Seçilen aralıkla (günlük, haftalık, aylık, yıllık) zamanı gelen her tarih için gider kaydı kendiliğinden yazılır.
 *
 * - Ödeme hesabı seçilmediyse ödenecek gider yazılır (ALIŞ, vadesi o gün); kullanıcı ödeyince ÖDEME ile kapatır.
 * - Nakit ya da banka seçildiyse ödenmiş gider yazılır (ALIŞ + aynı tutarda ÖDEME, `pair` ile bağlı).
 * - `last` en son yazılan tarihtir: silinen otomatik kayıt bir daha yazılmaz.
 * - Kayıt kimlikleri tarihten üretilir (rc-<kalem>-<tarih>); iki telefon aynı anda yazsa da eşitlemede tek kayıt kalır.
 * Eski sürümler bu alanı tanımaz; kalemi ve yazılmış giderleri normal kayıt olarak gösterir.
 */
export type RecurPeriod = "day" | "week" | "month" | "year";

export interface Recurring {
  amount: number;
  period: RecurPeriod;
  /** İlk gider tarihi (YYYY-AA-GG); sonraki tarihler buradan sayılır */
  start: string;
  /** Ödendi olarak yazılacaksa hesap; yoksa ödenecek olarak yazılır */
  pay?: AccountId;
  /** En son yazılan gider tarihi (YYYY-AA-GG) */
  last?: string;
  /** Kapatıldı: ayar saklanır (yeniden açılınca geçmiş tekrar yazılmasın diye `last` korunur), gider yazılmaz */
  off?: boolean;
}

export const RECUR_PERIODS: { id: RecurPeriod; label: string }[] = [
  { id: "day", label: "Günlük" },
  { id: "week", label: "Haftalık" },
  { id: "month", label: "Aylık" },
  { id: "year", label: "Yıllık" },
];

/** Tek seferde en fazla bu kadar tarih yazılır (çok eski başlangıçta telefon yorulmasın) */
const MAX_PER_RUN = 400;

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

/** Başlangıçtan sonraki k'ıncı tarih. Ay sonunu aşan gün o ayın son gününe çekilir (31 → 30, 29 Şubat → 28 Şubat) */
export function occurrence(start: Date, period: RecurPeriod, k: number): Date {
  const y = start.getFullYear();
  const m = start.getMonth();
  const d = start.getDate();
  if (period === "day") return new Date(y, m, d + k);
  if (period === "week") return new Date(y, m, d + 7 * k);
  if (period === "month") {
    const mm = m + k;
    const yy = y + Math.floor(mm / 12);
    const mi = ((mm % 12) + 12) % 12;
    return new Date(yy, mi, Math.min(d, daysIn(yy, mi)));
  }
  const yy = y + k;
  return new Date(yy, m, Math.min(d, daysIn(yy, m)));
}

/** Henüz yazılmamış ve zamanı gelmiş tarihler (bugün dahil), eskiden yeniye */
export function dueDates(r: Recurring, today: Date): string[] {
  const start = parseYmd(r.start);
  if (!start || !(r.amount > 0)) return [];
  const todayKey = ymd(today);
  const out: string[] = [];
  for (let k = 0; out.length < MAX_PER_RUN; k++) {
    const key = ymd(occurrence(start, r.period, k));
    if (key > todayKey) break;
    if (!r.last || key > r.last) out.push(key);
    if (k > 50000) break;
  }
  return out;
}

/** Bugünden sonraki ilk gider tarihi (ekranda "Sonraki" olarak gösterilir) */
export function nextDate(r: Recurring, today: Date): string | null {
  const start = parseYmd(r.start);
  if (!start) return null;
  const todayKey = ymd(today);
  const after = r.last && r.last > todayKey ? r.last : todayKey;
  for (let k = 0; k < 50000; k++) {
    const key = ymd(occurrence(start, r.period, k));
    if (key > after) return key;
  }
  return null;
}

export function isRecurring(v: unknown): v is Recurring {
  if (!v || typeof v !== "object") return false;
  const r = v as Recurring;
  return (
    !r.off && typeof r.amount === "number" && r.amount > 0 && typeof r.start === "string" && RECUR_PERIODS.some((p) => p.id === r.period)
  );
}

/** Takvimdeki, verilen günden önce ya da o güne denk gelen son tarih (yoksa null) */
export function latestOnOrBefore(r: Pick<Recurring, "start" | "period">, key: string): string | null {
  const start = parseYmd(r.start);
  if (!start) return null;
  let found: string | null = null;
  for (let k = 0; k < 50000; k++) {
    const d = ymd(occurrence(start, r.period, k));
    if (d > key) break;
    found = d;
  }
  return found;
}

/** Son yazılan tarihin dönemi bitişi: aynı gün, haftası, ayı ya da yılı */
function periodEnd(key: string, period: RecurPeriod): string {
  const d = parseYmd(key);
  if (!d) return key;
  if (period === "day") return key;
  if (period === "week") return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6));
  if (period === "month") return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return `${d.getFullYear()}-12-31`;
}

/**
 * Başlangıç günü ya da tekrar değişince: son yazılan giderin döneminde yeni takvimin tarihi de yazılmış sayılır.
 * Örn. ayın 1'inde yazılan kira, kira günü 10'a alınınca aynı ay 10'unda ikinci kez yazılmaz; sonraki ay 10'unda yazılır.
 */
export function rebaseLast(r: Pick<Recurring, "start" | "period">, oldLast: string): string {
  const inPeriod = latestOnOrBefore(r, periodEnd(oldLast, r.period));
  return inPeriod && inPeriod > oldLast ? inPeriod : oldLast;
}

/** Kapalıyken geçen tarihler yeniden açılınca yazılmasın: bugünden önceki son tarih yazılmış sayılır (bugünkü yazılır) */
export function skipUntilToday(r: Pick<Recurring, "start" | "period">, last: string | undefined, today: Date): string | undefined {
  const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const before = latestOnOrBefore(r, ymd(y));
  if (!before) return last;
  return !last || before > last ? before : last;
}

/** Zamanı gelen tarihlerin kayıtları; gider saati o günün 09:00'u */
export function recurringTransactions(party: Customer, r: Recurring, dates: string[], description: string): Transaction[] {
  const out: Transaction[] = [];
  for (const key of dates) {
    const day = parseYmd(key);
    if (!day) continue;
    day.setHours(9, 0, 0, 0);
    const id = `rc-${party.id}-${key}`;
    const base = { customerId: party.id, date: day.toISOString(), description, amount: r.amount };
    if (r.pay) {
      out.push({ ...base, id, type: "ALIŞ", pair: `${id}-o` });
      out.push({ ...base, id: `${id}-o`, type: "ÖDEME", account: r.pay, pair: id });
    } else {
      out.push({ ...base, id, type: "ALIŞ", due: key });
    }
  }
  return out;
}

/**
 * Tüm sabit giderleri bugüne kadar yazar. Değişiklik yoksa null döner.
 * Zaten var olan kimlikler (başka telefonda yazılmış) tekrar eklenmez.
 */
export function applyRecurring(
  parties: Customer[],
  transactions: Transaction[],
  expenseIds: Set<string>,
  today: Date,
  description: string,
): { parties: Customer[]; added: Transaction[] } | null {
  const have = new Set(transactions.map((tx) => tx.id));
  const added: Transaction[] = [];
  let changed = false;
  const nextParties = parties.map((p) => {
    const r = p.recurring;
    if (!expenseIds.has(p.id) || !isRecurring(r)) return p;
    const dates = dueDates(r, today);
    if (!dates.length) return p;
    // Arşivdeki kalem için gider yazılmaz; geçen tarihler yazılmış sayılır (arşivden çıkınca birikmiş giderler gelmesin)
    if (p.archived) {
      changed = true;
      return { ...p, recurring: { ...r, last: dates[dates.length - 1] } };
    }
    for (const tx of recurringTransactions(p, r, dates, description)) {
      if (!have.has(tx.id)) {
        have.add(tx.id);
        added.push(tx);
      }
    }
    changed = true;
    return { ...p, recurring: { ...r, last: dates[dates.length - 1] } };
  });
  return changed ? { parties: nextParties, added } : null;
}
