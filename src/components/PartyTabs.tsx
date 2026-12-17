import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
} from "react";
import { haptic } from "../lib/haptics";
import { money } from "../lib/format";
import { Svg } from "./Icon";
import { t, locale } from "../lib/i18n";

export interface TabInfo {
  id: string;
  name: string;
  count: number;
  total: number;
  /** Stok sekmesi: kayıt yerine ürün sayısı ve stok değeri gösterilir */
  stock?: boolean;
  /** Gider sekmesi: kalem sayısı ve bu ayın gider toplamı gösterilir */
  expense?: boolean;
}

/** Sekme kartındaki alt satır: kayıt/ürün/kalem sayısı ve tutar */
function tabMeta(tab: TabInfo): string {
  if (tab.stock) return `${t("{n} ürün", { n: tab.count })} · ${money.format(tab.total)}`;
  if (tab.expense) return `${t("{n} kalem", { n: tab.count })} · ${t("bu ay {amount}", { amount: money.format(tab.total) })}`;
  return `${t("{n} kayıt", { n: tab.count })} · ${money.format(tab.total)}`;
}

/** Yeni sekmenin türü */
export type TabType = "cari" | "stock" | "expense";

const MAX_NAME = 24;
/** Basılı tutma süresi (ms) ve bu süre boyunca izin verilen parmak kayması (px) */
const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 8;
/** Pencere açıldıktan sonra bu süre boyunca tıklamalar yok sayılır (ms) */
const OPEN_GUARD_MS = 450;

type Dialog =
  | { type: "choose" }
  | { type: "create"; kind: TabType }
  | { type: "menu" | "rename" | "confirm"; tab: TabInfo };

/**
 * Müşteriler, Tedarikçiler ve kullanıcının açtığı sekmeler.
 * Dokununca sekmeye geçilir, basılı tutunca Düzenle / Sil seçenekleri açılır.
 * Satırın sonundaki + (sağa kaydırınca görünür) yeni sekme ekler.
 */
