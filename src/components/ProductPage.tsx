import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Account, AccountId, Customer, Group } from "../data/mock";
import {
  CASH_SALE_PARTY,
  ENTRY_KINDS,
  KIND_HINT,
  STOCK_REASONS,
  reasonLabel,
  formatQty,
  hasParty,
  hasPrice,
  isCritical,
  isCustomerReturn,
  moveEffect,
  movesOf,
  qtyOf,
  unitShort,
  type Product,
  type StockKind,
  type StockMove,
} from "../data/stock";
import { parseAmount } from "../lib/amount";
import { amountText, currencyDecimals, currencySymbol, formatDateTime, money } from "../lib/format";
import { haptic } from "../lib/haptics";
import { t, locale } from "../lib/i18n";
import { findMatch } from "../lib/search";
import { useKeyboardLift } from "../lib/useKeyboardLift";
import Keypad from "./Keypad";
import { BOX_ICON } from "./NewProductPage";
import { Svg } from "./Icon";
import Calculator, { CalcButton } from "./Calculator";

/**
 * Stok hareketlerinin renkleri. Stok ekranında renk stoğun yönünü anlatır: artıranlar yeşil/turkuaz/mor,
 * azaltanlar mavi (satış) ve turuncu. ALIŞ cari ekranındaki gibi kırmızı değildir; orada borç, burada mal girişidir.
 */
