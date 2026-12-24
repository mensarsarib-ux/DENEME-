import { useEffect, useRef, useState, type CSSProperties } from "react";
import { haptic } from "../lib/haptics";
import { decimalSeparator } from "../lib/format";
import { locale, t } from "../lib/i18n";

type Op = "+" | "-" | "×" | "÷";
const OPS: Op[] = ["÷", "×", "-", "+"];
const MAX_DIGITS = 12;

/** Tuşlar: dört sütun, beş sıra (üstten alta) */
const KEYS: { key: string; kind: "fn" | "num" | "op" }[] = [
  { key: "back", kind: "fn" }, { key: "AC", kind: "fn" }, { key: "%", kind: "fn" }, { key: "÷", kind: "op" },
  { key: "7", kind: "num" }, { key: "8", kind: "num" }, { key: "9", kind: "num" }, { key: "×", kind: "op" },
  { key: "4", kind: "num" }, { key: "5", kind: "num" }, { key: "6", kind: "num" }, { key: "-", kind: "op" },
  { key: "1", kind: "num" }, { key: "2", kind: "num" }, { key: "3", kind: "num" }, { key: "+", kind: "op" },
  { key: "±", kind: "num" }, { key: "0", kind: "num" }, { key: ",", kind: "num" }, { key: "=", kind: "op" },
];

/** Bir tuşun, çok kısa dokunuşlarda bile basılı görüneceği en az süre (ms) */
const MIN_PRESS_MS = 110;

/** Sayıyı ekranda gösterildiği gibi yazar: binlik ayırıcı ve dilin ondalık işareti */
function show(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: 8 }).format(n);
}

/** Yazılmakta olan sayı ("12,5" gibi; ondalık işareti her zaman virgülle tutulur) ekranda dilin biçimiyle gösterilir */
function showTyped(typed: string): string {
  const negative = typed.startsWith("-");
  const [whole, frac] = (negative ? typed.slice(1) : typed).split(",");
  const grouped = new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(Number(whole || "0"));
  return (negative ? "-" : "") + grouped + (frac !== undefined ? decimalSeparator() + frac : "");
}

const toNumber = (typed: string) => Number(typed.replace(",", ".") || "0");

/** İşlem önceliğiyle hesaplar: önce çarpma ve bölme, sonra toplama ve çıkarma */
function evaluate(nums: number[], ops: Op[]): number {
  const n = [...nums];
  const o = [...ops];
  for (let i = 0; i < o.length; ) {
    if (o[i] === "×" || o[i] === "÷") {
      n.splice(i, 2, o[i] === "×" ? n[i] * n[i + 1] : n[i] / n[i + 1]);
      o.splice(i, 1);
    } else i++;
  }
  let total = n[0];
  for (let i = 0; i < o.length; i++) total = o[i] === "+" ? total + n[i + 1] : total - n[i + 1];
  // Kayan nokta artıkları (0,1 + 0,2 gibi) gösterime yansımasın
  return Math.round(total * 1e8) / 1e8;
}

/**
 * Hesap makinesi: müşteri sayfasının üstünde, alttan gelen yuvarlak tuşlarla açılır; sayfa arkada görünmeye
 * devam eder. Sonuç çıkınca üstte işlem türleri ve EKLE belirir: seçilen türle sonuç kayıt formuna tutar olarak
 * aktarılır. Üstteki boş alana dokununca kapanır.
 */
/** Sonucun aktarılabileceği yer: kayıt türü (SATIŞ, ALIŞ …) ya da formdaki alan (Miktar, Birim fiyat) */
export interface CalcOption {
  id: string;
  /** Ekranda görünen ad (çevrilmiş) */
  label: string;
  /** Seçiliyken kullanılan renk */
  color: string;
}

/** Sayfalardaki yuvarlak "hesap makinesi" düğmesi (toplam satırının altında durur) */
export function CalcButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      className="calc-open"
      data-track="hesap-makinesi"
      aria-label={t("Hesap makinesi")}
      onClick={() => {
        haptic("light");
        (document.activeElement as HTMLElement | null)?.blur();
        onOpen();
      }}
    >
      {/* Tema renginde simge: beyaz gövde, ekran ve tuşlar — bakınca hesap makinesi olduğu anlaşılır */}
      <svg viewBox="0 0 30 30" aria-hidden="true">
        <rect x="4" y="2" width="22" height="26" rx="5" fill="#fff" />
        <rect x="6.6" y="4.8" width="16.8" height="5.2" rx="1.6" fill="currentColor" />
        <circle cx="8.4" cy="13.2" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="12.8" cy="13.2" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="17.2" cy="13.2" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="21.6" cy="13.2" r="1.55" fill="currentColor" />
        <circle cx="8.4" cy="17.6" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="12.8" cy="17.6" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="17.2" cy="17.6" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="21.6" cy="17.6" r="1.55" fill="currentColor" />
        <circle cx="8.4" cy="22" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="12.8" cy="22" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="17.2" cy="22" r="1.55" fill="currentColor" opacity="0.45" />
        <circle cx="21.6" cy="22" r="1.55" fill="currentColor" />
      </svg>
    </button>
  );
}

