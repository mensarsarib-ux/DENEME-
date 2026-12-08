import { CURRENCIES } from "../lib/currencies";
import { currencyName, t } from "../lib/i18n";
import { haptic } from "../lib/haptics";

/** Para birimi seçme kartı (ayarlar, yeni müşteri/tedarikçi, yeni ürün) */
export default function CurrencySheet({
  value,
  onPick,
  onClose,
  title = t("Para birimi seç"),
}: {
  value: string;
  onPick: (code: string) => void;
  onClose: () => void;
  title?: string;
}) {
  return (
    <div className="action-backdrop" onClick={onClose}>
      <div className="action-sheet currency-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="action-handle" aria-hidden="true" />
        <h2 className="sheet-title">{title}</h2>
        <ul className="currency-list">
          {CURRENCIES.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                className={`currency-option ${c.code === value ? "is-active" : ""}`}
                aria-pressed={c.code === value}
                onClick={() => {
                  haptic("success");
                  onPick(c.code);
                }}
              >
                <span className="currency-badge" aria-hidden="true">{c.symbol}</span>
                <span className="setting-text">
                  <strong>{c.flag} {currencyName(c.code, c.name)}</strong>
                  <small>{c.code}</small>
                </span>
                {c.code === value && <span className="currency-check" aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
