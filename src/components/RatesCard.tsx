import { useState } from "react";
import { currencyOf } from "../lib/currencies";
import { parseAmount } from "../lib/amount";
import { rateText } from "../lib/fx";
import { currencyName, locale, t } from "../lib/i18n";
import CurrencySheet from "./CurrencySheet";

/**
 * Ayarlar › Para birimi: sabit kurlar. Döviz cinsinden hesapların toplamları, kasa ve raporlar
 * bu kurlarla ana para birimine çevrilir. Kullanılan dövizler her zaman listelenir.
 */
export default function RatesCard({
  main,
  rates,
  used,
  onChange,
}: {
  main: string;
  rates: Record<string, number>;
  /** Hesaplarda ya da ürünlerde kullanılan dövizler */
  used: string[];
  onChange: (rates: Record<string, number>) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [extra, setExtra] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const codes = [...new Set([...used, ...Object.keys(rates), ...extra])].filter((c) => c !== main);
  const mainSym = currencyOf(main).symbol;

  function commit(code: string, text: string) {
    const v = parseAmount(text.trim());
    if (v === null || v <= 0) return;
    onChange({ ...rates, [code]: v });
  }

  return (
    <section className="card" aria-label={t("Döviz kurları")}>
      <h2 className="card-title">{t("Döviz kurları")}</h2>
      {codes.length === 0 ? (
        <p className="field-hint">
          {t("Müşteri, tedarikçi ya da ürün eklerken farklı bir para birimi seçerseniz kuru burada görünür.")}
        </p>
      ) : (
        <ul className="rate-list">
          {codes.map((code) => {
            const c = currencyOf(code);
            const draft = drafts[code] ?? (rates[code] ? rateText(rates[code], locale()) : "");
            const parsed = parseAmount(draft.trim());
            const missing = !rates[code];
            return (
              <li key={code} className={`rate-item ${missing ? "is-missing" : ""}`}>
                <span className="currency-badge" aria-hidden="true">{c.symbol}</span>
                <span className="setting-text">
                  <strong>{c.flag} {currencyName(c.code, c.name)}</strong>
                  <small>{missing ? t("Kur girilmedi; toplamlarda 1:1 sayılır") : `1 ${c.code} = ${rateText(rates[code], locale())} ${mainSym}`}</small>
                </span>
                <span className="rate-input">
                  <input
                    aria-label={t("{code} kuru", { code: c.code })}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0,00"
                    value={draft}
                    aria-invalid={draft.trim() !== "" && (parsed === null || parsed <= 0) ? true : undefined}
                    onChange={(e) => setDrafts((d) => ({ ...d, [code]: e.target.value }))}
                    onBlur={(e) => commit(code, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                  />
                  <span>{mainSym}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="action-btn is-center" onClick={() => setAdding(true)}>
        {t("Kur ekle")}
      </button>
      <p className="field-hint">
        {t("Kurlar sabittir, internetten güncellenmez. Değiştirdiğinizde tüm toplamlar ve raporlar yeni kurla hesaplanır; hesapların kendi tutarları değişmez.")}
      </p>
      {adding && (
        <CurrencySheet
          value={main}
          onPick={(code) => {
            if (code !== main) setExtra((x) => [...x, code]);
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  );
}
