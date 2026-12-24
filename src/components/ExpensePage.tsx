import { useEffect, useRef, useState, type CSSProperties } from "react";
import { noteRecordAdded } from "../lib/review";
import { monthRange, type Account, type AccountId, type Customer, type Transaction } from "../data/mock";
import { expenseEntries, expenseTotal, isOpenEntry, unpaidOf, type ExpenseEntry } from "../data/expense";
import { amountText, currencyDecimals, formatDateTime, money } from "../lib/format";
import { ACCENT } from "../lib/accents";
import { haptic } from "../lib/haptics";
import { locale, t } from "../lib/i18n";
import { Svg } from "./Icon";
import Calculator, { CalcButton } from "./Calculator";
import { isRecurring, nextDate } from "../data/recurring";
import { formatYmd, recurText } from "./NewCustomerPage";
import { parseAmount } from "../lib/amount";
import Keypad from "./Keypad";
import { useKeyboardLift } from "../lib/useKeyboardLift";

/** Nakit ve banka simgeleri */
const CASH_ICON = "M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 10v.01M18 14v.01";
const BANK_ICON = "M3 9l9-5 9 5v1H3zM5 11v7M9 11v7M15 11v7M19 11v7M3 20h18";
/** Fiş simgesi: gider kalemi */
export const RECEIPT_ICON = "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3";

/** Geri al seçeneğinin ekranda kalma süresi (ms) */
const UNDO_DURATION = 5000;

/** Gider ekranındaki giriş türleri. ÖDEME yalnızca eski bir ödeme kaydı düzenlenirken görünür;
 * ödenecek gider artık satırındaki ÖDE ile kapatılır. */
type ExpenseKind = "GİDER" | "ÖDENECEK" | "ÖDEME";
const KINDS: ExpenseKind[] = ["GİDER", "ÖDENECEK"];
/** Ekrandaki ad: ödenmiş gider "ÖDENDİ" olarak gösterilir (kayıt türü değişmez) */
const KIND_LABEL: Record<ExpenseKind, string> = { GİDER: "ÖDENDİ", ÖDENECEK: "ÖDENECEK", ÖDEME: "ÖDEME" };

/** Türlerin vurgu rengi: gider kırmızı, ödenecek turuncu, ödeme kasadan çıkış (sarı) */
const KIND_ACCENT: Record<ExpenseKind | "DİĞER", { color: string; fill: string; glow: string }> = {
  GİDER: ACCENT.ALIŞ,
  ÖDENECEK: ACCENT.İADE,
  ÖDEME: ACCENT.ÖDEME,
  DİĞER: ACCENT.DEVİR,
};

/** Türün kısa açıklaması (giriş panelinde) */
const KIND_HINT: Record<ExpenseKind, string> = {
  GİDER: "Ödenen gider: tutar seçtiğiniz kasadan düşer.",
  ÖDENECEK: "Henüz ödenmedi: borç olarak görünür, ödeyince satırdaki ÖDE ile kapatın.",
  ÖDEME: "Ödenecek gideri kapatır: tutar seçtiğiniz kasadan düşer.",
};

/** ISO tarihi datetime-local alanının yerel biçimine çevirir */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/** YYYY-AA-GG vadesini kısa tarih olarak gösterir (yerel saat dilimine kaymadan) */
function formatDue(due: string): string {
  const [y, m, d] = due.split("-").map(Number);
  if (!y || !m || !d) return due;
  return new Date(y, m - 1, d).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
}

