import {
  balanceOf,
  totalsBetween,
  type Customer,
  type Totals,
  type Transaction,
} from "../data/mock";
import { money } from "./format";
import { expenseTotal, unpaidOf } from "../data/expense";
import { t } from "./i18n";

export type ReportPeriod = "month" | "lastMonth" | "year" | "all";

/** Etiketler dile göre çizim anında çevrilir */
export const reportPeriods = (): { value: ReportPeriod; label: string }[] => [
  { value: "month", label: t("Bu ay") },
  { value: "lastMonth", label: t("Geçen ay") },
  { value: "year", label: t("Bu yıl") },
  { value: "all", label: t("Tümü") },
];

/** Raporun tarih aralığı: başlangıç (dahil) ve bitiş (hariç) */
export function reportRange(
  period: ReportPeriod,
  now = new Date(),
): [Date, Date] {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case "month":
      return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    case "lastMonth":
      return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    case "year":
      return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
    case "all":
      return [new Date(1970, 0, 1), new Date(y + 100, 0, 1)];
  }
}

export interface RankedParty {
  id: string;
  name: string;
  amount: number;
}

export interface Report {
  totals: Totals;
  /** En çok satış yapılan müşteriler */
  topCustomers: RankedParty[];
  /** En çok alış yapılan tedarikçi ve diğer kayıtlar */
  topSuppliers: RankedParty[];
  /** Tüm pozitif bakiyelerin toplamı */
  receivable: number;
  /** Tüm negatif bakiyelerin mutlak toplamı */
  payable: number;
  /** Nakit akışı: dönemde kasaya giren (tahsilat) ve çıkan (ödeme) para */
  cashIn: number;
  cashOut: number;
  /** Gider sekmelerindeki dönem gideri (ödenen + ödenecek) */
  expenses: number;
  /** Gider kalemlerinde şu an ödenmemiş tutar */
  expenseUnpaid: number;
  /** En çok gider olan kalemler */
  topExpenses: RankedParty[];
  /** Gider sekmesi var mı (yoksa raporda gider bölümü gösterilmez) */
  hasExpenses: boolean;
}

/** Seçilen dönemin raporu: toplamlar, en çok işlem yapılanlar, alacak ve borç özeti */
export function buildReport(
  parties: Customer[],
  transactions: Transaction[],
  period: ReportPeriod,
  expenseIds: Set<string> = new Set(),
): Report {
  const range = reportRange(period);
  // Giderler satış/alış toplamlarına ve sıralamalarına karışmaz; nakit akışı ve borç durumunda yer alır
  const trade = transactions.filter((t) => !expenseIds.has(t.customerId));
  const totals = totalsBetween(trade, range);
  const inRange = transactions.filter((t) => {
    const at = new Date(t.date);
    return at >= range[0] && at < range[1];
  });

  const rank = (kindFilter: (p: Customer) => boolean, type: "SATIŞ" | "ALIŞ") =>
    parties
      .filter(kindFilter)
      .map((p) => ({
        id: p.id,
        name: p.name,
        amount: inRange
          .filter((t) => t.customerId === p.id && t.type === type && !t.sub)
          .reduce((sum, t) => sum + t.amount, 0),
      }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

  const balances = parties.map((p) => balanceOf(transactions, p.id));
  const cashIn = inRange.filter((t) => t.type === "TAHSİLAT").reduce((s, t) => s + t.amount, 0);
  const cashOut = inRange.filter((t) => t.type === "ÖDEME").reduce((s, t) => s + t.amount, 0);
  return {
    cashIn,
    cashOut,
    totals,
    topCustomers: rank((p) => p.kind === "customer", "SATIŞ"),
    topSuppliers: rank((p) => p.kind !== "customer" && !expenseIds.has(p.id), "ALIŞ"),
    expenses: expenseTotal(transactions, expenseIds, range),
    expenseUnpaid: [...expenseIds].reduce((sum, id) => sum + unpaidOf(transactions, id), 0),
    topExpenses: rank((p) => expenseIds.has(p.id), "ALIŞ"),
    hasExpenses: expenseIds.size > 0,
    receivable: balances.filter((b) => b > 0).reduce((s, b) => s + b, 0),
    payable: balances.filter((b) => b < 0).reduce((s, b) => s - b, 0),
  };
}

/** Panoya kopyalanacak düz metin rapor */
export function reportText(
  title: string,
  periodLabel: string,
  report: Report,
): string {
  const lines = [
    t("{title} — {period} raporu", { title, period: periodLabel }),
    "",
    `${t("Gelir (satış)")}: ${money.format(report.totals.satis)}`,
    `${t("Gider (alış)")}: ${money.format(report.totals.alis)}`,
    `${t("Satış − alış farkı")}: ${money.format(report.totals.satis - report.totals.alis)}`,
    "",
    `${t("Kasaya giren (tahsilat)")}: ${money.format(report.cashIn)}`,
    `${t("Kasadan çıkan (ödeme)")}: ${money.format(report.cashOut)}`,
    `${t("Nakit farkı")}: ${money.format(report.cashIn - report.cashOut)}`,
    "",
    `${t("Toplam alacak")}: ${money.format(report.receivable)}`,
    `${t("Toplam borç")}: ${money.format(report.payable)}`,
  ];
  if (report.hasExpenses) {
    lines.push(
      "",
      `${t("Giderler")}: ${money.format(report.expenses)}`,
      `${t("Ödenecek giderler")}: ${money.format(report.expenseUnpaid)}`,
      `${t("Satış − alış − gider")}: ${money.format(report.totals.satis - report.totals.alis - report.expenses)}`,
    );
  }
  if (report.topCustomers.length) {
    lines.push("", `${t("En çok satış yapılanlar")}:`);
    report.topCustomers.forEach((r, i) => lines.push(`${i + 1}. ${r.name}: ${money.format(r.amount)}`));
  }
  if (report.topSuppliers.length) {
    lines.push("", `${t("En çok alış yapılanlar")}:`);
    report.topSuppliers.forEach((r, i) => lines.push(`${i + 1}. ${r.name}: ${money.format(r.amount)}`));
  }
  if (report.topExpenses.length) {
    lines.push("", `${t("En çok gider olan kalemler")}:`);
    report.topExpenses.forEach((r, i) => lines.push(`${i + 1}. ${r.name}: ${money.format(r.amount)}`));
  }
  return lines.join("\n");
}
