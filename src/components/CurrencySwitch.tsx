import { currencyOf } from "../lib/currencies";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";

/**
 * Toplam ekranlarında para birimi seçici: [ ₺ TRY ] [ $ USD ].
 * Yalnızca birden çok para birimi kullanılıyorsa görünür; tek birim kullananlar hiçbir fark görmez.
 */
export default function CurrencySwitch({
  codes,
  value,
  onChange,
}: {
  codes: string[];
  value: string;
  onChange: (code: string) => void;
}) {
  if (codes.length < 2) return null;
  return (
    <div className="currency-switch" role="radiogroup" aria-label={t("Para birimi")}>
      {codes.map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={code === value}
          className={code === value ? "is-active" : ""}
          onClick={() => {
            if (code === value) return;
            haptic("light");
            onChange(code);
          }}
        >
          <span aria-hidden="true">{currencyOf(code).symbol}</span> {code}
        </button>
      ))}
    </div>
  );
}