const newId = () => `t${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/**
 * Gider kalemi sayfası (Kira, Elektrik…). Üç giriş türü:
 * GİDER: ödenmiş gider; ALIŞ + aynı tutarda ÖDEME olarak iki kayıt (birbirine bağlı) yazılır, kasa düşer.
 * ÖDENECEK: ödenmemiş gider; yalnızca ALIŞ (borç), isteğe bağlı vade.
 * ÖDE (satırda): ödenecek gidere kasadan ödeme bağlanır; satır ÖDENDİ olur, gider tarihi değişmez.
 * ÖDEME: eski sürümde ayrı girilen ödeme; ödenecek giderlerden eskiden yeniye düşülür.
 */
export default function ExpensePage({
  item,
  accounts,
  transactions,
  onAdd,
  onUpdate,
  onDelete,
  onEdit,
  onDeleteItem,
  onBack,
}: {
  item: Customer;
  accounts: Account[];
  transactions: Transaction[];
  onAdd: (list: Transaction[]) => void;
  onUpdate: (list: Transaction[]) => void;
  onDelete: (ids: string[]) => void;
  /** Kalemin adını ve notunu düzenler */
  onEdit: () => void;
  /** Kalemi ve tüm kayıtlarını siler (onaydan sonra) */
  onDeleteItem: () => void;
  onBack: () => void;
}) {
  const [kind, setKind] = useState<ExpenseKind>("GİDER");
  const [amount, setAmount] = useState("");
  // Hesap makinesi: toplam satırının altındaki yuvarlak düğmeyle açılır
  const [calcOpen, setCalcOpen] = useState(false);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setKeypadOpen(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  const [dateValue, setDateValue] = useState<string | null>(null);
  const [dueValue, setDueValue] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<ExpenseEntry | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => setConfirmingDelete(false), [selected]);
  /** Hesap sorusunu bekleyen kayıt: yeni/düzenlenen gider ya da ödeme, veya satırdaki ÖDE */
  const [asking, setAsking] = useState<
    { kind: "GİDER" | "ÖDEME"; amount: number } | { kind: "PAY"; amount: number; entry: ExpenseEntry } | null
  >(null);
  /** Az önce ÖDE ile ödenen satır: kısa süre geri alınabilir */
  const [paidUndo, setPaidUndo] = useState<{ expense: Transaction; paymentId: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmItem, setConfirmItem] = useState(false);
  const [editing, setEditing] = useState<ExpenseEntry | null>(null);
  const [undo, setUndo] = useState<Transaction[] | null>(null);
  const [justAdded, setJustAdded] = useState<string[]>([]);
  const newRowRef = useRef<HTMLLIElement>(null);
  const entryRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  useKeyboardLift(entryRef);

  // Düzenle menüsü dışarıya dokununca ya da Esc ile kapanır
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !toolsRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  // Giriş panelinin dışına dokununca tuş takımı kapanır
  useEffect(() => {
    if (!keypadOpen) return;
    const closeOnOutsideTap = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest("[data-keep-keypad]")) return;
      const dock = entryRef.current;
      if (dock && !dock.contains(target)) setKeypadOpen(false);
    };
    document.addEventListener("click", closeOnOutsideTap);
    return () => document.removeEventListener("click", closeOnOutsideTap);
  }, [keypadOpen]);

  // Pencereler Esc ile kapanır
  useEffect(() => {
    if (!selected && !asking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelected(null);
        setAsking(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected, asking]);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_DURATION);
    return () => window.clearTimeout(timer);
  }, [undo]);
  useEffect(() => {
    if (!paidUndo) return;
    const timer = window.setTimeout(() => setPaidUndo(null), UNDO_DURATION);
    return () => window.clearTimeout(timer);
  }, [paidUndo]);

  const entries = expenseEntries(transactions, item.id);
  const monthTotal = expenseTotal(transactions, new Set([item.id]), monthRange(0));
  const allTotal = expenseTotal(transactions, new Set([item.id]), [new Date(1970, 0, 1), new Date(9999, 0, 1)]);
  const unpaid = unpaidOf(transactions, item.id);
  const value = parseAmount(amount);
  const canSave = value !== null && value > 0;
  const lastNewId = [...entries].reverse().find((e) => justAdded.includes(e.main.id))?.main.id;

  // Eklenen satır giriş panelinin arkasında kalmasın
  useEffect(() => {
    const row = newRowRef.current;
    const panel = entryRef.current;
    if (!row || !panel) return;
    const rect = row.getBoundingClientRect();
    const visibleBottom = panel.getBoundingClientRect().top - 12;
    if (rect.bottom > visibleBottom) window.scrollBy({ top: rect.bottom - visibleBottom, behavior: "smooth" });
    else if (rect.top < 0) window.scrollBy({ top: rect.top - 12, behavior: "smooth" });
  }, [justAdded]);

  function resetFields() {
    setAmount("");
    setDescription("");
    setDateValue(null);
    setDueValue("");
  }

  function cancelEdit() {
    setEditing(null);
    resetFields();
    if (kind === "ÖDEME") setKind("GİDER");
  }

  /** EKLE: gider ve ödemede önce "nakit mi, banka mı?" sorulur; ödenecek gider doğrudan kaydedilir */
  function save() {
    if (value === null || value <= 0) return;
    if (kind === "ÖDENECEK") {
      commit(kind, value, null);
      return;
    }
    // Açıklama yazılırken telefon klavyesi açık kalırsa "nereden ödendi?" penceresi onun arkasında kalır
    (document.activeElement as HTMLElement | null)?.blur();
    setAsking({ kind, amount: value });
  }

  function chooseAccount(account: AccountId) {
    if (!asking) return;
    setAsking(null);
    if (asking.kind === "PAY") pay(asking.entry, asking.amount, account);
    else commit(asking.kind, asking.amount, account);
  }

  /**
   * ÖDE: ödenecek gidere kalan tutar kadar ödeme bağlanır (gider ↔ ödeme `pair`).
   * Gider tarihi ve tutarı değişmez; ödeme bugünün tarihiyle kasadan düşer.
   */
  function pay(entry: ExpenseEntry, amt: number, account: AccountId) {
    if (!isOpenEntry(entry) || amt <= 0) return;
    haptic("success");
    const paymentId = newId();
    // Ödenecek gider: ödeme gidere bağlanır. Kalanı olan ödenmiş gider (eski ödeme silinmiş/azalmış):
    // kalan kısım bağsız bir ödemeyle kapatılır (bağlı ödeme tektir, onun tarihi ve tutarı korunur).
    const linked = entry.kind === "ÖDENECEK";
    const payment: Transaction = {
      id: paymentId,
      customerId: item.id,
      type: "ÖDEME",
      date: new Date().toISOString(),
      description: entry.main.description,
      amount: amt,
      account,
      ...(linked ? { pair: entry.main.id } : {}),
    };
    if (linked) onUpdate([{ ...entry.main, pair: paymentId }]);
    onAdd([payment]);
    setJustAdded([entry.main.id]);
    setUndo(null);
    setPaidUndo({ expense: entry.main, paymentId });
  }

  /** ÖDE'yi geri al: ödeme silinir, gider yeniden ödenecek olur */
  function undoPay() {
    if (!paidUndo) return;
    haptic("light");
    onDelete([paidUndo.paymentId]);
    onUpdate([paidUndo.expense]);
    setPaidUndo(null);
  }

  /** Kayıtları yazar; düzenlemede aynı kimlikler korunur */
  function commit(k: ExpenseKind, amt: number, account: AccountId | null) {
    haptic("success");
    const date = dateValue ? new Date(dateValue).toISOString() : editing ? editing.main.date : new Date().toISOString();
    const base = { customerId: item.id, date, description, amount: amt };
    let list: Transaction[];
    if (k === "GİDER") {
      const giderId = editing?.kind === "GİDER" ? editing.main.id : newId();
      const odemeId = editing?.kind === "GİDER" && editing.payment ? editing.payment.id : newId();
      // Sonradan ÖDE ile ödenmiş giderde ödeme kendi tarihini korur (tarih değiştirilmediyse);
      // eski ayrı ödemeler yüzünden ödeme tutarı giderden azsa aradaki fark korunur
      const oldPay = editing?.kind === "GİDER" ? editing.payment : undefined;
      // Sonradan (başka gün) ödenmiş giderde ödeme kendi gününde kalır; aynı gün ödenmişse giderle birlikte taşınır
      const paidLater = !!oldPay && new Date(oldPay.date).toDateString() !== new Date(editing!.main.date).toDateString();
      const payDate = oldPay && paidLater ? oldPay.date : date;
      const gap = oldPay ? Math.max(0, editing!.main.amount - oldPay.amount) : 0;
      const payAmount = Math.max(0, Math.round((amt - gap) * 100) / 100);
      if (oldPay && payAmount <= 0) {
        // Gider, eski ayrı ödemelerin karşıladığı tutara kadar düşürüldü: bağlı ödemeye gerek kalmaz
        list = [{ ...base, id: giderId, type: "ALIŞ" }];
        onDelete([oldPay.id]);
      } else {
        list = [
          { ...base, id: giderId, type: "ALIŞ", pair: odemeId },
          { ...base, id: odemeId, type: "ÖDEME", date: payDate, amount: payAmount, account: account ?? "cash", pair: giderId },
        ];
      }
    } else if (k === "ÖDENECEK") {
      list = [{ ...base, id: editing ? editing.main.id : newId(), type: "ALIŞ", ...(dueValue ? { due: dueValue } : {}) }];
    } else {
      list = [{ ...base, id: editing ? editing.main.id : newId(), type: "ÖDEME", account: account ?? "cash" }];
    }
    if (editing) {
      onUpdate(list);
      setJustAdded([list[0].id]);
      setEditing(null);
      setPaidUndo(null);
      if (k === "ÖDEME") setKind("GİDER");
    } else {
      onAdd(list);
      setJustAdded([list[0].id]);
      noteRecordAdded();
    }
    resetFields();
  }

  /** Seçenek penceresinden "Düzenle": kayıt giriş paneline yüklenir (tür değiştirilemez) */
  function startEdit(entry: ExpenseEntry) {
    if (entry.kind === "DİĞER") return;
    setEditing(entry);
    setKind(entry.kind);
    setAmount(String(entry.main.amount).replace(".", ","));
    setDescription(entry.main.description);
    setDateValue(toLocalInput(entry.main.date));
    setDueValue(entry.main.due ?? "");
    setSelected(null);
    setKeypadOpen(true);
  }

  /** Sil: gider ve bağlı ödemesi birlikte silinir; kısa süre geri alınabilir */
  function remove(entry: ExpenseEntry) {
    haptic("warning");
    const doomed = [entry.main, ...(entry.payment ? [entry.payment] : [])];
    onDelete(doomed.map((tx) => tx.id));
    setPaidUndo(null);
    if (editing?.main.id === entry.main.id) cancelEdit();
    setSelected(null);
    setUndo(doomed);
  }

  function undoDelete() {
    if (!undo) return;
    haptic("light");
    onAdd(undo);
    setJustAdded([undo[0].id]);
    setUndo(null);
  }

  const accountName = (id?: AccountId) => (id ? t(accounts.find((a) => a.id === id)?.name ?? "") : "");
  const editingAccount = editing ? (editing.payment ?? editing.main).account : undefined;

  const rec = isRecurring(item.recurring) ? item.recurring : undefined;
  const next = rec ? nextDate(rec, new Date()) : null;
  // Eski ödemelerle tamamı karşılanmış ödenecek gider de ÖDENDİ görünür
  const isOpen = isOpenEntry;
  // Düzenlenmekte olan satır ödenemez (kayıt sırasında ödeme bağlantısı kopmasın)
  const canPay = (e: ExpenseEntry) => isOpen(e) && editing?.main.id !== e.main.id;
  const entryLabel = (e: ExpenseEntry) =>
    e.kind === "DİĞER"
      ? t("DİĞER")
      : isOpen(e)
        ? t("ÖDENECEK")
        : e.kind === "ÖDENECEK"
          ? t("ÖDENDİ")
          : t(KIND_LABEL[e.kind]);
  const accentOf = (e: ExpenseEntry) => KIND_ACCENT[isOpen(e) ? "ÖDENECEK" : e.kind === "ÖDENECEK" ? "GİDER" : e.kind];
  const askPay = (e: ExpenseEntry) => {
    haptic("light");
    setSelected(null);
    setKeypadOpen(false);
    setAsking({ kind: "PAY", amount: e.remaining ?? 0, entry: e });
  };

  return (
    <div className="cust-page is-ledger expense-page">
      <header className="cust-header">
        <button className="round-btn" data-back aria-label={t("Geri")} onClick={onBack}>
          <Svg d="M15 5l-7 7 7 7" />
        </button>
        <div className="cust-title">
          <span className="cust-avatar expense-avatar" aria-hidden="true">
            <Svg d={RECEIPT_ICON} />
          </span>
          <div className="cust-name">
            <strong>{item.name}</strong>
            <small>{t("Bu ay {amount}", { amount: money.format(monthTotal) })}</small>
          </div>
        </div>
        <div className="cust-tools" ref={toolsRef}>
          <button
            aria-label={t("Düzenle menüsü")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => {
              haptic("light");
              setMenuOpen((o) => !o);
            }}
          >
            <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
          </button>
          {menuOpen && (
            <div className="tools-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit();
                }}
              >
                <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
                {t("Düzenle")}
              </button>
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmItem(true);
                }}
              >
                <Svg d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                {t("Sil")}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Sabit gider: ayarlıysa özeti, değilse kuruluş kısayolu; dokununca düzenleme açılır */}
      <button type="button" className={`recur-bar ${rec ? "is-on" : ""}`} onClick={onEdit}>
        <Svg d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />
        {rec ? (
          <span>
            <strong>{t("Sabit gider")}</strong> · {recurText(rec)} · {money.format(rec.amount)}
            {next && <small>{t("Sonraki: {date}", { date: formatYmd(next) })}</small>}
          </span>
        ) : (
          <span>{t("Sabit gider olarak ayarla")}</span>
        )}
      </button>

      <ul className="tx-list">
        {entries.map((e) => {
          const open = isOpen(e);
          const accent = accentOf(e);
          const account = e.payment?.account ?? (e.kind === "ÖDEME" ? e.main.account : undefined);
          // Sonradan ödenen giderde ödeme günü gider gününden farklıysa gösterilir
          const paidLater =
            e.payment && new Date(e.payment.date).toDateString() !== new Date(e.main.date).toDateString() ? e.payment.date : null;
          return (
            <li
              key={e.main.id}
              ref={e.main.id === lastNewId ? newRowRef : undefined}
              className={`tx ${canPay(e) ? "has-pay" : ""} ${justAdded.includes(e.main.id) ? "is-new" : ""} ${editing?.main.id === e.main.id ? "is-editing" : ""}`}
            >
              <button
                className="tx-hit"
                type="button"
                aria-label={t("{type} işlemi için seçenekler", { type: entryLabel(e) })}
                onClick={() => {
                  if (keypadOpen) {
                    setKeypadOpen(false);
                    return;
                  }
                  setSelected(e);
                }}
              >
                <div className="tx-info">
                  <div className="tx-meta">
                    <strong style={{ color: accent.color }}>{entryLabel(e)}</strong>
                    <span>{formatDateTime(e.main.date)}</span>
                    {account && <span className="tx-account">{accountName(account)}</span>}
                    {open && e.main.due && (
                      <span className="tx-account">{t("Vade {date}", { date: formatDue(e.main.due) })}</span>
                    )}
                    {paidLater && <span className="tx-account">{t("Ödendi {date}", { date: formatDateTime(paidLater) })}</span>}
                  </div>
                  {e.main.description && <p>{e.main.description}</p>}
                  {open && e.remaining !== undefined && e.remaining < e.main.amount && (
                    <p className="tx-remaining">{t("Kalan {amount}", { amount: money.format(e.remaining) })}</p>
                  )}
                </div>
                <span className={`tx-amount ${open ? "is-debt" : ""}`}>
                  {e.kind === "ÖDEME" ? "" : "-"}
                  {money.format(e.main.amount)}
                </span>
              </button>
              {canPay(e) && (
                <button type="button" className="tx-pay" data-keep-keypad onClick={() => askPay(e)}>
                  {t("ÖDE")}
                </button>
              )}
            </li>
          );
        })}
        {entries.length === 0 && <li className="tx-empty">{t("Henüz gider yok. Tutarı yazıp EKLE'ye dokunun.")}</li>}
      </ul>

      <div className="tx-total expense-total">
        <span>{t("TOPLAM GİDER")}</span>
        <strong>{money.format(allTotal)}</strong>
        {unpaid > 0 && (
          <span className="expense-unpaid">{t("Ödenecek {amount}", { amount: money.format(unpaid) })}</span>
        )}
      </div>
      {calcOpen && (
        <Calculator
          // Giderde türler ÖDENDİ ve ÖDENECEK'tir; bir kayıt düzenlenirken türü değişmez
          options={(editing ? [kind] : KINDS).map((k) => ({ id: k, label: t(KIND_LABEL[k]), color: KIND_ACCENT[k].color }))}
          initial={kind}
          groupLabel={t("İşlem türü")}
          onUse={(result, id) => {
            const digits = currencyDecimals();
            const rounded = Math.round(result * 10 ** digits) / 10 ** digits;
            if (!editing) setKind(id as ExpenseKind);
            setAmount(String(rounded).replace(".", ","));
            setCalcOpen(false);
            // Dokunuş bittikten sonra giriş paneli açılır ve açıklama alanı seçilir
            window.setTimeout(() => {
              setKeypadOpen(true);
              requestAnimationFrame(() => requestAnimationFrame(() => descRef.current?.focus()));
            }, 220);
          }}
          onClose={() => setCalcOpen(false)}
        />
      )}

      <div ref={entryRef} className={`entry-dock ${keypadOpen ? "is-keypad-open" : ""} ${typing ? "is-typing" : ""}`}>
        {/* Hesap makinesi: giriş çerçevesinin hemen üstünde, sağda durur */}
        <CalcButton onOpen={() => setCalcOpen(true)} />
        {undo && (
          <div className="toast" role="status">
            <span>{t("İşlem silindi")}</span>
            <button type="button" onClick={undoDelete}>
              {t("Geri al")}
            </button>
          </div>
        )}
        {paidUndo && !undo && (
          <div className="toast" role="status">
            <span>{t("Ödendi olarak işaretlendi")}</span>
            <button type="button" onClick={undoPay}>
              {t("Geri al")}
            </button>
          </div>
        )}

        <section
          className="entry"
          style={{ "--accent": KIND_ACCENT[kind].color, "--accent-fill": KIND_ACCENT[kind].fill } as CSSProperties}
        >
          {editing && (
            <div className="entry-editing">
              <span>{t("İŞLEMİ DÜZENLE")}</span>
              <button type="button" onClick={cancelEdit}>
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
                {!dateValue && (
                  <button
                    className="entry-icon"
                    type="button"
                    aria-label={t("Tarih seç")}
                    onClick={() => setDateValue(toLocalInput(new Date().toISOString()))}
                  >
                    <Svg d="M4 5h16v15H4zM4 10h16M8 3v4M16 3v4" />
                  </button>
                )}
              </div>
              {kind === "ÖDENECEK" && (
                <div className="entry-field expense-due">
                  <span className="expense-due-label">{t("Vade")}</span>
                  <input
                    type="date"
                    aria-label={t("Vade tarihi")}
                    value={dueValue}
                    onChange={(e) => setDueValue(e.target.value)}
                  />
                  {dueValue && (
                    <button type="button" className="expense-due-clear" aria-label={t("Vadeyi kaldır")} onClick={() => setDueValue("")}>
                      ×
                    </button>
                  )}
                </div>
              )}
              <div className="entry-desc">
                <textarea
                  ref={descRef}
                  placeholder={t("Açıklama")}
                  aria-label={t("Açıklama")}
                  rows={2}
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

          <div className="entry-amount">
            <button className="entry-icon" type="button" aria-label={t("Tuş takımını aç")} onClick={() => setKeypadOpen((o) => !o)}>
              <Svg d="M6 3h12v18H6zM9 7h6M9 11h1M12 11h1M15 11h1M9 15h1M12 15h1M15 15h1" />
            </button>
            <button className={`amount-field ${amount ? "" : "is-empty"}`} type="button" aria-label={t("Tutar")} onClick={() => setKeypadOpen(true)}>
              {amount ? amountText(amount) : "0"}
            </button>
            <button
              className="save-btn"
              type="button"
              disabled={!canSave}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={save}
            >
              {editing ? t("GÜNCELLE") : t("EKLE")}
            </button>
          </div>

          <p className="expense-hint">{t(KIND_HINT[kind])}</p>

          <div className="entry-tabs is-fit" role="tablist" aria-label={t("İşlem türü")}>
            {(editing?.kind === "ÖDEME" ? [...KINDS, "ÖDEME" as const] : KINDS).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={kind === k}
                className={kind === k ? "is-active" : ""}
                disabled={!!editing && k !== kind}
                style={{ "--tab-accent": KIND_ACCENT[k].color, "--tab-glow": KIND_ACCENT[k].glow } as CSSProperties}
                onClick={() => {
                  haptic("light");
                  setKind(k);
                }}
              >
                {t(KIND_LABEL[k])}
              </button>
            ))}
          </div>
        </section>

        <div className={`keypad-wrap ${keypadOpen ? "is-open" : ""}`} aria-hidden={!keypadOpen}>
          <div className="keypad-inner">
            <Keypad value={amount} onChange={setAmount} decimals={currencyDecimals()} />
          </div>
        </div>
      </div>

      {confirmItem && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setConfirmItem(false)}>
          <div className="action-sheet is-centered" role="alertdialog" aria-label={t("Silme onayı")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{item.name}</h2>
            <p className="sheet-note">
              {t("Bu gider kalemi ve tüm kayıtları silinecek. Kasadan yapılan ödemeleri de silineceği için kasa bakiyesi değişir. Bu işlem geri alınamaz.")}
            </p>
            <button
              className="danger-btn"
              type="button"
              onClick={() => {
                haptic("warning");
                onDeleteItem();
              }}
            >
              {t("EVET, SİL")}
            </button>
            <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setConfirmItem(false)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}

      {selected && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setSelected(null)}>
          <div className="action-sheet" role="dialog" aria-label={t("İşlem seçenekleri")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <div className="action-summary">
              <div className="tx-meta">
                <strong style={{ color: accentOf(selected).color }}>
                  {entryLabel(selected)}
                </strong>
                <span>{formatDateTime(selected.main.date)}</span>
              </div>
              <span className={`tx-amount ${isOpen(selected) ? "is-debt" : ""}`}>
                {selected.kind === "ÖDEME" ? "" : "-"}
                {money.format(selected.main.amount)}
              </span>
            </div>
            {selected.kind === "GİDER" && (
              <p className="sheet-note">{t("Gider ve kasadan yapılan ödemesi birlikte düzenlenir ya da silinir.")}</p>
            )}
            {confirmingDelete ? (
              <>
                <p className="sheet-note">{t("Bu işlemi silmek istediğinize emin misiniz?")}</p>
                <button className="danger-btn" type="button" onClick={() => remove(selected)}>
                  {t("EVET, SİL")}
                </button>
                <button className="action-btn is-cancel" type="button" autoFocus onClick={() => setConfirmingDelete(false)}>
                  {t("Vazgeç")}
                </button>
              </>
            ) : (
              <>
                {canPay(selected) && (
                  <button className="action-btn is-pay" type="button" onClick={() => askPay(selected)}>
                    <Svg d={CASH_ICON} />
                    {t("Öde")}
                  </button>
                )}
                {selected.kind !== "DİĞER" && (
                  <button className="action-btn" type="button" onClick={() => startEdit(selected)}>
                    <Svg d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
                    {t("Düzenle")}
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

      {asking && (
        <div className="action-backdrop" data-keep-keypad onClick={() => setAsking(null)}>
          <div className="action-sheet is-centered" role="dialog" aria-label={t("Hesap seç")} onClick={(e) => e.stopPropagation()}>
            <div className="action-handle" aria-hidden="true" />
            <h2 className="sheet-title">{t("Ödeme nereden yapıldı?")}</h2>
            <p className="sheet-note">{t("{amount} nakit mi ödendi, bankadan mı çıktı?", { amount: money.format(asking.amount) })}</p>
            <div className="period-options">
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`action-btn account-btn ${editingAccount === a.id ? "is-active" : ""}`}
                  onClick={() => chooseAccount(a.id)}
                >
                  <Svg d={a.id === "cash" ? CASH_ICON : BANK_ICON} />
                  {t(a.name)}
                </button>
              ))}
            </div>
            <button type="button" className="action-btn is-cancel" onClick={() => setAsking(null)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
