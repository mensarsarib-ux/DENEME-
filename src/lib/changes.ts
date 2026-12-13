import { money } from "./format";
import { t } from "./i18n";

type Row = Record<string, unknown> & { id: string };

function list(snapshot: Record<string, unknown> | null, key: string): Row[] {
  const v = snapshot?.[key];
  return Array.isArray(v) ? (v as Row[]) : [];
}

/**
 * İki veri anlık görüntüsü arasındaki farkı, kaydı giren üyenin dilinde cümlelere çevirir (sahibe bildirim olarak gider).
 * Örnek: "Yeni işlem: SATIŞ 500,00 ₺ — Ahmet Yılmaz"
 */
export function describeChanges(prev: Record<string, unknown> | null, next: Record<string, unknown>): string[] {
  const out: string[] = [];
  const prevParties = new Map(list(prev, "parties").map((p) => [p.id, p]));
  const nextParties = new Map(list(next, "parties").map((p) => [p.id, p]));
  const nameOf = (id: unknown) => String(nextParties.get(String(id))?.name ?? prevParties.get(String(id))?.name ?? "");

  for (const [id, p] of nextParties) {
    const old = prevParties.get(id);
    if (!old) out.push(t("Yeni kişi: {name}", { name: String(p.name) }));
    else if (JSON.stringify(old) !== JSON.stringify(p)) out.push(t("Kişi düzenlendi: {name}", { name: String(p.name) }));
  }
  for (const [id, p] of prevParties) {
    if (!nextParties.has(id)) out.push(t("Kişi silindi: {name}", { name: String(p.name) }));
  }

  const prevTx = new Map(list(prev, "transactions").map((t) => [t.id, t]));
  const nextTx = new Map(list(next, "transactions").map((t) => [t.id, t]));
  const label = (row: Row) => `${t(String(row.sub ?? row.type))} ${money.format(Number(row.amount))} — ${nameOf(row.customerId)}`;

  for (const [id, row] of nextTx) {
    const old = prevTx.get(id);
    if (!old) out.push(t("Yeni işlem: {detail}", { detail: label(row) }));
    else if (JSON.stringify(old) !== JSON.stringify(row)) out.push(t("İşlem düzenlendi: {detail}", { detail: label(row) }));
  }
  for (const [id, row] of prevTx) {
    if (!nextTx.has(id)) out.push(t("İşlem silindi: {detail}", { detail: label(row) }));
  }
  return out;
}
