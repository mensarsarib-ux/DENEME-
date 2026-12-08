import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Customer, Group } from "../data/mock";
import {
  ENTRY_KINDS,
  formatQty,
  hasParty,
  hasPrice,
  isCritical,
  moveSign,
  movesOf,
  qtyOf,
  unitShort,
  type Product,
  type StockKind,
  type StockMove,
} from "../data/stock";
import { parseAmount } from "../lib/amount";
import { formatDateTime, money } from "../lib/format";
import { currencyOf } from "../lib/currencies";
import { currencyOfParty } from "../lib/fx";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { findMatch } from "../lib/search";
import { useKeyboardLift } from "../lib/useKeyboardLift";
import Keypad from "./Keypad";
import { BOX_ICON } from "./NewProductPage";
import { Svg } from "./Icon";

/** Stok hareketlerinin renkleri (satış ve alış cari ekranıyla aynı) */
export const STOCK_ACCENT: Record<StockKind, { color: string; fill: string; glow: string }> = {
  SATIŞ: { color: "#3c8fd9", fill: "#3c8fd9", glow: "rgba(60, 143, 217, 0.55)" },
  ALIŞ: { color: "#e4574a", fill: "#e4574a", glow: "rgba(228, 87, 74, 0.55)" },
  GİRİŞ: { color: "#3fbf82", fill: "#3fbf82", glow: "rgba(63, 191, 130, 0.55)" },
  ÇIKIŞ: { color: "#f0913f", fill: "#e07f2c", glow: "rgba(240, 145, 63, 0.55)" },
  DEVİR: { color: "#a786f2", fill: "#8f6be8", glow: "rgba(167, 134, 242, 0.55)" },
  SAYIM: { color: "#2bb3b1", fill: "#1f9e9c", glow: "rgba(43, 179, 177, 0.55)" },
  FİRE: { color: "#f0913f", fill: "#e07f2c", glow: "rgba(240, 145, 63, 0.55)" },
};

/** Ekranda görünen tür adı */
const KIND_LABEL: Record<StockKind, string> = {
  SATIŞ: "SATIŞ",
  ALIŞ: "ALIŞ",
  GİRİŞ: "GİRİŞ",
  ÇIKIŞ: "ÇIKIŞ",
  // Kayıtta DEVİR olarak durur (eski kayıtlar bozulmasın), ekranda BAŞLANGIÇ yazar
  DEVİR: "BAŞLANGIÇ",
  SAYIM: "SAYIM",
  FİRE: "FİRE",
};

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

const asText = (v?: number) => (v ? String(v).replace(".", ",") : "");

/** Seçim penceresi: kime satıldı / kimden alındı */
type Picker = { kind: "SATIŞ" | "ALIŞ"; then: "save" | "set" } | null;

