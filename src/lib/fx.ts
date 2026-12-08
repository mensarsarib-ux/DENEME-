import { currencyCode } from "./format";

/**
 * Sabit kur ile çeviri. Cari hesaplar kendi para biriminde tutulur (ör. USD); toplamlar, kasa ve raporlar
 * ana para birimine bu kurlarla çevrilir. Kur "1 birim döviz = kaç ana para birimi" olarak saklanır.
 */
let rates: Record<string, number> = {};

/** App her çizimde ayarlardaki kurları buraya yazar (setCurrency gibi) */
export function setRates(next: Record<string, number> | undefined) {
  rates = next ?? {};
}

/** Kayıtta para birimi yoksa ana para birimi geçerlidir */
export const currencyOfParty = (code?: string) => code || currencyCode();
export const isForeign = (code?: string) => !!code && code !== currencyCode();

/** 1 birim `code` = kaç ana para birimi; ana para biriminde 1, kur girilmemişse undefined */
export function rateOf(code?: string): number | undefined {
  if (!isForeign(code)) return 1;
  const r = rates[code!];
  return r > 0 ? r : undefined;
}

export const round2 = (v: number) => Math.round(v * 100) / 100;

/** Tutarı ana para birimine çevirir (kur girilmemişse olduğu gibi bırakır) */
export function toMain(amount: number, code?: string): number {
  return amount * (rateOf(code) ?? 1);
}

/** İki para birimi arasında sabit kurla çeviri (ikisi aynıysa tutar değişmez) */
export function convert(amount: number, from?: string, to?: string): number {
  if (currencyOfParty(from) === currencyOfParty(to)) return amount;
  return toMain(amount, from) / (rateOf(to) ?? 1);
}

/**
 * Ana para birimi değişince kurlar yeni birime göre yeniden hesaplanır.
 * Örn. ana TRY, USD=35 iken ana USD olursa: TRY = 1/35, EUR = EUR/35.
 */
export function rebaseRates(prev: Record<string, number> | undefined, oldMain: string, newMain: string) {
  const r = { ...(prev ?? {}) };
  if (oldMain === newMain) return r;
  const pivot = r[newMain];
  if (!(pivot > 0)) {
    delete r[newMain];
    return r;
  }
  const out: Record<string, number> = { [oldMain]: 1 / pivot };
  for (const [code, value] of Object.entries(r)) {
    if (code !== newMain && code !== oldMain && value > 0) out[code] = value / pivot;
  }
  return out;
}

/** Kur gösterimi: en az 2, gerekirse 6 ondalık */
export function rateText(value: number, loc: string): string {
  return new Intl.NumberFormat(loc, { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: value < 1 ? 6 : 4 }).format(value);
}
