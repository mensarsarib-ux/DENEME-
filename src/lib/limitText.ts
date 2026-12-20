import { t } from "./i18n";

/**
 * Sınıra takılan listedeki kayıtların türü. Uyarıda genel "kayıt" yerine ne olduğu yazılır: "kayıt" kelimesi
 * işlem (satış, tahsilat) gibi anlaşılabiliyor; sınır ise listedeki müşteri, tedarikçi, ürün ya da gider kalemi sayısıdır.
 */
export type LimitSubject = "customer" | "supplier" | "product" | "expense" | "record";

/** Listenin altındaki kullanım notu, ör. "Bu sekmede 10 müşteri hakkınızdan 7 tanesini kullandınız." */
export function usageText(subject: LimitSubject, n: number, max: number): string {
  switch (subject) {
    case "customer":
      return t("Bu sekmede {max} müşteri hakkınızdan {n} tanesini kullandınız.", { max, n });
    case "supplier":
      return t("Bu sekmede {max} tedarikçi hakkınızdan {n} tanesini kullandınız.", { max, n });
    case "product":
      return t("Bu sekmede {max} ürün hakkınızdan {n} tanesini kullandınız.", { max, n });
    case "expense":
      return t("Bu sekmede {max} gider kalemi hakkınızdan {n} tanesini kullandınız.", { max, n });
    default:
      return t("Bu sekmede {max} kayıt hakkınızdan {n} tanesini kullandınız.", { max, n });
  }
}

/** Sınır penceresi ve paketler sayfasının üstündeki neden, ör. "10 müşteri hakkınızı doldurdunuz. …" */
export function itemsLimitText(subject: LimitSubject, n: string): string {
  switch (subject) {
    case "customer":
      return t("{n} müşteri hakkınızı doldurdunuz. Sınırsız müşteri için Premium'a geçin.", { n });
    case "supplier":
      return t("{n} tedarikçi hakkınızı doldurdunuz. Sınırsız tedarikçi için Premium'a geçin.", { n });
    case "product":
      return t("Bu sekmedeki {n} ürün hakkınızı doldurdunuz. Sınırsız ürün için Premium'a geçin.", { n });
    case "expense":
      return t("Bu sekmedeki {n} gider kalemi hakkınızı doldurdunuz. Sınırsız gider kalemi için Premium'a geçin.", { n });
    default:
      return t("Sekme başına {n} kayıt hakkınızı doldurdunuz. Sınırsız kayıt için Premium'a geçin.", { n });
  }
}