export const STOCK_ACCENT: Record<StockKind, { color: string; fill: string; glow: string }> = {
  SATIŞ: { color: "#3c8fd9", fill: "#3c8fd9", glow: "rgba(60, 143, 217, 0.55)" },
  ALIŞ: { color: "#2bb3b1", fill: "#1f9e9c", glow: "rgba(43, 179, 177, 0.55)" },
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
type PickKind = "SATIŞ" | "ALIŞ" | "İADE";
type Picker = { kind: PickKind; then: "save" | "set" } | null;

export default function ProductPage({
  product,
  moves,
  parties,
  groups,
  accounts,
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
  /** Peşin satışta paranın gireceği kasa hesapları */
  accounts: Account[];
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
  // Peşin satışta paranın girdiği kasa hesabı
  const [payAccount, setPayAccount] = useState<AccountId | null>(null);
  // Giriş ve çıkışın sebebi
  const [reason, setReason] = useState<string | null>(null);
  // Aynı mal hem GİRİŞ hem ALIŞ olarak girilecek gibiyse kaydetmeden önce sorulur
  const [dupMove, setDupMove] = useState<{ move: StockMove; other: StockMove } | null>(null);
  // Stoku düzelt (sayım) penceresi: eldeki gerçek miktar
  const [countText, setCountText] = useState<string | null>(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  // Hesap makinesi: STOK satırının altındaki yuvarlak düğmeyle açılır
  const [calcOpen, setCalcOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [dateValue, setDateValue] = useState<string | null>(null);
  // Açıklama ürünün adıyla dolu gelir; kullanıcı yeniden yazmak zorunda kalmaz, isterse değiştirir
  const [description, setDescription] = useState(product.name);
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
  // Yeni ya da güncellenen hareket listede görünür alana kaydırılır
  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => {
      document.querySelector(`[data-move="${justAdded}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [justAdded]);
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
  const withPrice = hasPrice(kind, reason);
  const takesParty = hasParty(kind, reason);
  const pickKind: PickKind = kind === "ALIŞ" ? "ALIŞ" : isCustomerReturn(kind, reason) ? "İADE" : "SATIŞ";
  const total = qtyV && priceV && withPrice ? qtyV * priceV : 0;
  const accountName = (id?: string | null) => t(accounts.find((a) => a.id === id)?.name ?? "");
  const partyName = (id?: string | null, account?: string | null) =>
    !id
      ? ""
      : id === CASH_SALE_PARTY
        ? account
          ? t("Peşin · {account}", { account: accountName(account) })
          : t("Peşin satış")
        : parties.find((p) => p.id === id)?.name ?? t("Silinmiş kayıt");
  // Cariye işlenecekse fiyat şart; değilse isteğe bağlı
  const needsPriceNow = takesParty && typeof partyId === "string";
  const canSave =
    qtyV !== null &&
    qtyV > 0 &&
    (kind !== "SAYIM" || dir !== null) &&
    (!STOCK_REASONS[kind] || reason !== null) &&
    (!needsPriceNow || (priceV !== null && priceV > 0));

  function defaultPrice(k: StockKind, r: string | null = reason): string {
    if (k === "SATIŞ" || isCustomerReturn(k, r)) return asText(product.sellPrice);
    if (k === "ALIŞ" || k === "DEVİR") return asText(product.buyPrice);
    return "";
  }

  function chooseKind(k: StockKind) {
    haptic("light");
    if (k === kind) return;
    setKind(k);
    setDir(null);
    setReason(null);
    if (!editingId) setPartyId(undefined);
    if (!priceTouched) setPrice(defaultPrice(k, null));
    if (!hasPrice(k)) setField("qty");
  }

  function reset() {
    setQty("");
    setPrice(defaultPrice(kind));
    setPriceTouched(false);
    setField("qty");
    setDir(null);
    setPartyId(undefined);
    setPayAccount(null);
    setReason(null);
    setDescription(product.name);
    setDateValue(null);
    setEditingId(null);
  }

  function build(forParty: string | null | undefined, forAccount: AccountId | null = payAccount): StockMove | null {
    if (qtyV === null || qtyV <= 0) return null;
    const p = withPrice && priceV && priceV > 0 ? priceV : undefined;
    return {
      id: editingId ?? `sm${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: product.id,
      kind,
      qty: qtyV,
      ...(kind === "SAYIM" && dir ? { dir } : {}),
      ...(p ? { price: p } : {}),
      date: dateValue ? new Date(dateValue).toISOString() : new Date().toISOString(),
      // Yalnızca ürün adıysa ayrıca kaydedilmez (ad zaten ürün ekranında ve cari kayıtta yazıyor)
      description: description.trim() === product.name.trim() ? "" : description.trim(),
      ...(takesParty && forParty ? { partyId: forParty } : {}),
      ...((kind === "SATIŞ" || isCustomerReturn(kind, reason)) && forParty === CASH_SALE_PARTY && forAccount ? { account: forAccount } : {}),
      ...(STOCK_REASONS[kind] && reason ? { reason } : {}),
    };
  }

  /** EKLE: satış ve alışta kişi henüz seçilmediyse önce sorulur */
  function save(forParty: string | null | undefined = partyId, forAccount: AccountId | null = payAccount) {
    if (!canSave && forParty === partyId) return;
    if (takesParty && forParty === undefined) {
      setPicker({ kind: pickKind, then: "save" });
      return;
    }
    // Cariye işlenecekse fiyat şart
    if (takesParty && typeof forParty === "string" && !(priceV && priceV > 0)) {
      setPartyId(forParty);
      setField("price");
      setKeypadOpen(true);
      return;
    }
    const move = build(forParty, forAccount);
    if (!move) return;
    // Aynı mal iki kez mi giriliyor: son 3 saatte aynı miktarda GİRİŞ↔ALIŞ varsa sorulur (biri parasız, biri satın alma)
    if (!editingId && (move.kind === "GİRİŞ" || move.kind === "ALIŞ")) {
      const twin = move.kind === "GİRİŞ" ? "ALIŞ" : "GİRİŞ";
      const other = history.find(
        (m) => m.kind === twin && m.qty === move.qty && Math.abs(new Date(m.date).getTime() - new Date(move.date).getTime()) < 3 * 3600_000,
      );
      if (other) {
        setDupMove({ move, other });
        return;
      }
    }
    // Stok eksiye düşecekse uyarılır ama engellenmez (sayım her zaman tam olmaz).
    // Kayıt sonrası stok gerçek hesapla bulunur (sayım, ileri tarih ve düzenlenen eski kayıt dahil)
    const after = qtyOf([...moves.filter((m) => m.id !== move.id), move], product.id);
    // Stoku azaltan her kayıt (satış/çıkış ya da bir girişin azaltılması) eksiye düşürüyorsa sorulur
    if (after < 0 && after < stock) {
      setPendingMove({ move, after });
      return;
    }
    commit(move);
  }

  function commit(move: StockMove) {
    haptic("success");
    if (editingId) {
      const old = history.find((m) => m.id === editingId);
      // Cariye işlenmiş hareketin kişisi değişmez; işlenmemiş satış/alışa düzenlerken kişi seçilebilir.
      // Tür satış/alış değilse kişi bağlantısı kalkar (App bağlı cari işlemi de siler).
      const linked = hasParty(move.kind, move.reason) && old?.partyId;
      // Sayım kaydı "sayılan miktar" olarak saklanır: düzenlenince de sayım olarak kalır. Miktar ya da yön
      // değiştiyse sayılan miktar aynı fark kadar güncellenir (önceki kayıtlar değişse de sayım sabit kalır)
      let count: number | undefined;
      if (move.kind === "SAYIM" && old?.kind === "SAYIM" && typeof old.count === "number") {
        const delta = (m: StockMove) => (m.dir ?? 1) * m.qty;
        count = Math.round((old.count - delta(old) + delta(move)) * 1000) / 1000;
      }
      onUpdateMove({
        ...move,
        ...(count !== undefined ? { count } : {}),
        partyId: hasParty(move.kind, move.reason) ? (linked ? old.partyId : move.partyId) : undefined,
        account: linked ? old.account : move.account,
        txId: old?.txId,
        payTxId: old?.payTxId,
      });
    } else onSaveMove(move);
    setJustAdded(move.id);
    reset();
    // Kayıttan sonra panel kapanır: girilen hareket listede görünsün
    setKeypadOpen(false);
  }

  function startEdit(m: StockMove) {
    setEditingId(m.id);
    setKind(m.kind);
    setQty(asText(m.qty));
    setPrice(asText(m.price));
    setPriceTouched(true);
    setDir(m.dir ?? null);
    setPartyId(m.partyId ?? (hasParty(m.kind, m.reason) ? null : undefined));
    setPayAccount(m.account ?? null);
    setReason(m.reason ?? (STOCK_REASONS[m.kind] ? "diger" : null));
    setDescription(m.description || product.name);
    setDateValue(toLocalInput(m.date));
    setSelected(null);
    setField("qty");
    setKeypadOpen(true);
  }

  const accent = STOCK_ACCENT[kind];
  const critical = isCritical(product, stock);

  return (
    <div className="cust-page is-ledger">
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
              {product.sellPrice ? ` · ${t("Satış")} ${money.format(product.sellPrice)}` : ""}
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
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  setKeypadOpen(false);
                  setCountText(asText(Math.max(0, stock)) || "0");
                }}
              >
                <Svg d="M9 5h6M9 3h6v4H9zM6 5H5v16h14V5h-1M9 12l2 2 4-4" />
                {t("Stoku düzelt (sayım)")}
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
          const effect = moveEffect(moves, m);
          const sign = effect < 0 ? -1 : 1;
          return (
            <li key={m.id} data-move={m.id} className={`tx ${justAdded === m.id ? "is-new" : ""} ${editingId === m.id ? "is-editing" : ""}`}>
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
                    {m.partyId && <span className="tx-account">{partyName(m.partyId, m.account)}</span>}
                    {m.reason && <span className="tx-account">{t(reasonLabel(m.kind, m.reason))}</span>}
                  </div>
                  {(m.description || m.price) && (
                    <p>
                      {m.price ? `${formatQty(m.qty)} × ${money.format(m.price)} = ${money.format(m.qty * m.price)}` : ""}
                      {m.price && m.description ? " · " : ""}
                      {m.description}
                    </p>
                  )}
                </div>
                <span className={`tx-amount ${sign < 0 ? "is-debt" : "is-in"}`}>
                  {sign < 0 ? "−" : "+"}
                  {formatQty(Math.abs(effect))} {unit}
                </span>
              </button>
            </li>
          );
        })}
        {/* Boş durum listenin içinde durur: yer darsa liste gibi küçülür, sayfayı uzatmaz */}
        {history.length === 0 && <li className="tx-empty">{t("Henüz stok hareketi yok.")}</li>}
      </ul>

      <div className="tx-total">
        <span>{t("STOK")}</span>
        <strong className={critical ? "is-critical" : ""}>
          {formatQty(stock)} {unit}
        </strong>
      </div>
      {calcOpen && (
        <Calculator
          // Stokta tür yerine alan seçilir: sonuç miktara ya da (fiyatlı hareketlerde) birim fiyata yazılır
          options={[
            { id: "qty", label: t("Miktar ({u})", { u: unit }), color: STOCK_ACCENT[kind].color },
            ...(withPrice ? [{ id: "price", label: `${t("Birim fiyat")} (${currencySymbol()})`, color: "#3c8fd9" }] : []),
          ]}
          initial={field}
          groupLabel={t("Hesap makinesi")}
          onUse={(result, id) => {
            const digits = id === "qty" ? 2 : currencyDecimals();
            const rounded = Math.round(result * 10 ** digits) / 10 ** digits;
            const text = String(rounded).replace(".", ",");
            if (id === "qty") setQty(text);
            else {
              setPrice(text);
              setPriceTouched(true);
            }
            setField(id as "qty" | "price");
            setCalcOpen(false);
            // Dokunuş bittikten sonra giriş paneli açılır; kalan alan tuş takımıyla yazılır
            window.setTimeout(() => setKeypadOpen(true), 220);
          }}
          onClose={() => setCalcOpen(false)}
        />
      )}

      <div ref={entryRef} className={`entry-dock ${keypadOpen ? "is-keypad-open" : ""} ${typing ? "is-typing" : ""}`}>
        {/* Hesap makinesi: giriş çerçevesinin hemen üstünde, sağda durur */}
        <CalcButton onOpen={() => setCalcOpen(true)} />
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
                  onFocus={(e) => {
                    setTyping(true);
                    setKeypadOpen(false);
                    // Yalnızca ürün adı yazılıysa tamamı seçilir: yazmaya başlayınca yerine geçer
                    if (e.target.value.trim() === product.name.trim()) e.target.select();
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
              aria-label={t("Miktar ({u})", { u: unit })}
              onClick={() => {
                setField("qty");
                setKeypadOpen(true);
              }}
            >
              <small>{t("Miktar ({u})", { u: unit })}</small>
              <span className={qty ? "" : "is-empty"}>{qty ? amountText(qty) : "0"}</span>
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
                <small>{t("Birim fiyat")} ({currencySymbol()})</small>
                <span className={price ? "" : "is-empty"}>{price ? amountText(price) : "0"}</span>
              </button>
            )}
          </div>

          <div className="entry-amount">
            <button className="entry-icon" type="button" aria-label={t("Tuş takımını aç")} onClick={() => setKeypadOpen((o) => !o)}>
              <Svg d="M6 3h12v18H6zM9 7h6M9 11h1M12 11h1M15 11h1M9 15h1M12 15h1M15 15h1" />
            </button>
            <div className="stock-summary">
              {takesParty && (
                <button
                  type="button"
                  className="stock-party"
                  disabled={!!editingId && !!history.find((m) => m.id === editingId)?.partyId}
                  onClick={() => setPicker({ kind: pickKind, then: "set" })}
                >
                  {typeof partyId === "string"
                    ? partyName(partyId, payAccount)
                    : partyId === null
                      ? t("Cariye işlenmeyecek")
                      : kind === "ALIŞ"
                        ? t("Tedarikçi seç ›")
                        : t("Müşteri seç ›")}
                </button>
              )}
              {!takesParty && <span className="stock-note">{t(KIND_HINT[kind])}</span>}
              {withPrice && <strong>{money.format(total)}</strong>}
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

          {STOCK_REASONS[kind] && (
            <div className="stock-reasons" role="radiogroup" aria-label={t("Sebep")}>
              {STOCK_REASONS[kind]!.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={reason === r.id}
                  className={reason === r.id ? "is-active" : ""}
                  onClick={() => {
                    haptic("light");
                    setReason(r.id);
                    // Müşteri iadesinde satış fiyatı önerilir; başka sebepte müşteri bağlantısı kalkar
                    if (!priceTouched) setPrice(defaultPrice(kind, r.id));
                    if (!isCustomerReturn(kind, r.id) && !editingId) {
                      setPartyId(undefined);
                      setPayAccount(null);
                    }
                  }}
                >
                  {t(r.label)}
                </button>
              ))}
            </div>
          )}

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
              decimals={field === "qty" ? 2 : currencyDecimals()}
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
          accounts={accounts}
          onQuickAdd={onQuickAddParty}
          onPick={(id, account) => {
            const then = picker.then;
            setPicker(null);
            setPartyId(id);
            setPayAccount(account ?? null);
            if (then === "save") save(id, account ?? null);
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
              <span className={`tx-amount ${moveEffect(moves, selected) < 0 ? "is-debt" : "is-in"}`}>
                {moveEffect(moves, selected) < 0 ? "−" : "+"}
                {formatQty(Math.abs(moveEffect(moves, selected)))} {unit}
              </span>
            </div>
            {selected.txId && selected.partyId === CASH_SALE_PARTY && (
              <p className="sheet-note">
                {selected.kind === "GİRİŞ"
                  ? t("Peşin satışın iadesi olarak {account} hesabından ödendi. Düzenleme ve silme kasaya da yansır.", { account: accountName(selected.account) })
                  : t("Peşin satış olarak {account} hesabına işlendi. Düzenleme ve silme kasaya da yansır.", { account: accountName(selected.account) })}
              </p>
            )}
            {selected.txId && selected.partyId && selected.partyId !== CASH_SALE_PARTY && (
              <p className="sheet-note">
                {selected.kind === "SATIŞ"
                  ? t("{name} hesabına satış olarak işlendi. Düzenleme ve silme o hesaba da yansır.", { name: partyName(selected.partyId) })
                  : selected.kind === "GİRİŞ"
                    ? t("{name} hesabına iade olarak işlendi. Düzenleme ve silme o hesaba da yansır.", { name: partyName(selected.partyId) })
                    : t("{name} hesabına alış olarak işlendi. Düzenleme ve silme o hesaba da yansır.", { name: partyName(selected.partyId) })}
              </p>
            )}
            {confirmingDelete ? (
              <>
                <p className="sheet-note">{t("Bu işlemi silmek istediğinize emin misiniz?")}</p>
                {(() => {
                  // Bir girişi silmek stoku eksiye düşürecekse önceden söylenir
                  const after = qtyOf(moves.filter((x) => x.id !== selected.id), product.id);
                  return after < 0 && after < stock ? (
                    <p className="sheet-note is-warn">{t("Silinirse stok {qty} {unit} olur.", { qty: formatQty(after), unit })}</p>
                  ) : null;
                })()}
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
                {selected.partyId && selected.partyId !== CASH_SALE_PARTY && parties.some((p) => p.id === selected.partyId) && (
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

      {dupMove && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setDupMove(null)}>
          <div className="action-sheet is-centered" role="alertdialog" aria-label={t("Aynı mal iki kez mi giriliyor?")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Aynı mal iki kez mi giriliyor?")}</h2>
            <p className="sheet-note">
              {t("{time} tarihinde aynı miktarda ({q} {u}) {kind} girilmiş. Aynı malsa yalnızca birini kaydedin: satın aldıysanız ALIŞ, parasız geldiyse GİRİŞ. İkisi birlikte stoğu iki kat artırır.", {
                time: formatDateTime(dupMove.other.date),
                q: formatQty(dupMove.move.qty),
                u: unit,
                kind: t(KIND_LABEL[dupMove.other.kind]),
              })}
            </p>
            <button
              className="primary-btn"
              type="button"
              onClick={() => {
                const m = dupMove.move;
                setDupMove(null);
                commit(m);
              }}
            >
              {t("FARKLI MAL, KAYDET")}
            </button>
            <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setDupMove(null)}>
              {t("Vazgeç")}
            </button>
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

      {countText !== null && (() => {
        const counted = parseAmount(countText);
        // Sayım bugünkü stokla karşılaştırılır (ileri tarihli hareketler sayılmaz)
        const stockNow = qtyOf(moves, product.id, new Date());
        const diff = counted === null ? null : Math.round((counted - stockNow) * 1000) / 1000;
        return (
          <div className="action-backdrop" data-keep-keypad onClick={() => setCountText(null)}>
            <form
              className="action-sheet is-centered"
              role="dialog"
              aria-label={t("Stoku düzelt (sayım)")}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (diff === null || counted === null || counted < 0) return;
                if (diff !== 0) {
                  haptic("success");
                  const id = `sm${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                  onSaveMove({
                    id,
                    productId: product.id,
                    kind: "SAYIM",
                    qty: Math.abs(diff),
                    dir: diff > 0 ? 1 : -1,
                    count: counted,
                    date: new Date().toISOString(),
                    description: t("Sayım düzeltmesi"),
                  });
                  setJustAdded(id);
                }
                setCountText(null);
              }}
            >
              <div className="action-handle" aria-hidden="true" />
              <h2 className="sheet-title">{t("Stoku düzelt (sayım)")}</h2>
              <p className="sheet-note">
                {t("Elinizdeki gerçek miktarı yazın. Fark sayım hareketi olarak eklenir; müşteri ve kasa etkilenmez.")}
              </p>
              <label className="field">
                <span className="field-label">{t("Eldeki miktar ({u})", { u: unit })}</span>
                <input
                  autoFocus
                  inputMode="decimal"
                  autoComplete="off"
                  value={countText}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setCountText(e.target.value.replace(/[^\d.,]/g, ""))}
                />
              </label>
              <p className="sheet-note" role="status">
                {diff === null
                  ? t("Geçerli bir miktar yazın.")
                  : diff === 0
                    ? t("Kayıtlı stokla aynı; değişiklik yok.")
                    : t("Kayıtlı stok {q} {u}. Fark: {d} {u}", {
                        q: formatQty(stock),
                        u: unit,
                        d: `${diff > 0 ? "+" : "−"}${formatQty(Math.abs(diff))}`,
                      })}
              </p>
              <button className="primary-btn" type="submit" disabled={diff === null || diff === 0}>
                {t("KAYDET")}
              </button>
              <button className="action-btn is-cancel" type="button" onClick={() => setCountText(null)}>
                {t("Vazgeç")}
              </button>
            </form>
          </div>
        );
      })()}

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
  accounts,
  onQuickAdd,
  onPick,
  onClose,
}: {
  kind: PickKind;
  parties: Customer[];
  groups: Group[];
  accounts: Account[];
  onQuickAdd: (kind: "customer" | "supplier", name: string) => Customer | null;
  /** account: peşin satışta paranın gireceği kasa hesabı */
  onPick: (id: string | null, account?: AccountId) => void;
  onClose: () => void;
}) {
  const primary = kind === "ALIŞ" ? "supplier" : "customer";
  const title = kind === "SATIŞ" ? t("Kime satıldı?") : kind === "İADE" ? t("Kimden geri geldi?") : t("Kimden alındı?");
  const [tab, setTab] = useState<string>(primary);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const searching = query.trim() !== "";
  const list = parties
    .filter((p) => p.id !== CASH_SALE_PARTY && !p.archived && (searching ? findMatch(p.name, query) !== null : p.kind === tab))
    .sort((a, b) => a.name.localeCompare(b.name, locale()));
  const tabOrder = [primary, ...groups.map((g) => g.id).filter((id) => id !== primary)];
  const groupName = (id: string) => t(groups.find((g) => g.id === id)?.name ?? "");
  const trimmed = newName.trim();
  const exists = parties.some((p) => p.kind === primary && p.name.toLocaleLowerCase(locale()) === trimmed.toLocaleLowerCase(locale()));

  return (
    <div className="action-backdrop" data-keep-keypad onClick={onClose}>
      <div className="action-sheet party-picker" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="action-handle" aria-hidden="true" />
        <h2 className="sheet-title">{title}</h2>
        <p className="sheet-note">
          {kind === "SATIŞ"
            ? t("Seçtiğiniz müşterinin hesabına satış tutarı borç olarak yazılır.")
            : kind === "İADE"
              ? t("Seçtiğiniz müşterinin hesabından iade tutarı düşülür.")
              : t("Seçtiğiniz tedarikçinin hesabına alış tutarı yazılır.")}
        </p>
        {kind !== "ALIŞ" && (
          <div className="picker-cash">
            <span className="picker-cash-label">
              {kind === "İADE" ? t("Peşin satışın iadesi (para kasadan çıkar)") : t("Peşin satış (para kasaya girer)")}
            </span>
            <div className="picker-cash-row">
              {accounts.map((a) => (
                <button key={a.id} type="button" className="action-btn" onClick={() => onPick(CASH_SALE_PARTY, a.id)}>
                  {t(a.name)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="search-field picker-search" role="search">
          <Svg d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3" />
          <input type="search" autoComplete="off" placeholder={kind === "ALIŞ" ? t("Tedarikçi ara") : t("Müşteri ara")} aria-label={kind === "ALIŞ" ? t("Tedarikçi ara") : t("Müşteri ara")} value={query} onChange={(e) => setQuery(e.target.value)} />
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
            <input autoFocus autoComplete="off" placeholder={kind === "ALIŞ" ? t("Tedarikçi adı") : t("Müşteri adı")} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button className="primary-btn" type="submit" disabled={!trimmed || exists}>
              {t("EKLE")}
            </button>
            {exists && <p className="form-error">{t("Bu isimde bir kayıt zaten var.")}</p>}
          </form>
        ) : (
          <button type="button" className="action-btn" onClick={() => setAdding(true)}>
            <Svg d="M12 5v14M5 12h14" />
            {kind === "ALIŞ" ? t("Yeni tedarikçi ekle") : t("Yeni müşteri ekle")}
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
