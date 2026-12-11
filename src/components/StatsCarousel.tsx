import { useRef, useState } from "react";
import type { Customer, Transaction } from "../data/mock";
import FlowChart from "./FlowChart";
import ColumnChart from "./ColumnChart";
import ReceivablePie from "./ReceivablePie";
import AgingChart from "./AgingChart";

const PAGES = 4;

/**
 * Özet istatistik: yana kaydırılabilir dört sayfa, önem sırasıyla: nakit akışı (giren/çıkan para), satış·alış
 * trendi (sütunlar), geciken alacaklar ve en çok alacağı olan müşteriler.
 * Alanın yüksekliği değişmez; nokta göstergeleri kartın altına, üst üste biner.
 */
export default function StatsCarousel({
  transactions,
  parties,
  expenseIds,
}: {
  transactions: Transaction[];
  parties: Customer[];
  /** Gider kalemleri: nakit akışında çıkan paraya dahil, satış·alış ve alacak grafiklerine karışmaz */
  expenseIds?: Set<string>;
}) {
  const trade = expenseIds?.size ? transactions.filter((tx) => !expenseIds.has(tx.customerId)) : transactions;
  const tradeParties = expenseIds?.size ? parties.filter((p) => !expenseIds.has(p.id)) : parties;
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  return (
    <div className="stats-carousel">
      <div className="stats-track" ref={track} onScroll={onScroll}>
        <div className="stats-slide">
          <FlowChart transactions={transactions} />
        </div>
        <div className="stats-slide">
          <ColumnChart transactions={trade} />
        </div>
        <div className="stats-slide">
          <AgingChart parties={tradeParties} transactions={trade} />
        </div>
        <div className="stats-slide">
          <ReceivablePie parties={tradeParties} transactions={trade} />
        </div>
      </div>
      <div className="stats-dots" aria-hidden="true">
        {Array.from({ length: PAGES }, (_, i) => (
          <span key={i} className={`stats-dot ${i === index ? "is-on" : ""}`} />
        ))}
      </div>
    </div>
  );
}
