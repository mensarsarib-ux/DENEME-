import { useState } from "react";
import { cashTotal, type Account, type Customer, type Transaction } from "../data/mock";
import {
  formatQty,
  isCritical,
  productProfits,
  qtyOf,
  stockValue,
  unitShort,
  type Product,
  type StockMove,
} from "../data/stock";
import { money } from "../lib/format";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { MENU_ITEMS } from "../lib/menu";
import {
  reportPeriods,
  reportRange,
  buildReport,
  reportText,
  type RankedParty,
  type ReportPeriod,
} from "../lib/reports";
import PageHeader from "./PageHeader";

const ICON = MENU_ITEMS.find((m) => m.page === "reports")!.icon;

function Ranking({
  title,
  rows,
  empty,
  onOpenParty,
}: {
  title: string;
  rows: RankedParty[];
  empty: string;
  onOpenParty: (id: string) => void;
}) {
  const max = Math.max(...rows.map((r) => r.amount), 1);
  return (
    <section className="card" aria-label={title}>
      <h2 className="card-title">{title}</h2>
      {rows.length === 0 ? (
        <p className="card-empty">{empty}</p>
      ) : (
        <ol className="rank-list">
          {rows.map((r, i) => (
            <li key={r.id}>
              <button type="button" className="rank-row" onClick={() => onOpenParty(r.id)}>
                <span className="rank-no">{i + 1}</span>
                <span className="rank-body">
                  <span className="rank-top">
                    <span className="rank-name">{r.name}</span>
                    <span className="rank-amount">{money.format(r.amount)}</span>
                  </span>
                  <span className="rank-track">
                    <span className="rank-fill" style={{ width: `${(r.amount / max) * 100}%` }} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Raporlar: dönem seçilir; gelir, gider, net, tahsilat, alacak/borç ve en çok işlem yapılanlar görünür */
export default function ReportsPage({
  parties,
  expenseIds,
  transactions,
  accounts,
  businessName,
  products,
  stockMoves,
  onOpenParty,
  onOpenProduct,
  onBack,
}: {
  parties: Customer[];
  /** Gider sekmelerindeki kalemler */
  expenseIds?: Set<string>;
  transactions: Transaction[];
  accounts: Account[];
  businessName: string;
  products: Product[];
  stockMoves: StockMove[];
  onOpenParty: (id: string) => void;
  onOpenProduct: (id: string) => void;
  onBack: () => void;
}) {
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);

  const report = buildReport(parties, transactions, period, expenseIds);
  const afterExpenses = report.totals.satis - report.totals.alis - report.expenses;
  const periods = reportPeriods();
  const label = periods.find((p) => p.value === period)?.label ?? "";
  const net = report.totals.satis - report.totals.alis;
  const text = reportText(businessName || t("Hesabım"), label, report);
  const cashNet = report.cashIn - report.cashOut;
  // Stok: yalnızca ürün varsa gösterilir
  const profits = productProfits(products, stockMoves, reportRange(period)).slice(0, 5);
  const profitTotal = productProfits(products, stockMoves, reportRange(period)).reduce((s, r) => s + r.profit, 0);
  const critical = products
    .map((p) => ({ p, qty: qtyOf(stockMoves, p.id) }))
    .filter(({ p, qty }) => isCritical(p, qty))
    .sort((a, b) => a.qty - b.qty);
  const stockTotal = products.reduce((s, p) => s + stockValue(p, stockMoves), 0);

  async function copy() {
    haptic("light");
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      // Panoya yazılamadıysa metin seçilebilir olarak gösterilir
      setCopied("fail");
    }
  }

  return (
    <div className="cust-page">
      <PageHeader title={t("Raporlar")} subtitle={t("{period} özeti", { period: label })} icon={ICON} onBack={onBack} />

      <div className="chip-row" role="tablist" aria-label={t("Rapor dönemi")}>
        {periods.map((p) => (
          <button
            key={p.value}
            role="tab"
            aria-selected={period === p.value}
            className={`chip ${period === p.value ? "is-active" : ""}`}
            onClick={() => {
              haptic("light");
              setPeriod(p.value);
              setCopied(null);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="stack">
        <section className="card" aria-label={t("Satış ve alış")}>
          <div className="card-head">
            <h2>{t("Satış − alış farkı")}</h2>
            <strong className={`card-amount ${net < 0 ? "is-out" : "is-in"}`}>{money.format(net)}</strong>
          </div>
          <dl className="stat-list">
            <div><dt>{t("Satış")}</dt><dd className="is-in">{money.format(report.totals.satis)}</dd></div>
            <div><dt>{t("Alış")}</dt><dd className="is-out">{money.format(report.totals.alis)}</dd></div>
          </dl>
          <p className="field-hint">{t("Kâr değildir: alınan mal satılana kadar gider sayılmaz.")}</p>
        </section>

        {report.hasExpenses && (
          <section className="card" aria-label={t("Giderler")}>
            <div className="card-head">
              <h2>{t("Giderler")}</h2>
              <strong className="card-amount is-out">{money.format(report.expenses)}</strong>
            </div>
            <dl className="stat-list">
              <div><dt>{t("Ödenecek giderler (şu an)")}</dt><dd className={report.expenseUnpaid > 0 ? "is-out" : ""}>{money.format(report.expenseUnpaid)}</dd></div>
              <div><dt>{t("Satış − alış − gider")}</dt><dd className={afterExpenses < 0 ? "is-out" : "is-in"}>{money.format(afterExpenses)}</dd></div>
            </dl>
            {report.topExpenses.length === 0 ? (
              <p className="card-empty">{t("Bu dönemde gider yok.")}</p>
            ) : (
              <ol className="rank-list">
                {report.topExpenses.map((r, i) => {
                  const max = Math.max(...report.topExpenses.map((x) => x.amount), 1);
                  return (
                    <li key={r.id}>
                      <button type="button" className="rank-row" onClick={() => onOpenParty(r.id)}>
                        <span className="rank-no">{i + 1}</span>
                        <span className="rank-body">
                          <span className="rank-top">
                            <span className="rank-name">{r.name}</span>
                            <span className="rank-amount">{money.format(r.amount)}</span>
                          </span>
                          <span className="rank-track">
                            <span className="rank-fill" style={{ width: `${(r.amount / max) * 100}%` }} />
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}

        <section className="card" aria-label={t("Nakit akışı")}>
          <div className="card-head">
            <h2>{t("Nakit akışı")}</h2>
            <strong className={`card-amount ${cashNet < 0 ? "is-out" : "is-in"}`}>{money.format(cashNet)}</strong>
          </div>
          <dl className="stat-list">
            <div><dt>{t("Kasaya giren (tahsilat)")}</dt><dd className="is-in">{money.format(report.cashIn)}</dd></div>
            <div><dt>{t("Kasadan çıkan (ödeme)")}</dt><dd className="is-out">{money.format(report.cashOut)}</dd></div>
          </dl>
        </section>

        <section className="card" aria-label={t("Alacak ve borç")}>
          <h2 className="card-title">{t("Güncel durum")}</h2>
          <dl className="stat-list">
            <div><dt>{t("Toplam alacak")}</dt><dd className="is-in">{money.format(report.receivable)}</dd></div>
            <div><dt>{t("Toplam borç")}</dt><dd className="is-out">{money.format(report.payable)}</dd></div>
            <div><dt>{t("Kasa (nakit + banka)")}</dt><dd>{money.format(cashTotal(transactions, accounts))}</dd></div>
          </dl>
        </section>

        <Ranking
          title={t("En çok satış yapılan müşteriler")}
          rows={report.topCustomers}
          empty={t("Bu dönemde satış yok.")}
          onOpenParty={onOpenParty}
        />
        <Ranking
          title={t("En çok alış yapılanlar")}
          rows={report.topSuppliers}
          empty={t("Bu dönemde alış yok.")}
          onOpenParty={onOpenParty}
        />

        {products.length > 0 && (
          <section className="card" aria-label={t("Stok")}>
            <div className="card-head">
              <h2>{t("Ürünlerden brüt kâr")}</h2>
              <strong className={`card-amount ${profitTotal < 0 ? "is-out" : "is-in"}`}>{money.format(profitTotal)}</strong>
            </div>
            {profits.length === 0 ? (
              <p className="card-empty">{t("Bu dönemde fiyatlı stok satışı yok.")}</p>
            ) : (
              <ol className="rank-list">
                {profits.map((r, i) => (
                  <li key={r.id}>
                    <button type="button" className="rank-row" onClick={() => onOpenProduct(r.id)}>
                      <span className="rank-no">{i + 1}</span>
                      <span className="rank-body">
                        <span className="rank-top">
                          <span className="rank-name">{r.name}</span>
                          <span className={`rank-amount ${r.profit < 0 ? "is-out" : ""}`}>{money.format(r.profit)}</span>
                        </span>
                        <small className="rank-sub">
                          {t("Satış {a} · Maliyet {b}", { a: money.format(r.revenue), b: money.format(r.cost) })}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <p className="field-hint">{t("Maliyet, alışların ortalama fiyatıyla hesaplanır.")}</p>
            <dl className="stat-list">
              <div><dt>{t("Eldeki stok değeri")}</dt><dd>{money.format(stockTotal)}</dd></div>
            </dl>
            <h3 className="card-subtitle">{t("Kritik stok")}</h3>
            {critical.length === 0 ? (
              <p className="card-empty">{t("Kritik seviyede ürün yok.")}</p>
            ) : (
              <ul className="rank-list">
                {critical.map(({ p, qty }) => (
                  <li key={p.id}>
                    <button type="button" className="rank-row" onClick={() => onOpenProduct(p.id)}>
                      <span className="rank-body">
                        <span className="rank-top">
                          <span className="rank-name">{p.name}</span>
                          <span className="rank-amount is-out">
                            {formatQty(qty)} {unitShort(p.unit)}
                          </span>
                        </span>
                        <small className="rank-sub">
                          {t("Kritik seviye {q} {u}", { q: formatQty(p.critical ?? 0), u: unitShort(p.unit) })}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <button type="button" className="primary-btn" onClick={copy}>
          {t("RAPORU KOPYALA")}
        </button>
        {copied === "ok" && <p className="form-success" role="status">{t("Rapor panoya kopyalandı.")}</p>}
        {copied === "fail" && (
          <div>
            <p className="field-hint">{t("Kopyalanamadı. Metni seçip kopyalayabilirsiniz:")}</p>
            <textarea className="copy-box" readOnly rows={10} value={text} onFocus={(e) => e.currentTarget.select()} />
          </div>
        )}
      </div>
    </div>
  );
}

