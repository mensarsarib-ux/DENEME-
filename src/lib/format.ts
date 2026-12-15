import { DEFAULT_CURRENCY, currencyOf, decimalsOf, symbolFor } from "./currencies";
import { LANGUAGES, getLanguage, locale, t } from "./i18n";
import { deviceRegion } from "./region";

/** Etkin para birimi; ayarlardan seçilince App tarafından güncellenir (tutarlar çevrilmez, yalnızca biçim değişir) */
let currency = DEFAULT_CURRENCY;

/**
 * Para simgesinin yeri dile göre değişir:
 * - Türkçede alışılmış görünüm korunur: "60.187,00 ₺".
 * - Diğer dillerde o dilin yazım kuralı uygulanır: İngilizce "$60,187.00", Felemenkçe "€ 60.187,00",
 *   Almanca "60.187,00 €", Japonca "¥60,187".
 * - Sağdan sola (Arapça) dilde simge sayıdan önce yazılır; o yönde önce yazılan öğe ekranın sağında kalır.
 * Kuruşu olmayan para birimlerinde (yen, won…) ondalık basamak gösterilmez.
 * Sayı ve simge burada birleştirilir; tarayıcıya göre simgenin yeri değişmez.
 */
/** Sayı biçimleyicileri dil ve basamak sayısına göre bir kez oluşturulur (uzun listelerde her satırda yeniden kurulmaz) */
const formatters = new Map<string, Intl.NumberFormat>();
function numberFormat(digits: [number, number]): Intl.NumberFormat {
  const key = `${locale()}|${digits[0]}|${digits[1]}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale(), { minimumFractionDigits: digits[0], maximumFractionDigits: digits[1] });
    formatters.set(key, f);
  }
  return f;
}

/** Para biriminin kuruş basamağı: 0 (yen, won gibi), 3 (Kuveyt dinarı gibi) ya da 2 */
export function currencyDecimals(code: string = currency): 0 | 2 | 3 {
  return decimalsOf(code);
}

/** Dilin yazım kuralı: simge sayıdan önce mi, arada boşluk var mı (dil başına bir kez hesaplanır) */
const placements = new Map<string, { before: boolean; gap: boolean }>();
function placement(): { before: boolean; gap: boolean } {
  const key = locale();
  let p = placements.get(key);
  if (!p) {
    p = { before: false, gap: true };
    if (getLanguage() !== "tr") {
      try {
        const parts = new Intl.NumberFormat(key, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" }).formatToParts(1);
        const c = parts.findIndex((x) => x.type === "currency");
        const n = parts.findIndex((x) => x.type === "integer");
        if (c >= 0 && n >= 0) {
          const between = parts.slice(Math.min(c, n) + 1, Math.max(c, n)).some((x) => x.type === "literal" && /\s/.test(x.value));
          p = { before: c < n, gap: between };
        }
      } catch {
        /* eski tarayıcı: simge sonda kalır */
      }
    }
    placements.set(key, p);
  }
  return p;
}

const LETTER = /\p{L}/u;

/** Arap harfli simge (ر.س, د.إ) soldan sağa dillerde sayının yönünü bozmasın diye yön yalıtımı içine alınır */
const RTL_LETTER = /[\u0590-\u08FF]/;

/** Gram altın seçiliyse simge: dile göre gram kısaltması */
export const GOLD = "XAU";
const goldSymbol = () => t("gr");

function withSymbol(value: number, digits: [number, number]): string {
  const num = numberFormat(digits).format(value);
  // Gram altın: birim her dilde sayıdan sonra yazılır ("12,50 gr"), sağdan sola dilde de sayı + birim birlikte kalır
  if (currency === GOLD) {
    const rtl = LANGUAGES.find((l) => l.code === getLanguage())?.rtl;
    return rtl ? `\u200F\u2066${num}\u00A0${goldSymbol()}\u2069` : `${num}\u00A0${goldSymbol()}`;
  }
  const raw = symbolFor(currencyOf(currency), deviceRegion());
  const rtl = LANGUAGES.find((l) => l.code === getLanguage())?.rtl;
  if (rtl) return `\u200F${raw}\u00A0${num}`;
  const symbol = RTL_LETTER.test(raw) ? `\u2068${raw}\u2069` : raw;
  const { before, gap } = placement();
  if (!before) return `${num}\u00A0${symbol}`;
  // Eksi işareti simgeden önce yazılır: "-$120.00". Harfle biten simgelerde (Rp, R$ değil; zł, kr, Fr) araya boşluk girer.
  const sign = /^[-\u2212]/.test(num) ? num[0] : "";
  const body = sign ? num.slice(1) : num;
  const space = gap || LETTER.test(raw[raw.length - 1] ?? "") ? "\u00A0" : "";
  return `${sign}${symbol}${space}${body}`;
}

let formatLocale = "";

export function setCurrency(code: string) {
  if (code === currency && formatLocale === locale()) return;
  formatLocale = locale();
  currency = currencyOf(code).code;
}

/** Etkin para biriminin sembolü (form etiketlerinde kullanılır) */
/** Etkin para biriminin ISO kodu (TRY, USD…) */
export const currencyCode = () => currency;

/** Ekstre ve raporlarda para biriminin yazılışı: kodu (TRY, USD…); gram altında "gr" */
export const currencyLabel = () => (currency === GOLD ? goldSymbol() : currency);

export const currencySymbol = () => (currency === GOLD ? goldSymbol() : symbolFor(currencyOf(currency), deviceRegion()));

export const money = {
  format: (value: number) => {
    const d = currencyDecimals();
    return withSymbol(value, [d, d]);
  },
};

/** Grafik sütunları gibi dar alanlar için kuruşsuz biçim */
export const moneyRound = { format: (value: number) => withSymbol(value, [0, 0]) };

/** Örn. "30 EYLÜL, 14:32" */
export function formatDateTime(iso: string): string {
  return new Date(iso)
    .toLocaleString(locale(), {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    })
    .toLocaleUpperCase(locale());
}

/** Dilin ondalık ayırıcısı: Türkçe ve Almancada ",", İngilizcede "." */
const separators = new Map<string, string>();
export function decimalSeparator(): string {
  const key = locale();
  let sep = separators.get(key);
  if (!sep) {
    sep = ",";
    try {
      sep = new Intl.NumberFormat(key).formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ",";
    } catch {
      /* varsayılan virgül */
    }
    separators.set(key, sep);
  }
  return sep;
}

/** Tuş takımıyla yazılan tutar metni ("12,5") ekranda dilin ondalık ayırıcısıyla gösterilir ("12.5") */
export const amountText = (typed: string): string => typed.replace(",", decimalSeparator());
