import { CURRENCIES } from "./currencies";
import { currencyCode } from "./format";

/**
 * Döviz cinsinden hesaplar: kur yoktur, tutarlar çevrilmez. Her para birimi kendi içinde toplanır;
 * toplam ekranları (ana kart, kasa, hesaplar, raporlar) seçilen birimin işlemlerini gösterir.
 */

/** Kayıtta para birimi yoksa ana para birimi geçerlidir */
export const currencyOfParty = (code?: string) => code || currencyCode();

/** Ana para birimi önce, sonra para birimleri listesindeki sırayla */
export function sortCodes(codes: Iterable<string>): string[] {
  const main = currencyCode();
  const order = (c: string) => (c === main ? -1 : CURRENCIES.findIndex((x) => x.code === c));
  return [...new Set(codes)].sort((a, b) => order(a) - order(b));
}

/** Kayıtların para birimine göre toplamı: [{ code, amount }], ana para birimi önce */
export function sumByCurrency<T>(items: T[], codeOf: (item: T) => string | undefined, amountOf: (item: T) => number) {
  const map = new Map<string, number>();
  for (const item of items) {
    const code = currencyOfParty(codeOf(item));
    map.set(code, (map.get(code) ?? 0) + amountOf(item));
  }
  return sortCodes(map.keys()).map((code) => ({ code, amount: map.get(code)! }));
}