export default function Calculator({
  options,
  initial,
  groupLabel,
  onUse,
  onClose,
}: {
  /** Sayfaya göre değişir: müşteride kayıt türleri, giderde ÖDENDİ/ÖDENECEK, stokta Miktar/Birim fiyat */
  options: readonly CalcOption[];
  initial: string;
  /** Seçenek grubunun ekran okuyucu adı */
  groupLabel: string;
  /** EKLE: sonuç ve seçilen seçenek kayıt formuna aktarılır */
  onUse: (amount: number, id: string) => void;
  onClose: () => void;
}) {
  // Tamamlanan sayılar ve aralarındaki işlemler; yazılmakta olan sayı ayrı tutulur
  const [nums, setNums] = useState<number[]>([]);
  const [ops, setOps] = useState<Op[]>([]);
  const [typed, setTyped] = useState("");
  // "=" ile bulunan sonuç ve üstte gri yazılan işlem
  const [result, setResult] = useState<number | null>(null);
  const [history, setHistory] = useState("");
  const [kind, setKind] = useState(options.some((o) => o.id === initial) ? initial : (options[0]?.id ?? ""));
  const [down, setDown] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const downAt = useRef(0);
  const releaseTimer = useRef<number>();

  useEffect(() => () => window.clearTimeout(releaseTimer.current), []);

  const expression = nums.map((n, i) => show(n) + (ops[i] ? (ops[i] === "-" ? "−" : ops[i]) : "")).join("") + (typed ? showTyped(typed) : "");
  const main = result !== null ? show(result) : typed ? showTyped(typed) : nums.length ? show(nums[nums.length - 1]) : "0";
  const usable = result !== null && Number.isFinite(result) && result > 0;

  function close() {
    if (closing) return;
    setClosing(true);
    window.setTimeout(onClose, 180);
  }

  function press(key: string) {
    haptic(key === "=" ? "medium" : "light");
    if (key === "AC") {
      setNums([]); setOps([]); setTyped(""); setResult(null); setHistory("");
      return;
    }
    // Sonuç ekrandayken rakam yeni hesap başlatır; işlem tuşu sonuçla devam eder
    if (result !== null) {
      if (OPS.includes(key as Op)) {
        setNums([result]); setOps([key as Op]); setTyped(""); setResult(null); setHistory("");
        return;
      }
      if (key === "=") return;
      if (key === "back") {
        setResult(null); setHistory("");
        return;
      }
      if (key === "%" || key === "±") {
        const next = key === "%" ? result / 100 : -result;
        setResult(Math.round(next * 1e8) / 1e8);
        return;
      }
      setNums([]); setOps([]); setResult(null); setHistory("");
      setTyped(key === "," ? "0," : key);
      return;
    }
    if (/^\d$/.test(key)) {
      if (typed.replace(/[-,]/g, "").length >= MAX_DIGITS) return;
      setTyped(typed === "0" ? key : typed === "-0" ? `-${key}` : typed + key);
      return;
    }
    if (key === ",") {
      if (!typed.includes(",")) setTyped(typed === "" || typed === "-" ? `${typed}0,` : `${typed},`);
      return;
    }
    if (key === "back") {
      if (typed) setTyped(typed.slice(0, -1) === "-" ? "" : typed.slice(0, -1));
      else if (ops.length) {
        // Son işlem silinir; önceki sayı yeniden düzenlenebilir olur
        const last = nums[nums.length - 1];
        setOps(ops.slice(0, -1));
        setNums(nums.slice(0, -1));
        setTyped(String(last).replace(".", ","));
      }
      return;
    }
    if (key === "±") {
      if (typed) setTyped(typed.startsWith("-") ? typed.slice(1) : `-${typed}`);
      return;
    }
    if (key === "%") {
      if (!typed) return;
      const value = toNumber(typed);
      // Toplama ve çıkarmada yüzde, soldaki tutarın yüzdesidir (500 + 10% = 550); diğerlerinde yüzde biri
      const last = ops[ops.length - 1];
      const base = last === "+" || last === "-" ? evaluate(nums, ops.slice(0, -1)) : null;
      const next = base !== null ? (base * value) / 100 : value / 100;
      setTyped(String(Math.round(next * 1e8) / 1e8).replace(".", ","));
      return;
    }
    if (OPS.includes(key as Op)) {
      if (typed) {
        setNums([...nums, toNumber(typed)]); setOps([...ops, key as Op]); setTyped("");
      } else if (ops.length) {
        // Art arda işlem tuşu: son işlem değişir
        setOps([...ops.slice(0, -1), key as Op]);
      } else if (nums.length === 0) {
        setNums([0]); setOps([key as Op]);
      }
      return;
    }
    if (key === "=") {
      if (!ops.length) return;
      const all = typed ? [...nums, toNumber(typed)] : nums;
      const used = typed ? ops : ops.slice(0, -1);
      if (all.length < 2) return;
      setHistory(all.map((n, i) => show(n) + (used[i] ? (used[i] === "-" ? "−" : used[i]) : "")).join(""));
      setResult(evaluate(all, used));
      setNums([]); setOps([]); setTyped("");
    }
  }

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

  // İşaretler çizimdir (yazı tipine bağlı kalmaz): ince çizgili, yuvarlak uçlu
  const ICONS: Record<string, JSX.Element> = {
    back: (
      <svg viewBox="0 0 36 28" className="calc-ic is-back" aria-hidden="true">
        <path d="M12.2 2.5H29a4.5 4.5 0 0 1 4.5 4.5v14a4.5 4.5 0 0 1-4.5 4.5H12.2a4.5 4.5 0 0 1-3.3-1.4L1.9 16.4a3.5 3.5 0 0 1 0-4.8l7-7.7a4.5 4.5 0 0 1 3.3-1.4z" />
        <path d="M15.5 9l10 10M25.5 9l-10 10" />
      </svg>
    ),
    "÷": (
      <svg viewBox="0 0 28 28" className="calc-ic" aria-hidden="true">
        <path d="M2.5 14h23" />
        <circle cx="14" cy="5.2" r="1.9" className="is-dot" />
        <circle cx="14" cy="22.8" r="1.9" className="is-dot" />
      </svg>
    ),
    "×": (
      <svg viewBox="0 0 28 28" className="calc-ic" aria-hidden="true">
        <path d="M5 5l18 18M23 5L5 23" />
      </svg>
    ),
    "-": (
      <svg viewBox="0 0 28 28" className="calc-ic" aria-hidden="true">
        <path d="M2.5 14h23" />
      </svg>
    ),
    "+": (
      <svg viewBox="0 0 28 28" className="calc-ic" aria-hidden="true">
        <path d="M2.5 14h23M14 2.5v23" />
      </svg>
    ),
    "=": (
      <svg viewBox="0 0 28 28" className="calc-ic" aria-hidden="true">
        <path d="M3.5 9.5h21M3.5 18.5h21" />
      </svg>
    ),
    "±": (
      <svg viewBox="0 0 34 30" className="calc-ic is-sign" aria-hidden="true">
        <path d="M2.5 8h11M8 2.5v11M26.5 3L8.5 27M20.5 23.5h11" />
      </svg>
    ),
  };
  const label = (key: string) => ICONS[key] ?? (key === "," ? decimalSeparator() : key);
  const aria = (key: string) =>
    key === "back" ? t("Sil") : key === "AC" ? t("Temizle") : key === "±" ? "+/−" : key === "," ? decimalSeparator() : key;

  return (
    <div className={`calc ${closing ? "is-closing" : ""}`} role="dialog" aria-modal="true" aria-label={t("Hesap makinesi")}>
      {/* Üstteki boş alan: dokununca kapanır; müşteri sayfası arkada görünür */}
      <button type="button" className="calc-away" aria-label={t("Kapat")} onClick={close} />
      <div className="calc-panel">
        {usable && (
          <div className="calc-use">
            <div className="calc-kinds" role="tablist" aria-label={groupLabel}>
              {options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="tab"
                  aria-selected={kind === o.id}
                  className={kind === o.id ? "is-active" : ""}
                  style={{ "--tab-accent": o.color } as CSSProperties}
                  onClick={() => {
                    haptic("light");
                    setKind(o.id);
                  }}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="calc-add"
              onClick={() => {
                haptic("success");
                onUse(result!, kind);
              }}
            >
              {t("EKLE")}
            </button>
          </div>
        )}
        <div className="calc-display" aria-live="polite">
          <span className="calc-history">{result !== null ? history : ops.length ? expression : "\u00a0"}</span>
          <strong className={main.length > 11 ? "is-long" : main.length > 8 ? "is-mid" : ""}>{main}</strong>
        </div>
        <div className="calc-keys">
          {KEYS.map(({ key, kind: k }, i) => (
            <button
              key={key}
              type="button"
              aria-label={aria(key)}
              className={`calc-key is-${k} ${down === key ? "is-down" : ""} ${
                k === "op" && key !== "=" && result === null && !typed && ops[ops.length - 1] === key ? "is-armed" : ""
              }`}
              style={{ "--i": i } as CSSProperties}
              {...gesture(key)}
            >
              {label(key)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
