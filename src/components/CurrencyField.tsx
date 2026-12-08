import { useState } from "react";
import { currencyOf } from "../lib/currencies";
import { currencyCode } from "../lib/format";
import { rateText } from "../lib/fx";
import { currencyName, locale, t } from "../lib/i18n";
import { parseAmount } from "../lib/amount";
import CurrencySheet from "./CurrencySheet";

/** Kur alanının ilk değeri: kayıtlı kur varsa o, yoksa boş */
export const initialRateText = (rate: number | undefined) => (rate ? rateText(rate, locale()) : "");

/**
 * Formlarda para birimi seçimi. Ana para biriminden farklı seçilince sabit kur sorulur:
 * "1 USD = … ₺". Kur ayarlara kaydedilir; toplamlar ve raporlar bu kurla ana para birimine çevrilir.
 */
export default function CurrencyField({
  id,
  value,
  onChange,
  rate,
  onRate,
  locked,
}: {
  id: string;
  /** Seçili para birimi (ana para birimi de olabilir) */
  value: string;
  onChange: (code: string) => void;
  rate: string;
  onRate: (text: string) => void;
  /** Düzenlemede işlemleri olan hesapta para birimi değiştirilemez (tutarlar yanlış okunur) */
  locked?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const main = currencyCode();
  const c = currencyOf(value);
  const foreign = value !== main;
  const parsed = rate.trim() === "" ? undefined : parseAmount(rate);
  const bad = foreign && (parsed === null || parsed === undefined || parsed <= 0);
  return (
    <>
      <div className="field">
        <label htmlFor={id}>{t("Para birimi")}</label>
        <button
          id={id}
          type="button"
          className="currency-current is-field"
          disabled={locked}
          onClick={() => setPicking(true)}
        >
          <span className="currency-badge" aria-hidden="true">{c.symbol}</span>
          <span className="setting-text">
            <strong>{c.flag} {currencyName(c.code, c.name)}</strong>
            <small>{c.code}{value === main ? ` · ${t("Ana para birimi")}` : ""}</small>
          </span>
          {!locked && <span className="drawer-chevron" aria-hidden="true">›</span>}
        </button>
        {locked && <p className="field-hint">{t("Bu hesapta işlem olduğu için para birimi değiştirilemez.")}</p>}
      </div>
      {foreign && (
        <div className="field">
          <label htmlFor={`${id}-rate`}>{t("Sabit kur")}</label>
          <div className="rate-row">
            <span>1 {c.code} =</span>
            <input
              id={`${id}-rate`}
              inputMode="decimal"
              autoComplete="off"
              value={rate}
              placeholder="0,00"
              onChange={(e) => onRate(e.target.value)}
              aria-invalid={bad && rate.trim() !== "" ? true : undefined}
            />
            <span>{currencyOf(main).symbol}</span>
          </div>
          <p className="field-hint">
            {t("Toplamlar, kasa ve raporlar bu kurla {main} olarak hesaplanır. Kuru daha sonra Ayarlar › Para birimi bölümünden değiştirebilirsiniz.", { main: main })}
          </p>
        </div>
      )}
      {picking && (
        <CurrencySheet
          value={value}
          onPick={(code) => {
            onChange(code);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}

/** Formdan gelen kur metni geçerli mi (ana para biriminde kur gerekmez) */
export function rateValue(code: string, text: string): number | null {
  if (code === currencyCode()) return 1;
  const v = parseAmount(text);
  return v !== null && v > 0 ? v : null;
}
