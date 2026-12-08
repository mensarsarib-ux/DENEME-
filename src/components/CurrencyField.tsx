import { useState } from "react";
import { currencyOf } from "../lib/currencies";
import { currencyCode } from "../lib/format";
import { currencyName, t } from "../lib/i18n";
import CurrencySheet from "./CurrencySheet";

/**
 * Formlarda para birimi seçimi (müşteri, tedarikçi, ürün). Ana para birimiyle açılır.
 * Kur yoktur: döviz cinsinden hesabın tutarları kendi biriminde kalır ve kendi içinde toplanır.
 */
export default function CurrencyField({
  id,
  value,
  onChange,
  locked,
  hint,
}: {
  /** Her zaman gösterilen açıklama (verilmezse yalnızca döviz seçilince genel açıklama çıkar) */
  hint?: string;
  id: string;
  /** Seçili para birimi (ana para birimi de olabilir) */
  value: string;
  onChange: (code: string) => void;
  /** İşlemi olan hesapta para birimi değiştirilemez (tutarlar yanlış birimde okunur) */
  locked?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const main = currencyCode();
  const c = currencyOf(value);
  return (
    <div className="field">
      <label htmlFor={id}>{t("Para birimi")}</label>
      <button id={id} type="button" className="currency-current is-field" disabled={locked} onClick={() => setPicking(true)}>
        <span className="currency-badge" aria-hidden="true">{c.symbol}</span>
        <span className="setting-text">
          <strong>{c.flag} {currencyName(c.code, c.name)}</strong>
          <small>{c.code}{value === main ? ` · ${t("Ana para birimi")}` : ""}</small>
        </span>
        {!locked && <span className="drawer-chevron" aria-hidden="true">›</span>}
      </button>
      {locked ? (
        <p className="field-hint">{t("İşlem olduğu için para birimi değiştirilemez.")}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : (
        value !== main && (
          <p className="field-hint">
            {t("Tutarlar {code} olarak tutulur ve çevrilmez. Raporlar ve kasa her para birimini ayrı gösterir.", { code: c.code })}
          </p>
        )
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
    </div>
  );
}
