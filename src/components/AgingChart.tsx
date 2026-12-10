import type { Customer, Transaction } from "../data/mock";
import { AGING_LABELS, receivableAging } from "../lib/aging";
import { money } from "../lib/format";
import { t } from "../lib/i18n";
import { FlowRow } from "./FlowChart";

const TONES = ["in", "return", "discount", "out"] as const;

/**
 * Geciken alacaklar: müşterilerin ödenmemiş borçları kaç gündür bekliyor (0–30, 31–60, 61–90, 90+ gün).
 * Bugün itibarıyladır; dönem seçilmez. En uzun bekleyen borçlu altta yazılır.
 */
export default function AgingChart({ parties, transactions }: { parties: Customer[]; transactions: Transaction[] }) {
  const aging = receivableAging(parties, transactions);
  const max = Math.max(...aging.buckets, 1);
  const late = aging.buckets[3];
  return (
    <div className="chart-card month-card aging-card" aria-label={t("Geciken alacaklar")}>
      <div className="month-head">
        <div className="month-title-block">
          <span className="month-mode">{t("GECİKEN ALACAKLAR")}</span>
          <span className="aging-sub">{t("Ödenmemiş borçların yaşı")}</span>
        </div>
        <div className="month-net">
          <span className="month-net-label">{t("TOPLAM ALACAK")}</span>
          <strong>{money.format(aging.total)}</strong>
        </div>
      </div>
      {aging.total === 0 ? (
        <p className="month-note">{t("Henüz alacak yok.")}</p>
      ) : (
        <>
          <div className="flow-rows is-aging">
            {aging.buckets.map((value, i) => (
              <FlowRow key={i} label={t("{range} GÜN", { range: AGING_LABELS[i] })} value={value} max={max} tone={TONES[i]} />
            ))}
          </div>
          <p className={`month-note ${late > 0 ? "is-warn" : ""}`}>
            {aging.oldest && aging.oldest.days > 30
              ? t("En eski borç: {name} · {n} gün", { name: aging.oldest.name, n: aging.oldest.days })
              : t("Tüm alacaklar son 30 gün içinde.")}
          </p>
        </>
      )}
    </div>
  );
}
