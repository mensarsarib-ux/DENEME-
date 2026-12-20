import { useEffect, useState } from "react";
import { locale, t } from "../lib/i18n";
import { PLAN_NAME, switchLabel, type LimitKind } from "../lib/plan";
import { loadProductsCached, PREMIUM_OPTIONS } from "../lib/purchases";
import { trackEvent } from "../lib/tapTrack";

/** Para tutarı, mağazanın para birimiyle (ör. ₺166,67); paketler sayfasındaki hesapla aynı */
function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(locale(), { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  } catch {
    return value.toFixed(2);
  }
}

type Offer = { yearly: string; monthly?: string; perMonth?: string; saving?: number };

/** Görünmez yardımcı: etkinken Premium fiyatlarını önceden ister (sınır penceresi açılınca fiyat hazır olur) */
export function PricePrefetch({ active }: { active: boolean }) {
  useEffect(() => {
    if (active) loadProductsCached().catch(() => undefined);
  }, [active]);
  return null;
}

/**
 * Paket sınırı penceresi. Ücretsiz paketteki kişi yerel uygulamadaysa Premium yıllık teklifi doğrudan burada görür:
 * mağaza fiyatı, "ayda şu kadar", tek dokunuşla satın alma, aylık seçenek ve yasal bağlantılar. Satın alma,
 * paketler sayfasındaki akışla yapılır (doğrulama, kayıt ve "Neden vazgeçtiniz?" aynı kalır). Fiyat alınamazsa
 * ya da teklif uygun değilse eski düzen gösterilir: "Premium'u incele" paketler sayfasını açar.
 */
export default function LimitSheet({
  kind,
  text,
  offer,
  onPlans,
  onBuy,
  onPrivacy,
  onTerms,
  onClose,
}: {
  kind: LimitKind;
  text: string;
  /** Teklif gösterilsin mi (yerel uygulama, ücretsiz paket, işletme sahibi) */
  offer: boolean;
  onPlans: () => void;
  onBuy: (option: "yearly" | "monthly") => void;
  onPrivacy: () => void;
  onTerms: () => void;
  onClose: () => void;
}) {
  const [prices, setPrices] = useState<Offer | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!offer) return;
    let alive = true;
    loadProductsCached()
      .then((products) => {
        if (!alive) return;
        const yearly = products.find((p) => p.identifier === PREMIUM_OPTIONS.yearly);
        const monthly = products.find((p) => p.identifier === PREMIUM_OPTIONS.monthly);
        if (!yearly?.priceString) throw new Error("yillik_yok");
        const y = yearly as { price?: number; currencyCode?: string };
        const m = monthly as { price?: number; currencyCode?: string } | undefined;
        const yearlyOk = typeof y.price === "number" && y.price > 0 && !!y.currencyCode;
        const monthlyOk = !!m && typeof m.price === "number" && m.price > 0 && m.currencyCode === y.currencyCode;
        setPrices({
          yearly: yearly.priceString,
          monthly: monthly?.priceString || undefined,
          perMonth: yearlyOk ? money((y.price as number) / 12, y.currencyCode as string) : undefined,
          saving: yearlyOk && monthlyOk ? Math.round((1 - (y.price as number) / ((m?.price as number) * 12)) * 100) : undefined,
        });
      })
      .catch(() => {
        if (!alive) return;
        // Fiyat gelmediyse teklif yerine eski düğme çıkar; kaç kez olduğu ölçülür
        trackEvent("paket_siniri", `teklif_yok:${kind}`);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [offer, kind]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const showOffer = offer && !failed;

  return (
    <div className="action-backdrop phone-prompt-backdrop" onClick={onClose}>
      <div
        className={`action-sheet is-centered phone-prompt-sheet limit-sheet ${showOffer ? "has-offer" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="limit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="limit-title" className="sheet-title">
          {t("Paket sınırına ulaştınız")}
        </h2>
        <p className="sheet-note">{text}</p>
        {showOffer ? (
          <>
            <section className="paywall-card tone-prem is-yearly limit-offer" aria-label={t("Premium Yıllık")}>
              {prices?.saving !== undefined && prices.saving > 0 && (
                <span className="paywall-badge">{t("EN AVANTAJLI · %{n} TASARRUF", { n: prices.saving })}</span>
              )}
              <div className="paywall-top">
                <div>
                  <h3 className="paywall-name">
                    <svg className="paywall-crown" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
                    </svg>
                    {t("Premium Yıllık")}
                  </h3>
                  <p className="paywall-tag">{t("Yıllık abonelik · 12 ay sınırsız")}</p>
                </div>
                <p className="paywall-price">
                  {prices?.yearly ?? "…"}
                  <small>{t("yıllık")}</small>
                </p>
              </div>
              {prices?.perMonth && <p className="paywall-permonth">{t("Ayda yalnızca {p}", { p: prices.perMonth })}</p>}
              <button
                type="button"
                className="paywall-btn"
                data-track={`limit-teklif-yillik-${kind}`}
                disabled={!prices}
                onClick={() => onBuy("yearly")}
              >
                {prices ? switchLabel(t(PLAN_NAME.premium)) : t("Fiyat bekleniyor…")}
              </button>
              <p className="paywall-assure">
                {t("Yenilemeyi istediğiniz zaman kapatabilirsiniz; ödediğiniz dönemin sonuna kadar Premium devam eder.")}
              </p>
            </section>
            {prices?.monthly && (
              <button type="button" className="paywall-monthly" data-track={`limit-teklif-aylik-${kind}`} onClick={() => onBuy("monthly")}>
                {t("Aylık ödemeyi tercih ederim · {p} / ay", { p: prices.monthly })}
              </button>
            )}
          </>
        ) : (
          <button type="button" className="limit-cta action-btn" data-track={`limit-cta-${kind}`} onClick={onPlans}>
            {t("Premium'u incele")}
          </button>
        )}
        <button type="button" className="help-link" data-track={`limit-vazgec-${kind}`} onClick={onClose}>
          {t("Vazgeç")}
        </button>
        {showOffer && (
          <div className="paywall-links limit-links">
            <button type="button" className="paywall-link" onClick={onPrivacy}>
              {t("Gizlilik politikası")}
            </button>
            <button type="button" className="paywall-link" onClick={onTerms}>
              {t("Kullanım koşulları")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
