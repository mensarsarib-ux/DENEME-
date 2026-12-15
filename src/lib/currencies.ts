/** Ayarlardan seçilebilen para birimleri; sembol rozet olarak, bayrak yanında gösterilir */
export interface Currency {
  code: string;
  name: string;
  symbol: string;
  flag: string;
  /** Para biriminin kendi ülkesinde kullanılan kısa simge ("Mex$" yerine "$"); telefon o ülkedeyse bu gösterilir */
  local?: string;
}

export const CURRENCIES: Currency[] = [
  { code: "TRY", name: "Türk Lirası", symbol: "₺", flag: "🇹🇷" },
  // Gram altın: tutarlar gram olarak tutulur (kuyumcu, altınla veresiye). Kod olarak altının uluslararası kodu (XAU)
  // kullanılır ki tarayıcının biçimlendirmesi hata vermesin; ekranda simge "gr" (dile göre "g", "г"…) olarak yazılır.
  { code: "XAU", name: "Gram Altın", symbol: "gr", flag: "🪙" },
  { code: "USD", name: "ABD Doları", symbol: "$", flag: "🇺🇸" },
  { code: "EUR", name: "Euro", symbol: "€", flag: "🇪🇺" },
  { code: "GBP", name: "İngiliz Sterlini", symbol: "£", flag: "🇬🇧" },
  { code: "CHF", name: "İsviçre Frangı", symbol: "Fr", flag: "🇨🇭" },
  { code: "JPY", name: "Japon Yeni", symbol: "¥", flag: "🇯🇵" },
  { code: "CNY", name: "Çin Yuanı", symbol: "¥", flag: "🇨🇳" },
  { code: "CAD", name: "Kanada Doları", symbol: "C$", flag: "🇨🇦", local: "$" },
  { code: "AUD", name: "Avustralya Doları", symbol: "A$", flag: "🇦🇺", local: "$" },
  { code: "RUB", name: "Rus Rublesi", symbol: "₽", flag: "🇷🇺" },
  { code: "SAR", name: "Suudi Riyali", symbol: "ر.س", flag: "🇸🇦" },
  { code: "AED", name: "BAE Dirhemi", symbol: "د.إ", flag: "🇦🇪" },
  { code: "QAR", name: "Katar Riyali", symbol: "ر.ق", flag: "🇶🇦" },
  { code: "KWD", name: "Kuveyt Dinarı", symbol: "د.ك", flag: "🇰🇼" },
  { code: "INR", name: "Hindistan Rupisi", symbol: "₹", flag: "🇮🇳" },
  { code: "KRW", name: "Güney Kore Wonu", symbol: "₩", flag: "🇰🇷" },
  { code: "BRL", name: "Brezilya Reali", symbol: "R$", flag: "🇧🇷" },
  { code: "MXN", name: "Meksika Pesosu", symbol: "Mex$", flag: "🇲🇽", local: "$" },
  { code: "PLN", name: "Polonya Zlotisi", symbol: "zł", flag: "🇵🇱" },
  { code: "SEK", name: "İsveç Kronu", symbol: "kr", flag: "🇸🇪" },
  { code: "NOK", name: "Norveç Kronu", symbol: "kr", flag: "🇳🇴" },
  { code: "DKK", name: "Danimarka Kronu", symbol: "kr", flag: "🇩🇰" },
  { code: "AZN", name: "Azerbaycan Manatı", symbol: "₼", flag: "🇦🇿" },
  { code: "GEL", name: "Gürcistan Larisi", symbol: "₾", flag: "🇬🇪" },
  { code: "KZT", name: "Kazakistan Tengesi", symbol: "₸", flag: "🇰🇿" },
  { code: "EGP", name: "Mısır Lirası", symbol: "E£", flag: "🇪🇬" },
  { code: "ZAR", name: "Güney Afrika Randı", symbol: "R", flag: "🇿🇦" },
  { code: "IDR", name: "Endonezya Rupisi", symbol: "Rp", flag: "🇮🇩" },
  { code: "UAH", name: "Ukrayna Grivnası", symbol: "₴", flag: "🇺🇦" },
  { code: "CZK", name: "Çek Korunası", symbol: "Kč", flag: "🇨🇿" },
  { code: "HUF", name: "Macar Forinti", symbol: "Ft", flag: "🇭🇺" },
  { code: "RON", name: "Rumen Leyi", symbol: "lei", flag: "🇷🇴" },
  { code: "ILS", name: "İsrail Şekeli", symbol: "₪", flag: "🇮🇱" },
  { code: "SGD", name: "Singapur Doları", symbol: "S$", flag: "🇸🇬", local: "$" },
  { code: "HKD", name: "Hong Kong Doları", symbol: "HK$", flag: "🇭🇰", local: "$" },
  { code: "NZD", name: "Yeni Zelanda Doları", symbol: "NZ$", flag: "🇳🇿", local: "$" },
  { code: "MYR", name: "Malezya Ringgiti", symbol: "RM", flag: "🇲🇾" },
  { code: "THB", name: "Tayland Bahtı", symbol: "฿", flag: "🇹🇭" },
  { code: "PHP", name: "Filipin Pesosu", symbol: "₱", flag: "🇵🇭" },
  { code: "VND", name: "Vietnam Dongu", symbol: "₫", flag: "🇻🇳" },
  { code: "PKR", name: "Pakistan Rupisi", symbol: "₨", flag: "🇵🇰" },
  { code: "NGN", name: "Nijerya Nairası", symbol: "₦", flag: "🇳🇬" },
  // Latin Amerika
  { code: "ARS", name: "Arjantin Pesosu", symbol: "AR$", flag: "🇦🇷", local: "$" },
  { code: "CLP", name: "Şili Pesosu", symbol: "CLP$", flag: "🇨🇱", local: "$" },
  { code: "COP", name: "Kolombiya Pesosu", symbol: "COL$", flag: "🇨🇴", local: "$" },
  { code: "PEN", name: "Peru Solü", symbol: "S/", flag: "🇵🇪" },
  { code: "UYU", name: "Uruguay Pesosu", symbol: "$U", flag: "🇺🇾", local: "$" },
  { code: "BOB", name: "Bolivya Bolivianosu", symbol: "Bs", flag: "🇧🇴" },
  { code: "PYG", name: "Paraguay Guaranisi", symbol: "₲", flag: "🇵🇾" },
  { code: "DOP", name: "Dominik Pesosu", symbol: "RD$", flag: "🇩🇴" },
  { code: "GTQ", name: "Guatemala Quetzalı", symbol: "Q", flag: "🇬🇹" },
  { code: "CRC", name: "Kosta Rika Kolonu", symbol: "₡", flag: "🇨🇷" },
  // Orta Doğu ve Kuzey Afrika
  { code: "MAD", name: "Fas Dirhemi", symbol: "DH", flag: "🇲🇦" },
  { code: "DZD", name: "Cezayir Dinarı", symbol: "DA", flag: "🇩🇿" },
  { code: "TND", name: "Tunus Dinarı", symbol: "DT", flag: "🇹🇳" },
  { code: "IQD", name: "Irak Dinarı", symbol: "د.ع", flag: "🇮🇶" },
  { code: "JOD", name: "Ürdün Dinarı", symbol: "د.أ", flag: "🇯🇴" },
  { code: "OMR", name: "Umman Riyali", symbol: "ر.ع", flag: "🇴🇲" },
  { code: "BHD", name: "Bahreyn Dinarı", symbol: "د.ب", flag: "🇧🇭" },
  { code: "LBP", name: "Lübnan Lirası", symbol: "ل.ل", flag: "🇱🇧" },
  { code: "LYD", name: "Libya Dinarı", symbol: "د.ل", flag: "🇱🇾" },
  // Güney Asya
  { code: "BDT", name: "Bangladeş Takası", symbol: "৳", flag: "🇧🇩" },
  { code: "LKR", name: "Sri Lanka Rupisi", symbol: "Rs", flag: "🇱🇰" },
  { code: "NPR", name: "Nepal Rupisi", symbol: "Rs", flag: "🇳🇵" },
  // Afrika
  { code: "KES", name: "Kenya Şilini", symbol: "KSh", flag: "🇰🇪" },
  { code: "GHS", name: "Gana Sedisi", symbol: "GH₵", flag: "🇬🇭" },
  { code: "TZS", name: "Tanzanya Şilini", symbol: "TSh", flag: "🇹🇿" },
  { code: "UGX", name: "Uganda Şilini", symbol: "USh", flag: "🇺🇬" },
  { code: "ETB", name: "Etiyopya Birri", symbol: "Br", flag: "🇪🇹" },
  { code: "XOF", name: "Batı Afrika CFA Frangı", symbol: "CFA", flag: "🇸🇳" },
  { code: "XAF", name: "Orta Afrika CFA Frangı", symbol: "FCFA", flag: "🇨🇲" },
  // Avrupa ve Asya'nın kalanı
  { code: "ISK", name: "İzlanda Kronu", symbol: "kr", flag: "🇮🇸" },
  { code: "RSD", name: "Sırp Dinarı", symbol: "din", flag: "🇷🇸" },
  { code: "BAM", name: "Bosna-Hersek Markı", symbol: "KM", flag: "🇧🇦" },
  { code: "MKD", name: "Makedon Dinarı", symbol: "ден", flag: "🇲🇰" },
  { code: "ALL", name: "Arnavutluk Leki", symbol: "L", flag: "🇦🇱" },
  { code: "MDL", name: "Moldova Leyi", symbol: "L", flag: "🇲🇩" },
  { code: "BYN", name: "Belarus Rublesi", symbol: "Br", flag: "🇧🇾" },
  { code: "AMD", name: "Ermenistan Dramı", symbol: "֏", flag: "🇦🇲" },
  { code: "UZS", name: "Özbekistan Somu", symbol: "soʻm", flag: "🇺🇿" },
  { code: "KGS", name: "Kırgızistan Somu", symbol: "сом", flag: "🇰🇬" },
  { code: "TJS", name: "Tacikistan Somonisi", symbol: "SM", flag: "🇹🇯" },
  { code: "MNT", name: "Moğolistan Tugriki", symbol: "₮", flag: "🇲🇳" },
  { code: "TWD", name: "Yeni Tayvan Doları", symbol: "NT$", flag: "🇹🇼" },
];

