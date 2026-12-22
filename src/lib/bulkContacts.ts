import type { Customer, PartyKind } from "../data/mock";
import type { PickedContact } from "./contacts";
import { normalizePhone } from "./cloud";
import { locale } from "./i18n";

export interface BulkResult {
  /** Listeye eklenecek kayıtlar (sınır uygulanmamış, seçim sırasıyla) */
  fresh: Customer[];
  /** Zaten listede olduğu ya da iki kez seçildiği için atlanan kişi sayısı */
  duplicates: number;
}

const digits = (v: string) => v.replace(/\D/g, "");
/** Aynı numaranın farklı yazılışlarını eşler: "0532…", "+90 532…" */
const phoneKey = (v?: string) => {
  const d = digits(v ?? "");
  return d.length >= 7 ? d.slice(-10) : "";
};

/**
 * Rehberden seçilen kişileri kayda çevirir. Bakiye ve başka bilgi sorulmaz.
 * - Numarası ya da adı bu listede zaten olan kişi yeniden eklenmez.
 * - Adı aynı, numarası farklı olan kişi başka biridir: adının yanına numarasının son dört hanesi yazılır
 *   (aynı adla iki kayıt açılmaz).
 * - Adı olmayan kişi numarasıyla kaydedilir; ikisi de yoksa atlanır.
 */
export function contactsToParties(picked: PickedContact[], kind: PartyKind, existing: Customer[], now = Date.now()): BulkResult {
  const key = (n: string) => n.trim().toLocaleLowerCase(locale());
  const names = new Map<string, string>();
  const phones = new Set<string>();
  for (const p of existing) {
    names.set(key(p.name), phoneKey(p.phone));
    const ph = phoneKey(p.phone);
    if (ph) phones.add(ph);
  }
  const prefix = kind === "customer" ? "c" : kind === "supplier" ? "s" : "p";
  const fresh: Customer[] = [];
  let duplicates = 0;
  for (const c of picked) {
    const phone = c.phone ? (normalizePhone(c.phone) ?? c.phone.replace(/[^\d+]/g, "")) : "";
    const ph = phoneKey(phone);
    let name = c.name.trim() || phone;
    if (!name) continue;
    if (ph && phones.has(ph)) {
      duplicates++;
      continue;
    }
    if (names.has(key(name))) {
      const known = names.get(key(name));
      const other = `${name} (${ph.slice(-4)})`;
      if (!ph || !known || known === ph || names.has(key(other))) {
        duplicates++;
        continue;
      }
      name = other;
    }
    names.set(key(name), ph);
    if (ph) phones.add(ph);
    fresh.push({
      id: `${prefix}${now + fresh.length}${Math.random().toString(36).slice(2, 6)}`,
      kind,
      name,
      ...(phone ? { phone } : {}),
      ...(c.email ? { email: c.email } : {}),
    });
  }
  return { fresh, duplicates };
}