export default function PartyTabs({
  tabs,
  active,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  tabs: TabInfo[];
  active: string;
  onSelect: (id: string) => void;
  /** Yeni sekme adı (doğrulanmış) ve türü ile çağrılır */
  onCreate: (name: string, kind: TabType) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [name, setName] = useState("");
  const [pressingId, setPressingId] = useState<string | null>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  // Sekme satırı ekrana sığmıyorsa iki yanda ok düğmeleri (fareyle kaydırılamayan bilgisayarda gerekli)
  const stripRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft);
      setEdges({ start: pos > 2, end: pos < max - 2 });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [tabs.length]);
  function scrollStrip(direction: 1 | -1) {
    const el = stripRef.current;
    if (!el) return;
    haptic("light");
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: (rtl ? -direction : direction) * el.clientWidth * 0.75, behavior: "smooth" });
  }
  const pressTimer = useRef<number | null>(null);
  const pressOrigin = useRef({ x: 0, y: 0 });
  // Basılı tutma menüyü açtıysa, ardından gelen "click" sekmeye geçmesin
  const longPressed = useRef(false);
  // Basılı tutma menüyü açarken parmak hâlâ ekrandadır; parmak kalkınca telefonun
  // ürettiği "click" yeni açılan pencereye düşüp onu kapatmasın diye zaman tutulur
  const dialogOpenedAt = useRef(0);

  // Çok sekme olunca seçili sekme görünür alana kaydırılır
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  // Pencereler Esc ile kapanır
  useEffect(() => {
    if (!dialog) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDialog();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dialog]);

  useEffect(() => cancelTimer, []);

  function cancelTimer() {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  }

  /** Basılı tutma veya sağ tıkla açılan menü; açılış anı korumaya kaydedilir */
  function openMenu(tab: TabInfo) {
    dialogOpenedAt.current = Date.now();
    setDialog({ type: "menu", tab });
  }

  function startPress(event: PointerEvent, tab: TabInfo) {
    // Yeni dokunuş başlarken önceki basılı tutma işareti sıfırlanır
    longPressed.current = false;
    if (event.button !== 0) return;
    pressOrigin.current = { x: event.clientX, y: event.clientY };
    cancelTimer();
    setPressingId(tab.id);
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      longPressed.current = true;
      setPressingId(null);
      haptic("medium");
      openMenu(tab);
    }, LONG_PRESS_MS);
  }

  /** Parmak kayarsa (satır kaydırılıyorsa) basılı tutma iptal olur */
  function movePress(event: PointerEvent) {
    if (pressTimer.current === null) return;
    const { x, y } = pressOrigin.current;
    if (Math.hypot(event.clientX - x, event.clientY - y) > MOVE_TOLERANCE) {
      endPress();
    }
  }

  function endPress() {
    cancelTimer();
    setPressingId(null);
  }

  function closeDialog() {
    setDialog(null);
    setName("");
  }

  const trimmed = name.trim();
  const lower = trimmed.toLocaleLowerCase(locale());
  const editingId = dialog && dialog.type === "rename" ? dialog.tab.id : null;
  // Aynı isimde başka bir sekme olamaz (düzenlenen sekmenin kendisi hariç)
  const duplicate =
    trimmed !== "" &&
    tabs.some(
      (t) =>
        t.id !== editingId && t.name.toLocaleLowerCase(locale()) === lower,
    );
  const canSubmit =
    trimmed !== "" &&
    !duplicate &&
    !(dialog?.type === "rename" && trimmed === dialog.tab.name);

  function submitName(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || !dialog) return;
    if (dialog.type === "create") onCreate(trimmed, dialog.kind);
    else if (dialog.type === "rename") onRename(dialog.tab.id, trimmed);
    closeDialog();
  }

  return (
    <>
      <div className="party-bar">
        {edges.start && (
          <button type="button" className="party-scroll is-start" aria-label={t("Geri")} onClick={() => scrollStrip(-1)}>
            ‹
          </button>
        )}
        {edges.end && (
          <button type="button" className="party-scroll is-end" aria-label={t("İleri")} onClick={() => scrollStrip(1)}>
            ›
          </button>
        )}
        <div className="party-tabs" ref={stripRef} role="tablist" aria-label={t("Cari hesaplar")}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              ref={tab.id === active ? activeRef : undefined}
              role="tab"
              aria-selected={active === tab.id}
              aria-haspopup="menu"
              title={t("Düzenlemek veya silmek için basılı tutun")}
              className={`party-tab ${active === tab.id ? "is-active" : ""} ${pressingId === tab.id ? "is-pressing" : ""}`}
              onPointerDown={(e) => startPress(e, tab)}
              onPointerMove={movePress}
              onPointerUp={endPress}
              onPointerLeave={endPress}
              onPointerCancel={endPress}
              onContextMenu={(e) => {
                // Sağ tık, klavyedeki menü tuşu ve bazı telefonlardaki uzun basma
                e.preventDefault();
                endPress();
                longPressed.current = true;
                haptic("medium");
                openMenu(tab);
              }}
              onClick={() => {
                if (longPressed.current) {
                  longPressed.current = false;
                  return;
                }
                haptic("light");
                onSelect(tab.id);
              }}
            >
              <span className="party-tab-label">
                <span className="party-tab-name">{t(tab.name)}</span>
                {active !== tab.id && (
                  <span className="party-chevron" aria-hidden="true">
                    ›
                  </span>
                )}
              </span>
              <span className="party-tab-meta">{tabMeta(tab)}</span>
            </button>
          ))}
          {/* Sekme satırının sonunda: sağa kaydırınca görünür */}
          <button
            className="party-add"
            type="button"
            aria-label={t("Yeni sekme ekle")}
            onClick={() => {
              haptic("light");
              setName("");
              setDialog({ type: "choose" });
            }}
          >
            +
          </button>
        </div>
      </div>

      {dialog && (
        <div
          className={`action-backdrop ${dialog.type === "create" || dialog.type === "rename" ? "is-top" : ""}`}
          onClickCapture={(e) => {
            if (Date.now() - dialogOpenedAt.current < OPEN_GUARD_MS) {
              e.stopPropagation();
              e.preventDefault();
            }
          }}
          onClick={closeDialog}
        >
          {/* Basılı tutunca açılan seçenekler */}
          {dialog.type === "menu" && (
            <div
              className="action-sheet"
              role="dialog"
              aria-label={t("Sekme seçenekleri")}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="action-handle" aria-hidden="true" />
              <div className="action-summary">
                <strong>{t(dialog.tab.name)}</strong>
                <span className="party-tab-meta">{tabMeta(dialog.tab)}</span>
              </div>
              <button
                className="action-btn"
                type="button"
                onClick={() => {
                  setName(dialog.tab.name);
                  setDialog({ type: "rename", tab: dialog.tab });
                }}
              >
                <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
                {t("Düzenle")}
              </button>
              <button
                className="action-btn is-danger"
                type="button"
                onClick={() => setDialog({ type: "confirm", tab: dialog.tab })}
              >
                <Svg d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                {t("Sil")}
              </button>
              <button
                className="action-btn is-cancel"
                type="button"
                onClick={closeDialog}
              >
                {t("Vazgeç")}
              </button>
            </div>
          )}

          {/* Silmeden önce onay */}
          {dialog.type === "confirm" && (
            <div
              className="action-sheet"
              role="alertdialog"
              aria-label={t("Silme onayı")}
              aria-describedby="confirm-text"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="action-handle" aria-hidden="true" />
              <h2 className="sheet-title">{t("Silmek istediğinize emin misiniz?")}</h2>
              <p className="sheet-note" id="confirm-text">
                {dialog.tab.stock
                  ? t("“{name}” sekmesi, içindeki {n} ürün ve tüm stok hareketleri silinecek. Müşteri ve tedarikçi hesaplarına işlenmiş tutarlar silinmez. Bu işlem geri alınamaz.", { name: t(dialog.tab.name), n: dialog.tab.count })
                  : dialog.tab.expense
                  ? t("“{name}” sekmesi, içindeki {n} gider kalemi ve tüm gider kayıtları silinecek. Kasadan yapılan gider ödemeleri de silineceği için kasa bakiyesi değişir. Bu işlem geri alınamaz.", { name: t(dialog.tab.name), n: dialog.tab.count })
                  : dialog.tab.id === "customer"
                  ? t("“{name}” sekmesindeki {n} kayıt ve bu kayıtlara ait tüm işlemler silinecek. Ana ekranın parçası olduğu için sekme boş olarak kalacak. Bu işlem geri alınamaz.", { name: t(dialog.tab.name), n: dialog.tab.count })
                  : t("“{name}” sekmesi, içindeki {n} kayıt ve bu kayıtlara ait tüm işlemler silinecek. Bu işlem geri alınamaz.", { name: t(dialog.tab.name), n: dialog.tab.count })}
              </p>
              <button
                className="danger-btn"
                type="button"
                onClick={() => {
                  haptic("warning");
                  onDelete(dialog.tab.id);
                  closeDialog();
                }}
              >
                {t("EVET, SİL")}
              </button>
              <button
                className="action-btn is-cancel"
                type="button"
                autoFocus
                onClick={closeDialog}
              >
                {t("Vazgeç")}
              </button>
            </div>
          )}

          {/* "+": önce sekmenin türü sorulur */}
          {dialog.type === "choose" && (
            <div className="action-sheet" role="dialog" aria-label={t("Ne eklemek istiyorsunuz?")} onClick={(e) => e.stopPropagation()}>
              <div className="action-handle" aria-hidden="true" />
              <h2 className="sheet-title">{t("Ne eklemek istiyorsunuz?")}</h2>
              <button
                type="button"
                className="share-option"
                onClick={() => {
                  setName("");
                  setDialog({ type: "create", kind: "cari" });
                }}
              >
                <Svg d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M16 14a5 5 0 0 1 5 5" />
                <span>
                  <strong>{t("Cari hesap sekmesi")}</strong>
                  <small>{t("Borç ve alacak takibi; örneğin Bayiler, Ortaklar")}</small>
                </span>
              </button>
              <button
                type="button"
                className="share-option"
                onClick={() => {
                  setName(t("Stok"));
                  setDialog({ type: "create", kind: "stock" });
                }}
              >
                <Svg d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" />
                <span>
                  <strong>{t("Stok sekmesi")}</strong>
                  <small>{t("Ürünleriniz, eldeki miktar, stok alış ve satışları")}</small>
                </span>
              </button>
              <button
                type="button"
                className="share-option"
                onClick={() => {
                  setName(t("Giderler"));
                  setDialog({ type: "create", kind: "expense" });
                }}
              >
                <Svg d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3" />
                <span>
                  <strong>{t("Gider sekmesi")}</strong>
                  <small>{t("Kira, fatura, maaş gibi işletme giderleri")}</small>
                </span>
              </button>
              <button className="action-btn is-cancel" type="button" onClick={closeDialog}>
                {t("Vazgeç")}
              </button>
            </div>
          )}

          {/* Yeni sekme ve sekme adı düzenleme */}
          {(dialog.type === "create" || dialog.type === "rename") && (
            <form
              className="action-sheet"
              role="dialog"
              aria-label={dialog.type === "create" ? t("Yeni sekme") : t("Sekmeyi düzenle")}
              onClick={(e) => e.stopPropagation()}
              onSubmit={submitName}
              noValidate
            >
              <div className="action-handle" aria-hidden="true" />
              <h2 className="sheet-title">
                {dialog.type === "create"
                  ? dialog.kind === "stock"
                    ? t("Yeni stok sekmesi")
                    : dialog.kind === "expense"
                      ? t("Yeni gider sekmesi")
                      : t("Yeni sekme")
                  : t("Sekmeyi düzenle")}
              </h2>
              <p className="sheet-note">
                {dialog.type === "create" && dialog.kind === "stock"
                  ? t("Stok sekmesini adlandırın; örneğin Stok, Hammadde, Ürünler.")
                  : dialog.type === "create" && dialog.kind === "expense"
                  ? t("Gider sekmesini adlandırın; örneğin Giderler, Dükkan giderleri.")
                  : dialog.type === "create"
                  ? t("Kendi sekmenizi adlandırın; örneğin Vergi Giderleri.")
                  : t("Sekmenin yeni adını yazın. Kayıtlar ve işlemler aynen kalır.")}
              </p>
              <div className="field">
                <label htmlFor="tab-name">{t("Sekme adı")}</label>
                <input
                  id="tab-name"
                  autoFocus
                  autoComplete="off"
                  maxLength={MAX_NAME}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={duplicate ? true : undefined}
                  aria-describedby={duplicate ? "tab-error" : undefined}
                />
                {duplicate && (
                  <p className="form-error" id="tab-error" role="alert">
                    {t("Bu isimde bir sekme zaten var.")}
                  </p>
                )}
              </div>
              <button className="primary-btn" type="submit" disabled={!canSubmit}>
                {dialog.type === "create" ? t("SEKME OLUŞTUR") : t("KAYDET")}
              </button>
              <button
                className="action-btn is-cancel"
                type="button"
                onClick={closeDialog}
              >
                {t("Vazgeç")}
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
