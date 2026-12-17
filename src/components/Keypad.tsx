import { useEffect, useRef, useState } from "react";
import { haptic } from "../lib/haptics";
import { decimalSeparator } from "../lib/format";
import { t } from "../lib/i18n";
import { Svg } from "./Icon";

const MAX_LENGTH = 14;

/** Bir tuşun, çok kısa dokunuşlarda bile görünür kalacağı en az süre (ms) */
const MIN_PRESS_MS = 110;

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Tutar girişi için ekran tuş takımı. Değer "12,50" gibi metin olarak tutulur; ondalık tuşunda dilin
 * ayırıcısı görünür (İngilizcede "."). `decimals` 0 ise (yen, won gibi kuruşsuz para birimi) ondalık girilmez.
 */
export default function Keypad({
  value,
  onChange,
  decimals = 2,
}: {
  value: string;
  onChange: (next: string) => void;
  decimals?: 0 | 2 | 3;
}) {
  // Basılı görünen tuş: iOS'ta olduğu gibi basınca anında, bırakınca yavaşça söner
  const [down, setDown] = useState<string | null>(null);
  const downAt = useRef(0);
  const releaseTimer = useRef<number>();

  // Karakter basılma anında girer (Apple klavyesi gibi); tıklama beklenmez
  const gesture = (key: string) => ({
    onPointerDown: () => {
      window.clearTimeout(releaseTimer.current);
      downAt.current = performance.now();
      setDown(key);
      press(key);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
  });

  function release() {
    const wait = Math.max(0, MIN_PRESS_MS - (performance.now() - downAt.current));
    window.clearTimeout(releaseTimer.current);
    releaseTimer.current = window.setTimeout(() => setDown(null), wait);
  }

  function press(key: string) {
    haptic("light");
    if (key === "back") {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === ",") {
      if (decimals === 0 || value.includes(",")) return;
      onChange(value === "" ? "0," : `${value},`);
      return;
    }
    if (value.length >= MAX_LENGTH) return;
    const fraction = value.split(",")[1];
    if (fraction !== undefined && fraction.length >= decimals) return;
    // Baştaki gereksiz sıfırı kaldır: "0" + "5" → "5"
    onChange(value === "0" ? key : value + key);
  }

  // Bilgisayarda fiziksel klavye: tuş takımı açıkken rakamlar, virgül/nokta ve silme tuşu tutara yazılır
  // (açıklama gibi bir yazı alanındayken klavye o alana yazar)
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (!rootRef.current?.closest(".keypad-wrap")?.classList.contains("is-open")) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.closest("input, textarea, select") || target.isContentEditable)) return;
      const key = event.key;
      const mapped = /^[0-9]$/.test(key) ? key : key === "," || key === "." ? "," : key === "Backspace" ? "back" : null;
      if (!mapped) return;
      event.preventDefault();
      press(mapped);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <div className="keypad" ref={rootRef} role="group" aria-label={t("Tuş takımı")}>
      {DIGITS.map((key) => (
        <button
          key={key}
          type="button"
          className={down === key ? "is-down" : undefined}
          {...gesture(key)}
          onClick={(e) => e.detail === 0 && press(key)}
        >
          <span className="key-num">{key}</span>
        </button>
      ))}
      <button
        type="button"
        className={`key-fn ${down === "," ? "is-down" : ""}`}
        aria-label={t("Virgül")}
        disabled={decimals === 0}
        {...gesture(",")}
        onClick={(e) => e.detail === 0 && press(",")}
      >
        <span className="key-num">{decimals === 0 ? "" : decimalSeparator()}</span>
      </button>
      <button
        type="button"
        className={down === "0" ? "is-down" : undefined}
        {...gesture("0")}
        onClick={(e) => e.detail === 0 && press("0")}
      >
        <span className="key-num">0</span>
      </button>
      <button
        type="button"
        className={`key-fn ${down === "back" ? "is-down" : ""}`}
        aria-label={t("Sil")}
        {...gesture("back")}
        onClick={(e) => e.detail === 0 && press("back")}
      >
        <Svg d="M20 6H9l-5 6 5 6h11zM13 10l4 4M17 10l-4 4" />
      </button>
    </div>
  );
}
