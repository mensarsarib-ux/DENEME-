import { useState, type FormEvent } from "react";
import { UNITS, type Product } from "../data/stock";
import { parseAmount } from "../lib/amount";
import { t } from "../lib/i18n";
import { Svg } from "./Icon";
import CurrencyField, { initialRateText, rateValue } from "./CurrencyField";
import { currencyCode } from "../lib/format";
import { rateOf } from "../lib/fx";

/** Ürün kutusu simgesi (stok sekmesi ve ürün sayfalarında) */
export const BOX_ICON = "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10";

/** "12,5" gibi metni sayıya çevirir; boşsa undefined, geçersizse null */
function numberOrEmpty(text: string): number | undefined | null {
  const s = text.trim();
  if (!s) return undefined;
  const v = parseAmount(s);
  return v === null || v < 0 ? null : v;
}

const asText = (v?: number) => (v === undefined || v === null ? "" : String(v).replace(".", ","));

/**
 * Yeni ürün ve ürün düzenleme. Açılış miktarı yalnızca yeni üründe sorulur; girilirse DEVİR hareketi yazılır.
 */
export default function NewProductPage({
  tabId,
  tabName,
  existingNames,
  initial,
  locked,
  onSave,
  onBack,
}: {
  /** Hareketi olan üründe para birimi değiştirilemez */
  locked?: boolean;
  tabId: string;
  tabName: string;
  existingNames: string[];
  initial?: Product;
  /** opening: yeni üründe girilen açılış miktarı (DEVİR) */
  onSave: (product: Product, opening?: number, rate?: number) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [unit, setUnit] = useState(initial?.unit ?? "adet");
  const [buy, setBuy] = useState(asText(initial?.buyPrice));
  const [sell, setSell] = useState(asText(initial?.sellPrice));
  const [critical, setCritical] = useState(asText(initial?.critical));
  const [opening, setOpening] = useState("");
  const [note, setNote] = useState(initial?.note ?? "");
  const [currency, setCurrency] = useState(initial?.currency || currencyCode());
  const [rate, setRate] = useState(() => initialRateText(rateOf(initial?.currency || currencyCode())));
  const rateV = rateValue(currency, rate);

  const trimmed = name.trim();
  const lower = trimmed.toLocaleLowerCase("tr-TR");
  const duplicate = trimmed !== "" && existingNames.some((n) => n.toLocaleLowerCase("tr-TR") === lower);
  const buyV = numberOrEmpty(buy);
  const sellV = numberOrEmpty(sell);
  const criticalV = numberOrEmpty(critical);
  const openingV = numberOrEmpty(opening);
  const invalid = buyV === null || sellV === null || criticalV === null || openingV === null;
  const canSave = trimmed !== "" && !duplicate && !invalid && rateV !== null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    const product: Product = {
      id: initial?.id ?? `pr${Date.now()}`,
      tabId: initial?.tabId ?? tabId,
      name: trimmed,
      unit,
      ...(buyV !== undefined && buyV !== null ? { buyPrice: buyV } : {}),
      ...(sellV !== undefined && sellV !== null ? { sellPrice: sellV } : {}),
      ...(criticalV !== undefined && criticalV !== null ? { critical: criticalV } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(currency !== currencyCode() ? { currency } : {}),
    };
    onSave(product, !initial && openingV ? openingV : undefined, currency !== currencyCode() ? rateV ?? undefined : undefined);
  }

  return (
    <div className="cust-page">
      <header className="cust-header">
        <button className="round-btn" data-back aria-label={t("Geri")} onClick={onBack}>
          <Svg d="M15 5l-7 7 7 7" />
        </button>
        <div className="cust-title">
          <span className="cust-avatar" aria-hidden="true">
            <Svg d={BOX_ICON} />
          </span>
          <div className="cust-name">
            <strong>{initial ? t("Ürünü düzenle") : t("Yeni ürün")}</strong>
            <small>{initial ? initial.name : t(tabName)}</small>
          </div>
        </div>
        <button className="header-add" type="submit" form="product-form" disabled={!canSave}>
          {initial ? t("KAYDET") : t("EKLE")}
        </button>
      </header>

      <form id="product-form" className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="product-name">{t("Ürün adı *")}</label>
          <input
            id="product-name"
            autoFocus={!initial}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={duplicate ? true : undefined}
          />
          {duplicate && (
            <p className="form-error" role="alert">
              {t("Bu isimde bir ürün zaten var.")}
            </p>
          )}
        </div>

        <div className="field">
          <span className="field-label">{t("Birim")}</span>
          <div className="unit-grid" role="radiogroup" aria-label={t("Birim")}>
            {UNITS.map((u) => (
              <button
                key={u.id}
                type="button"
                role="radio"
                aria-checked={unit === u.id}
                className={unit === u.id ? "is-active" : ""}
                onClick={() => setUnit(u.id)}
              >
                {t(u.label)}
              </button>
            ))}
          </div>
        </div>

        <CurrencyField
          id="product-currency"
          value={currency}
          onChange={(code) => {
            setCurrency(code);
            setRate(initialRateText(rateOf(code)));
          }}
          rate={rate}
          onRate={setRate}
          locked={locked}
        />

        <div className="field-row">
          <div className="field">
            <label htmlFor="product-buy">{t("Alış fiyatı")}</label>
            <input id="product-buy" inputMode="decimal" autoComplete="off" value={buy} onChange={(e) => setBuy(e.target.value)} aria-invalid={buyV === null ? true : undefined} />
          </div>
          <div className="field">
            <label htmlFor="product-sell">{t("Satış fiyatı")}</label>
            <input id="product-sell" inputMode="decimal" autoComplete="off" value={sell} onChange={(e) => setSell(e.target.value)} aria-invalid={sellV === null ? true : undefined} />
          </div>
        </div>
        <p className="field-hint">{t("Fiyatlar stok girişinde öneri olarak gelir; her işlemde değiştirebilirsiniz.")}</p>

        <div className="field-row">
          {!initial && (
            <div className="field">
              <label htmlFor="product-opening">{t("Eldeki miktar")}</label>
              <input id="product-opening" inputMode="decimal" autoComplete="off" value={opening} onChange={(e) => setOpening(e.target.value)} aria-invalid={openingV === null ? true : undefined} />
            </div>
          )}
          <div className="field">
            <label htmlFor="product-critical">{t("Kritik seviye")}</label>
            <input id="product-critical" inputMode="decimal" autoComplete="off" value={critical} onChange={(e) => setCritical(e.target.value)} aria-invalid={criticalV === null ? true : undefined} />
          </div>
        </div>
        <p className="field-hint">
          {initial
            ? t("Stok bu seviyeye düşünce listede kırmızı görünür.")
            : t("Eldeki miktar açılış (devir) olarak yazılır. Stok kritik seviyeye düşünce listede kırmızı görünür.")}
        </p>

        <div className="field">
          <label htmlFor="product-note">{t("Not")}</label>
          <textarea id="product-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </div>
  );
}
