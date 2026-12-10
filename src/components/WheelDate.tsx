import { useEffect, useLayoutEffect, useRef } from "react";
import { hapticTick } from "../lib/haptics";
import { locale, t } from "../lib/i18n";

/** Bir satırın yüksekliği (px); tekerlekte beş satır görünür, ortadaki seçilidir */
const ITEM = 36;
const VISIBLE = 5;
const MIN_YEAR = 1990;
/** Satırlar silindir üzerindeymiş gibi döner: ortadan her satır uzaklığında bu kadar derece */
const TILT = 21;

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Bugünün tarihi YYYY-MM-DD biçiminde */
export function todayIso(): string {
  const n = new Date();
  return toIso(n.getFullYear(), n.getMonth() + 1, n.getDate());
}

/** "YYYY-MM-DDTHH:mm" değerini parçalarına ayırır (saat yoksa 00:00) */
export function splitStamp(value: string): { y: number; m: number; d: number; h: number; min: number } {
  const [date, time = "00:00"] = value.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return { y, m, d, h: h || 0, min: min || 0 };
}

/** Ekranda gösterilen tarih-saat: "1 Ara 2026 · 09:30" (dile göre) */
export function stampText(value: string, withTime = true): string {
  const { y, m, d, h, min } = splitStamp(value);
  const date = new Date(y, m - 1, d).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
  return withTime ? `${date} · ${pad(h)}:${pad(min)}` : date;
}

/**
 * Tek bir tekerlek sütunu. Parmakla kaydırılır, ortadaki satır seçilir.
 * Satırlar kaydırırken silindir gibi eğilir ve solar; her satır geçişinde kısa bir tık titreşimi verilir.
 * Bir satıra dokununca o satır ortaya döner.
 */
function Wheel({
  items,
  selected,
  label,
  className = "",
  onPick,
}: {
  items: { value: number; text: string }[];
  selected: number;
  label: string;
  className?: string;
  onPick: (value: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number>();
  const frame = useRef<number>();
  /** Son tık verilen satır: aynı satırda tekrar titreşmesin */
  const lastTick = useRef(-1);
  /** Kod tekerleği kendisi kaydırırken tık ve seçim yapılmaz */
  const programmatic = useRef(false);
  const index = Math.max(0, items.findIndex((i) => i.value === selected));

  /** Her satırın eğimini ve saydamlığını ortadaki konuma göre ayarlar */
  const paint = () => {
    const el = ref.current;
    if (!el) return;
    const center = el.scrollTop / ITEM;
    const rows = el.querySelectorAll<HTMLElement>(".wheel-item");
    rows.forEach((row, k) => {
      const dist = k - center;
      const abs = Math.abs(dist);
      if (abs > 3.2) {
        row.style.opacity = "0";
        return;
      }
      row.style.transform = `rotateX(${(-dist * TILT).toFixed(2)}deg) scale(${(1 - Math.min(abs, 3) * 0.04).toFixed(3)})`;
      row.style.opacity = String(Math.max(0.12, 1 - abs * 0.32));
      row.classList.toggle("is-sel", abs < 0.5);
    });
    const near = Math.round(center);
    if (near !== lastTick.current) {
      if (lastTick.current !== -1 && !programmatic.current) hapticTick();
      lastTick.current = near;
    }
  };

  // Dışarıdan değer değişince (ör. ay değişince gün sınırı) tekerleği o satıra getir
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Math.abs(el.scrollTop - index * ITEM) > 1) {
      programmatic.current = true;
      el.scrollTop = index * ITEM;
      lastTick.current = index;
      window.setTimeout(() => {
        programmatic.current = false;
      }, 80);
    }
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, items.length]);

  useEffect(
    () => () => {
      window.clearTimeout(settle.current);
      if (frame.current) cancelAnimationFrame(frame.current);
    },
    [],
  );

  function onScroll() {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(paint);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el || programmatic.current) return;
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM)));
      if (items[i].value !== selected) onPick(items[i].value);
    }, 110);
  }

  function jump(k: number) {
    ref.current?.scrollTo({ top: k * ITEM, behavior: "smooth" });
  }

  return (
    <div className={`wheel-col ${className}`} ref={ref} role="listbox" aria-label={label} onScroll={onScroll}>
      <div className="wheel-pad" />
      {items.map((it, k) => (
        <div
          key={it.value}
          role="option"
          aria-selected={it.value === selected}
          className="wheel-item"
          onClick={() => jump(k)}
        >
          {it.text}
        </div>
      ))}
      <div className="wheel-pad" />
    </div>
  );
}

/**
 * Tekerlekli tarih ve saat seçici (iOS saat seçicisi gibi): gün, ay, yıl ve isteğe bağlı saat, dakika.
 * Değer "YYYY-MM-DDTHH:mm" biçimindedir. En fazla bugünün tarihine kadar seçilebilir (gelecek gün yok).
 */
export default function WheelDate({
  value,
  onChange,
  withTime = true,
  max = todayIso(),
}: {
  value: string;
  onChange: (stamp: string) => void;
  withTime?: boolean;
  /** En geç seçilebilecek gün (YYYY-MM-DD) */
  max?: string;
}) {
  const { y, m, d, h, min } = splitStamp(value);
  const [maxY, maxM, maxD] = max.split("-").map(Number);

  const set = (ny: number, nm: number, nd: number, nh = h, nmin = min): void => {
    const last = new Date(ny, nm, 0).getDate();
    let day = toIso(ny, nm, Math.min(nd, last));
    if (day > max) day = max;
    onChange(`${day}T${pad(nh)}:${pad(nmin)}`);
  };

  const monthName = (mo: number) => new Date(2000, mo - 1, 1).toLocaleDateString(locale(), { month: "short" });
  // Bu ayın gelecek günleri gösterilmez
  const lastDay = y === maxY && m === maxM ? maxD : new Date(y, m, 0).getDate();
  const days = range(1, lastDay).map((v) => ({ value: v, text: String(v) }));
  const months = range(1, y === maxY ? maxM : 12).map((v) => ({ value: v, text: monthName(v) }));
  const years = range(MIN_YEAR, maxY).map((v) => ({ value: v, text: String(v) }));
  const hours = range(0, 23).map((v) => ({ value: v, text: pad(v) }));
  const minutes = range(0, 59).map((v) => ({ value: v, text: pad(v) }));

  return (
    <div className={`wheel-drum ${withTime ? "has-time" : ""}`} style={{ height: ITEM * VISIBLE }}>
      <div className="wheel-band" aria-hidden="true" />
      <Wheel className="is-day" label={t("Gün")} items={days} selected={d} onPick={(v) => set(y, m, v)} />
      <Wheel className="is-month" label={t("Ay")} items={months} selected={m} onPick={(v) => set(y, v, d)} />
      <Wheel className="is-year" label={t("Yıl")} items={years} selected={y} onPick={(v) => set(v, m, d)} />
      {withTime && (
        <>
          <span className="wheel-gap" aria-hidden="true" />
          <Wheel className="is-hour" label="HH" items={hours} selected={h} onPick={(v) => set(y, m, d, v, min)} />
          <span className="wheel-colon" aria-hidden="true">:</span>
          <Wheel className="is-minute" label="MM" items={minutes} selected={min} onPick={(v) => set(y, m, d, h, v)} />
        </>
      )}
    </div>
  );
}