/**
 * Kuruşu kullanılmayan para birimleri: tutar tam sayı yazılır, tuş takımında ondalık tuşu kapalıdır.
 * Liste sabittir; telefonun kendi verisine bakılmaz ki aynı hesap her cihazda aynı görünsün.
 */
const NO_DECIMALS = new Set(["JPY", "KRW", "VND", "IDR", "CLP", "PYG", "UGX", "XOF", "XAF", "ISK", "COP", "IQD", "LBP", "HUF"]);
export const hasDecimals = (code: string): boolean => !NO_DECIMALS.has(code);
/** Üç haneli kuruş kullanan para birimleri (1 dinar = 1000 fils) */
const THREE_DECIMALS = new Set(["KWD", "BHD", "OMR", "JOD", "TND", "LYD"]);
/** Para biriminin kuruş basamağı: 0 (yen, won), 3 (Kuveyt/Bahreyn dinarı, Umman riyali…) ya da 2 */
export const decimalsOf = (code: string): 0 | 2 | 3 => (NO_DECIMALS.has(code) ? 0 : THREE_DECIMALS.has(code) ? 3 : 2);

/** Euro kullanan ülkeler */
const EURO = ["AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES", "BG"];

/** Ülkeye göre para birimi (listede varsa) */
const REGION_CURRENCY: Record<string, string> = {
  TR: "TRY", US: "USD", GB: "GBP", CH: "CHF", JP: "JPY", CN: "CNY", CA: "CAD", AU: "AUD", RU: "RUB",
  SA: "SAR", AE: "AED", QA: "QAR", KW: "KWD", IN: "INR", KR: "KRW", BR: "BRL", MX: "MXN", PL: "PLN",
  SE: "SEK", NO: "NOK", DK: "DKK", AZ: "AZN", GE: "GEL", KZ: "KZT", EG: "EGP", ZA: "ZAR", ID: "IDR",
  UA: "UAH", CZ: "CZK", HU: "HUF", RO: "RON", IL: "ILS", SG: "SGD", HK: "HKD", NZ: "NZD", MY: "MYR",
  TH: "THB", PH: "PHP", VN: "VND", PK: "PKR", NG: "NGN",
  AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN", UY: "UYU", BO: "BOB", PY: "PYG", DO: "DOP", GT: "GTQ", CR: "CRC",
  MA: "MAD", DZ: "DZD", TN: "TND", IQ: "IQD", JO: "JOD", OM: "OMR", BH: "BHD", LB: "LBP", LY: "LYD",
  BD: "BDT", LK: "LKR", NP: "NPR", KE: "KES", GH: "GHS", TZ: "TZS", UG: "UGX", ET: "ETB",
  SN: "XOF", CI: "XOF", ML: "XOF", BF: "XOF", BJ: "XOF", TG: "XOF", NE: "XOF", GW: "XOF",
  CM: "XAF", GA: "XAF", CG: "XAF", TD: "XAF", CF: "XAF", GQ: "XAF",
  IS: "ISK", RS: "RSD", BA: "BAM", MK: "MKD", AL: "ALL", MD: "MDL", BY: "BYN", AM: "AMD", UZ: "UZS", KG: "KGS",
  TJ: "TJS", MN: "MNT", TW: "TWD",
  ...Object.fromEntries(EURO.map((r) => [r, "EUR"])),
};

/** Telefonun bölgesine göre başlangıç para birimi; bilinmiyorsa ABD Doları */
export function regionCurrency(region: string | null): string {
  return (region && REGION_CURRENCY[region]) || "USD";
}

export const DEFAULT_CURRENCY = "TRY";

/** Gösterilecek simge: telefon para biriminin kendi ülkesindeyse yerel kısa simge ("$"), değilse ayırt edici simge ("Mex$") */
export function symbolFor(c: Currency, region: string | null): string {
  return c.local && region && REGION_CURRENCY[region] === c.code ? c.local : c.symbol;
}

export const currencyOf = (code: string): Currency =>
  CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