export default function ProductPage({
  product,
  moves,
  parties,
  groups,
  onSaveMove,
  onUpdateMove,
  onDeleteMove,
  onQuickAddParty,
  onOpenParty,
  onEdit,
  onDelete,
  onBack,
}: {
  product: Product;
  /** Tüm stok hareketleri (bu ürününkiler süzülür) */
  moves: StockMove[];
  parties: Customer[];
  groups: Group[];
  /** Yeni hareket: partyId doluysa App cari hesaba SATIŞ/ALIŞ işlemi de yazar */
  onSaveMove: (move: StockMove) => void;
  onUpdateMove: (move: StockMove) => void;
  onDeleteMove: (id: string) => void;
  /** Seçim penceresinden yeni müşteri/tedarikçi; paket sınırı doluysa null */
  onQuickAddParty: (kind: "customer" | "supplier", name: string) => Customer | null;
  onOpenParty: (id: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onBack: () => void;
}) {
  const unit = unitShort(product.unit);
  const [kind, setKind] = useState<StockKind>("SATIŞ");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState(asText(product.sellPrice));
  // Fiyat elle değiştirilmediyse tür değişince kartın fiyatı önerilir
  const [priceTouched, setPriceTouched] = useState(false);
  const [field, setField] = useState<"qty" | "price">("qty");
  const [dir, setDir] = useState<1 | -1 | null>(null);
  // undefined: henüz sorulmadı, null: cariye işlenmeyecek, string: seçilen kişi
  const [partyId, setPartyId] = useState<string | null | undefined>(undefined);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [dateValue, setDateValue] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<StockMove | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [picker, setPicker] = useState<Picker>(null);
  const [menu, setMenu] = useState(false);
  const [confirmProduct, setConfirmProduct] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  // Stok eksiye düşecekse kaydetmeden önce sorulur
  const [pendingMove, setPendingMove] = useState<{ move: StockMove; after: number } | null>(null);
  const entryRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  useKeyboardLift(entryRef);

  useEffect(() => {
    const timer = window.setTimeout(() => setKeypadOpen(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => setConfirmingDelete(false), [selected]);
  useEffect(() => {
    if (!keypadOpen) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest("[data-keep-keypad]")) return;
      const dock = entryRef.current;
      if (dock && !dock.contains(target)) setKeypadOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [keypadOpen]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !toolsRef.current?.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  const history = movesOf(moves, product.id);
  const stock = qtyOf(moves, product.id);
  const qtyV = parseAmount(qty);
  const priceV = parseAmount(price);
  const withPrice = hasPrice(kind);
  const total = qtyV && priceV && withPrice ? qtyV * priceV : 0;
  const partyName = (id?: string | null) => (id ? parties.find((p) => p.id === id)?.name ?? t("Silinmiş kayıt") : "");
  // Fiyatın para birimi: cari hesaba işlenecekse o hesabın birimi (kur yoktur), değilse ürünün birimi
  const productCode = currencyOfParty(product.currency);
  const partyCode = (id: string) => currencyOfParty(parties.find((p) => p.id === id)?.currency);
  const priceCode = typeof partyId === "string" ? partyCode(partyId) : productCode;
  const moveCode = (m: StockMove) => m.currency || productCode;
  // Cariye işlenecekse fiyat şart; değilse isteğe bağlı
  const needsPriceNow = hasParty(kind) && typeof partyId === "string";
  const canSave =
    qtyV !== null &&
    qtyV > 0 &&
    (kind !== "SAYIM" || dir !== null) &&
    (!needsPriceNow || (priceV !== null && priceV > 0));

  /** Karttaki fiyat yalnızca ürünün para biriminde önerilir */
  function defaultPrice(k: StockKind, code = productCode): string {
    if (code !== productCode) return "";
    if (k === "SATIŞ") return asText(product.sellPrice);
    if (k === "ALIŞ" || k === "DEVİR") return asText(product.buyPrice);
    return "";
  }

  function chooseKind(k: StockKind) {
    haptic("light");
    if (k === kind) return;
    setKind(k);
    setDir(null);
    if (!editingId) setPartyId(undefined);
    if (!priceTouched) setPrice(defaultPrice(k));
    if (!hasPrice(k)) setField("qty");
  }

  function reset() {
    setQty("");
    setPrice(defaultPrice(kind, productCode));
    setPriceTouched(false);
    setField("qty");
    setDir(null);
    setPartyId(undefined);
    setDescription("");
    setDateValue(null);
    setEditingId(null);
  }

  function build(forParty: string | null | undefined): StockMove | null {
    if (qtyV === null || qtyV <= 0) return null;
    const p = withPrice && priceV && priceV > 0 ? priceV : undefined;
    const code = hasParty(kind) && typeof forParty === "string" ? partyCode(forParty) : productCode;
    return {
      id: editingId ?? `sm${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: product.id,
      kind,
      qty: qtyV,
      ...(kind === "SAYIM" && dir ? { dir } : {}),
      ...(p ? { price: p } : {}),
      ...(p && code !== productCode ? { currency: code } : {}),
      date: dateValue ? new Date(dateValue).toISOString() : new Date().toISOString(),
      description: description.trim(),
      ...(hasParty(kind) && forParty ? { partyId: forParty } : {}),
    };
  }

  /** EKLE: satış ve alışta kişi henüz seçilmediyse önce sorulur */
  function save(forParty: string | null | undefined = partyId) {
    if (!canSave && forParty === partyId) return;
    if (hasParty(kind) && forParty === undefined && !editingId) {
      setPicker({ kind: kind as "SATIŞ" | "ALIŞ", then: "save" });
      return;
    }
    // Cariye işlenecekse fiyat şart; hesap başka para birimindeyse fiyat o birimde elle girilir (öneri kullanılmaz)
    const code = typeof forParty === "string" ? partyCode(forParty) : productCode;
    const priceOk = !!(priceV && priceV > 0) && (code === productCode || priceTouched);
    if (hasParty(kind) && typeof forParty === "string" && !priceOk) {
      setPartyId(forParty);
      if (!priceTouched) setPrice(defaultPrice(kind, code));
      setField("price");
      setKeypadOpen(true);
      return;
    }
    const move = build(forParty);
    if (!move) return;
    // Stok eksiye düşecekse uyarılır ama engellenmez (sayım her zaman tam olmaz)
    const before = editingId ? stock - (() => {
      const old = history.find((m) => m.id === editingId);
      return old ? moveSign(old) * old.qty : 0;
    })() : stock;
    const after = before + moveSign(move) * move.qty;
    if (after < 0 && moveSign(move) < 0) {
      setPendingMove({ move, after });
      return;
    }
    commit(move);
  }

  function commit(move: StockMove) {
    haptic("success");
    if (editingId) {
      const old = history.find((m) => m.id === editingId);
      onUpdateMove({ ...move, partyId: old?.partyId, txId: old?.txId });
    } else onSaveMove(move);
    setJustAdded(move.id);
    reset();
  }

  function startEdit(m: StockMove) {
    setEditingId(m.id);
    setKind(m.kind);
    setQty(asText(m.qty));
    setPrice(asText(m.price));
    setPriceTouched(true);
    setDir(m.dir ?? null);
    setPartyId(m.partyId ?? null);
    setDescription(m.description);
    setDateValue(toLocalInput(m.date));
    setSelected(null);
    setField("qty");
    setKeypadOpen(true);
  }

  const accent = STOCK_ACCENT[kind];
  const critical = isCritical(product, stock);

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
            <strong>{product.name}</strong>
            <small className={critical ? "is-critical" : ""}>
              {t("Stokta {q} {u}", { q: formatQty(stock), u: unit })}
              {product.sellPrice ? ` · ${t("Satış")} ${money.format(product.sellPrice, product.currency)}` : ""}
            </small>
          </div>
        </div>
        <div className="cust-tools" ref={toolsRef}>
          <button
            aria-label={t("Düzenle menüsü")}
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => {
              haptic("light");
              setMenu((m) => !m);
            }}
          >
            <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
          </button>
          {menu && (
            <div className="tools-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit(); }}>
                <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
                {t("Düzenle")}
              </button>
              <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); setConfirmProduct(true); }}>
                <Svg d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                {t("Sil")}
              </button>
            </div>
          )}
        </div>
      </header>

      <ul className="tx-list">
        {history.map((m) => {
          const sign = moveSign(m);
          return (
            <li key={m.id} className={`tx ${justAdded === m.id ? "is-new" : ""} ${editingId === m.id ? "is-editing" : ""}`}>
              <button
                className="tx-hit"
                type="button"
                aria-label={t("{type} işlemi için seçenekler", { type: t(KIND_LABEL[m.kind]) })}
                onClick={() => {
                  if (keypadOpen) {
                    setKeypadOpen(false);
                    return;
                  }
                  setSelected(m);
                }}
              >
                <div className="tx-info">
                  <div className="tx-meta">
                    <strong style={{ color: STOCK_ACCENT[m.kind].color }}>{t(KIND_LABEL[m.kind])}</strong>
                    <span>{formatDateTime(m.date)}</span>
                    {m.partyId && <span className="tx-account">{partyName(m.partyId)}</span>}
                  </div>
                  {(m.description || m.price) && (
                    <p>
                      {m.price ? `${formatQty(m.qty)} × ${money.format(m.price, moveCode(m))} = ${money.format(m.qty * m.price, moveCode(m))}` : ""}
                      {m.price && m.description ? " · " : ""}
                      {m.description}
                    </p>
                  )}
                </div>
                <span className={`tx-amount ${sign < 0 ? "is-debt" : "is-in"}`}>
                  {sign < 0 ? "−" : "+"}
                  {formatQty(m.qty)} {unit}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {history.length === 0 && <p className="tx-empty">{t("Henüz stok hareketi yok.")}</p>}

      <div className="tx-total">
        <span>{t("STOK")}</span>
        <strong className={critical ? "is-critical" : ""}>
          {formatQty(stock)} {unit}
        </strong>
      </div>

      <div ref={entryRef} className={`entry-dock ${keypadOpen ? "is-keypad-open" : ""} ${typing ? "is-typing" : ""}`}>
        <section
          className="entry"
          style={{ "--accent": accent.color, "--accent-fill": accent.fill } as CSSProperties}
        >
          {editingId && (
            <div className="entry-editing">
              <span>{t("İŞLEMİ DÜZENLE")}</span>
              <button type="button" onClick={reset}>
                {t("Vazgeç")}
              </button>
            </div>
          )}

          {(keypadOpen || typing) && (
            <>
              <div className="entry-field">
                {dateValue ? (
                  <input type="datetime-local" aria-label={t("Tarih")} value={dateValue} onChange={(e) => setDateValue(e.target.value)} />
                ) : (
                  <button className="entry-placeholder" type="button" onClick={() => setDateValue(toLocalInput(new Date().toISOString()))}>
                    {t("Tarih: şimdi")}
                  </button>
                )}
              </div>
              <div className="entry-desc">
                <textarea
                  placeholder={t("Açıklama")}
                  aria-label={t("Açıklama")}
                  rows={1}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onFocus={() => {
                    setTyping(true);
                    setKeypadOpen(false);
                  }}
                  onBlur={() => setTyping(false)}
                />
              </div>
            </>
          )}

          <div className={`stock-fields ${withPrice ? "" : "is-single"}`}>
            <button
              type="button"
              className={`stock-field ${field === "qty" ? "is-active" : ""}`}
              aria-label={t("Miktar")}
              onClick={() => {
                setField("qty");
                setKeypadOpen(true);
              }}
            >
              <small>{t("Miktar ({u})", { u: unit })}</small>
              <span className={qty ? "" : "is-empty"}>{qty || "0"}</span>
            </button>
            {withPrice && (
              <button
                type="button"
                className={`stock-field ${field === "price" ? "is-active" : ""}`}
                aria-label={t("Birim fiyat")}
                onClick={() => {
                  setField("price");
                  setKeypadOpen(true);
                }}
              >
                <small>{t("Birim fiyat")} ({currencyOf(priceCode).symbol})</small>
                <span className={price ? "" : "is-empty"}>{price || "0"}</span>
              </button>
            )}
          </div>

          <div className="entry-amount">
            <button className="entry-icon" type="button" aria-label={t("Tuş takımını aç")} onClick={() => setKeypadOpen((o) => !o)}>
              <Svg d="M6 3h12v18H6zM9 7h6M9 11h1M12 11h1M15 11h1M9 15h1M12 15h1M15 15h1" />
            </button>
            <div className="stock-summary">
              {hasParty(kind) && (
                <button
                  type="button"
                  className="stock-party"
                  disabled={!!editingId}
                  onClick={() => setPicker({ kind: kind as "SATIŞ" | "ALIŞ", then: "set" })}
                >
                  {typeof partyId === "string"
                    ? partyName(partyId)
                    : partyId === null
                      ? t("Cariye işlenmeyecek")
                      : kind === "SATIŞ"
                        ? t("Müşteri seç ›")
                        : t("Tedarikçi seç ›")}
                </button>
              )}
              {!hasParty(kind) && <span className="stock-note">{t("Yalnızca stok değişir; müşteri ve kasa etkilenmez")}</span>}
              {withPrice && <strong>{money.format(total, priceCode)}</strong>}
            </div>
            <button
              className="save-btn"
              type="button"
              disabled={!canSave}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => save()}
            >
              {editingId ? t("GÜNCELLE") : t("EKLE")}
            </button>
          </div>

          {kind === "SAYIM" && (
            <div className="entry-dirs" role="radiogroup" aria-label={t("Yön")}>
              {([
                [1, t("Fazla çıktı (+)")],
                [-1, t("Eksik çıktı (−)")],
              ] as const).map(([d, label]) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={dir === d}
                  className={dir === d ? "is-active" : ""}
                  onClick={() => {
                    haptic("light");
                    setDir(d);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="entry-tabs is-fit" role="tablist" aria-label={t("İşlem türü")}>
            {/* Eski bir SAYIM/FİRE kaydı düzenlenirken kendi türü de sekmelerde görünür */}
            {(ENTRY_KINDS.includes(kind) ? ENTRY_KINDS : [...ENTRY_KINDS, kind]).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={kind === k}
                className={kind === k ? "is-active" : ""}
                disabled={!!editingId && k !== kind}
                style={{ "--tab-accent": STOCK_ACCENT[k].color, "--tab-glow": STOCK_ACCENT[k].glow } as CSSProperties}
                onClick={() => chooseKind(k)}
              >
                {t(KIND_LABEL[k])}
              </button>
            ))}
          </div>
        </section>

        <div className={`keypad-wrap ${keypadOpen ? "is-open" : ""}`} aria-hidden={!keypadOpen}>
          <div className="keypad-inner">
            <Keypad
              value={field === "qty" ? qty : price}
              onChange={(v) => {
                if (field === "qty") setQty(v);
                else {
                  setPrice(v);
                  setPriceTouched(true);
                }
              }}
            />
          </div>
        </div>
      </div>

      {picker && (
        <PartyPicker
          kind={picker.kind}
          parties={parties}
          groups={groups}
          onQuickAdd={onQuickAddParty}
          onPick={(id) => {
            const then = picker.then;
            setPicker(null);
            setPartyId(id);
            if (!priceTouched) setPrice(defaultPrice(kind, typeof id === "string" ? partyCode(id) : productCode));
            if (then === "save") save(id);
          }}
          onClose={() => setPicker(null)}
        />
      )}

      {selected && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setSelected(null)}>
          <div className="action-sheet" role="dialog" aria-label={t("İşlem seçenekleri")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <div className="action-summary">
              <div className="tx-meta">
                <strong style={{ color: STOCK_ACCENT[selected.kind].color }}>{t(KIND_LABEL[selected.kind])}</strong>
                <span>{formatDateTime(selected.date)}</span>
              </div>
              <span className={`tx-amount ${moveSign(selected) < 0 ? "is-debt" : "is-in"}`}>
                {moveSign(selected) < 0 ? "−" : "+"}
                {formatQty(selected.qty)} {unit}
              </span>
            </div>
            {selected.txId && selected.partyId && (
              <p className="sheet-note">
                {selected.kind === "SATIŞ"
                  ? t("{name} hesabına satış olarak işlendi. Düzenleme ve silme o hesaba da yansır.", { name: partyName(selected.partyId) })
                  : t("{name} hesabına alış olarak işlendi. Düzenleme ve silme o hesaba da yansır.", { name: partyName(selected.partyId) })}
              </p>
            )}
            {confirmingDelete ? (
              <>
                <p className="sheet-note">{t("Bu işlemi silmek istediğinize emin misiniz?")}</p>
                <button
                  className="danger-btn"
                  type="button"
                  onClick={() => {
                    haptic("warning");
                    onDeleteMove(selected.id);
                    if (editingId === selected.id) reset();
                    setSelected(null);
                  }}
                >
                  {t("EVET, SİL")}
                </button>
                <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setConfirmingDelete(false)}>
                  {t("Vazgeç")}
                </button>
              </>
            ) : (
              <>
                <button className="action-btn" type="button" onClick={() => startEdit(selected)}>
                  <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
                  {t("Düzenle")}
                </button>
                {selected.partyId && parties.some((p) => p.id === selected.partyId) && (
                  <button
                    className="action-btn"
                    type="button"
                    onClick={() => {
                      const id = selected.partyId!;
                      setSelected(null);
                      onOpenParty(id);
                    }}
                  >
                    <Svg d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
                    {t("Hesabı aç: {name}", { name: partyName(selected.partyId) })}
                  </button>
                )}
                <button
                  className="action-btn is-danger"
                  type="button"
                  onClick={() => {
                    haptic("warning");
                    setConfirmingDelete(true);
                  }}
                >
                  <Svg d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                  {t("Sil")}
                </button>
                <button className="action-btn is-cancel" type="button" onClick={() => setSelected(null)}>
                  {t("Vazgeç")}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {pendingMove && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setPendingMove(null)}>
          <div className="action-sheet is-centered" role="alertdialog" aria-label={t("Stok eksiye düşüyor")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Stok eksiye düşüyor")}</h2>
            <p className="sheet-note">
              {t("Stok {q} {u} olacak (eksiye düşüyor). Yine de kaydedilsin mi?", { q: formatQty(pendingMove.after), u: unit })}
            </p>
            <button
              className="primary-btn"
              type="button"
              onClick={() => {
                const m = pendingMove.move;
                setPendingMove(null);
                commit(m);
              }}
            >
              {t("YİNE DE KAYDET")}
            </button>
            <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setPendingMove(null)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}

      {confirmProduct && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setConfirmProduct(false)}>
          <div className="action-sheet is-centered" role="alertdialog" aria-label={t("Silme onayı")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{product.name}</h2>
            <p className="sheet-note">
              {t("Ürün ve tüm stok hareketleri silinecek. Müşteri ve tedarikçi hesaplarına işlenmiş tutarlar silinmez. Bu işlem geri alınamaz.")}
            </p>
            <button
              className="danger-btn"
              type="button"
              onClick={() => {
                haptic("warning");
                onDelete();
              }}
            >
              {t("EVET, SİL")}
            </button>
            <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setConfirmProduct(false)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Satışta müşteri, alışta tedarikçi seçimi; arama, hızlı ekleme ve "cariye işleme" seçeneği */
function PartyPicker({
  kind,
  parties,
  groups,
  onQuickAdd,
  onPick,
  onClose,
}: {
  kind: "SATIŞ" | "ALIŞ";
  parties: Customer[];
  groups: Group[];
  onQuickAdd: (kind: "customer" | "supplier", name: string) => Customer | null;
  onPick: (id: string | null) => void;
  onClose: () => void;
}) {
  const primary = kind === "SATIŞ" ? "customer" : "supplier";
  const [tab, setTab] = useState<string>(primary);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const searching = query.trim() !== "";
  const list = parties
    .filter((p) => !p.archived && (searching ? findMatch(p.name, query) !== null : p.kind === tab))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const tabOrder = [primary, ...groups.map((g) => g.id).filter((id) => id !== primary)];
  const groupName = (id: string) => t(groups.find((g) => g.id === id)?.name ?? "");
  const trimmed = newName.trim();
  const exists = parties.some((p) => p.kind === primary && p.name.toLocaleLowerCase("tr-TR") === trimmed.toLocaleLowerCase("tr-TR"));

  return (
    <div className="action-backdrop" data-keep-keypad onClick={onClose}>
      <div className="action-sheet party-picker" role="dialog" aria-label={kind === "SATIŞ" ? t("Kime satıldı?") : t("Kimden alındı?")} onClick={(e) => e.stopPropagation()}>
        <div className="action-handle" aria-hidden="true" />
        <h2 className="sheet-title">{kind === "SATIŞ" ? t("Kime satıldı?") : t("Kimden alındı?")}</h2>
        <p className="sheet-note">
          {kind === "SATIŞ"
            ? t("Seçtiğiniz müşterinin hesabına satış tutarı borç olarak yazılır.")
            : t("Seçtiğiniz tedarikçinin hesabına alış tutarı yazılır.")}
        </p>
        <div className="search-field picker-search" role="search">
          <Svg d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3" />
          <input type="search" autoComplete="off" placeholder={t("Ara")} aria-label={t("Ara")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {!searching && (
          <div className="picker-tabs" role="tablist">
            {tabOrder.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>
                {groupName(id)}
              </button>
            ))}
          </div>
        )}
        <ul className="picker-list">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p.id)}>
                <span>{p.name}</span>
                {searching && <small>{groupName(p.kind)}</small>}
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="picker-empty">{searching ? t("Eşleşen kayıt yok.") : t("Bu sekmede kayıt yok.")}</li>}
        </ul>
        {adding ? (
          <form
            className="picker-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!trimmed || exists) return;
              const created = onQuickAdd(primary, trimmed);
              if (created) onPick(created.id);
            }}
          >
            <input autoFocus autoComplete="off" placeholder={kind === "SATIŞ" ? t("Müşteri adı") : t("Tedarikçi adı")} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button className="primary-btn" type="submit" disabled={!trimmed || exists}>
              {t("EKLE")}
            </button>
            {exists && <p className="form-error">{t("Bu isimde bir kayıt zaten var.")}</p>}
          </form>
        ) : (
          <button type="button" className="action-btn" onClick={() => setAdding(true)}>
            <Svg d="M12 5v14M5 12h14" />
            {kind === "SATIŞ" ? t("Yeni müşteri ekle") : t("Yeni tedarikçi ekle")}
          </button>
        )}
        <button type="button" className="action-btn" onClick={() => onPick(null)}>
          {t("Cariye işlemeden kaydet")}
        </button>
        <button type="button" className="action-btn is-cancel" onClick={onClose}>
          {t("Vazgeç")}
        </button>
      </div>
    </div>
  );
}
