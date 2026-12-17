import { useEffect, useLayoutEffect, useRef, useState } from "react";
import BusinessPlus from "./BusinessPlus";
import { activeWorkspace, businessList, switchWorkspace } from "../lib/storage";
import { businessColor } from "../lib/business-colors";
import DeleteBusinessDialog from "./DeleteBusinessDialog";
import {
  balanceOf,
  cashTotal,
  monthRange,
  type Account,
  type Customer,
  type Profile,
  type Transaction,
} from "../data/mock";
import { money } from "../lib/format";
import { findMatch, type MatchRange } from "../lib/search";
import { BRAND, locale, t } from "../lib/i18n";
import StatsCarousel from "./StatsCarousel";
import Highlight from "./Highlight";
import { PartyActionSheet, PartyRow } from "./PartyRow";
import PartyTabs, { type TabInfo } from "./PartyTabs";
import { Svg } from "./Icon";
import { haptic } from "../lib/haptics";
import { contactPickerAvailable } from "../lib/contacts";
import { CASH_SALE_PARTY, formatQty, isCritical, qtyOf, unitShort, type Product, type StockMove } from "../data/stock";
import { expenseTotal, nearestDue, unpaidOf } from "../data/expense";

/** Logo yoksa firma kutusunda görünen dükkân simgesi */
const SHOP_ICON = "M5 21V6l7-3 7 3v15M9 21v-5h6v5M9 9h1.5M13.5 9H15M9 13h1.5M13.5 13H15";

/** Etkin sekmeye göre değişen metinler */
function labelsFor(kind: string, stock = false, expense = false) {
  if (expense) {
    return {
      count: (n: number) => t("{n} kalem", { n }),
      noMatch: (q: string) => t("“{q}” ile eşleşen kayıt yok.", { q }),
      add: t("Yeni gider kalemi ekle"),
      empty: t("Bu gider sekmesinde henüz kalem yok. Kira, fatura, maaş gibi kalemleri ekleyin."),
      search: t("Kayıt ara"),
    };
  }
  if (stock) {
    return {
      count: (n: number) => t("{n} ürün", { n }),
      noMatch: (q: string) => t("“{q}” ile eşleşen ürün yok.", { q }),
      add: t("Yeni ürün ekle"),
      empty: t("Bu stok sekmesinde henüz ürün yok."),
      search: t("Ürün ara"),
    };
  }
  if (kind === "customer") {
    return {
      count: (n: number) => t("{n} müşteri", { n }),
      noMatch: (q: string) => t("“{q}” ile eşleşen müşteri yok.", { q }),
      add: t("Yeni müşteri ekle"),
      empty: t("Henüz müşteri yok."),
      search: t("Müşteri ara"),
    };
  }
  if (kind === "supplier") {
    return {
      count: (n: number) => t("{n} tedarikçi", { n }),
      noMatch: (q: string) => t("“{q}” ile eşleşen tedarikçi yok.", { q }),
      add: t("Yeni tedarikçi ekle"),
      empty: t("Henüz tedarikçi yok."),
      search: t("Tedarikçi ara"),
    };
  }
  return {
    count: (n: number) => t("{n} kayıt", { n }),
    noMatch: (q: string) => t("“{q}” ile eşleşen kayıt yok.", { q }),
    add: t("Yeni kayıt ekle"),
    empty: t("Bu sekmede henüz kayıt yok."),
    search: t("Kayıt ara"),
  };
}

interface Row {
  id: string;
  name: string;
  balance: number;
  /** Aramada eşleşen kısım; arama yoksa null */
  range: MatchRange | null;
  /** Ürün satırı: bakiye yerine eldeki miktar */
  product?: { qty: number; unit: string; critical: boolean };
  /** Gider kalemi: bakiye yerine bu ayın gideri ve ödenmemiş tutar */
  expense?: { unpaid: number; due: string | null };
}

/** Vade hatırlatması: geçmişse "vadesi geçti", 3 gün içindeyse "vade <tarih>"; daha uzaksa gösterilmez */
function dueNote(due: string | null): string {
  if (!due) return "";
  const [y, m, d] = due.split("-").map(Number);
  const at = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((at.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return t("vadesi geçti");
  if (days === 0) return t("vade bugün");
  if (days <= 3) return t("vade {date}", { date: at.toLocaleDateString(locale(), { day: "numeric", month: "short" }) });
  return "";
}

export default function Dashboard({
  profile,
  accounts,
  members,
  parties,
  activeTab,
  tabs,
  transactions,
  highlightId,
  onSelectParty,
  onArchive,
  onDeleteParty,
  onNewParty,
  onSelectTab,
  onCreateTab,
  onRenameTab,
  onDeleteTab,
  onOpenMenu,
  listSort,
  onOpenKasa,
  onOpenPlans,
  onPlans,
  canCreateBusiness,
  serverBusinesses,
  stockActive = false,
  expenseActive = false,
  expenseIds = new Set<string>(),
  tabProducts = [],
  products = [],
  stockMoves = [],
  onSelectProduct = () => undefined,
  onDeleteProduct = () => undefined,
  nextStep,
  usage,
}: {
  /** "Müşterilerinizi ekleyin" kartı (az müşterisi olan işletme sahibine); verilmezse gösterilmez */
  nextStep?: { onAdd: () => void; onDismiss: () => void };
  /** Ücretsiz kullanım notu: etkin sekmede kullanılan ve toplam kayıt hakkı; verilmezse gösterilmez */
  usage?: { used: number; max: number; onOpen: () => void };
  /** Etkin sekme bir stok sekmesi mi */
  stockActive?: boolean;
  /** Etkin sekme bir gider sekmesi mi */
  expenseActive?: boolean;
  /** Gider kalemlerinin kimlikleri: grafiklerde satış/alıştan ayrı tutulur */
  expenseIds?: Set<string>;
  /** Etkin stok sekmesindeki ürünler */
  tabProducts?: Product[];
  /** Tüm ürünler (arama için) */
  products?: Product[];
  stockMoves?: StockMove[];
  onSelectProduct?: (id: string) => void;
  onDeleteProduct?: (id: string) => void;
  /** İşletme profili: üst çubukta ad olarak görünür */
  profile: Profile;
  accounts: Account[];
  /** Etkin sekmedeki kayıtlar (müşteriler, tedarikçiler veya özel sekme) */
  members: Customer[];
  /** Tüm kişiler: alacak dağılımı için */
  parties: Customer[];
  activeTab: string;
  /** Müşteriler, Tedarikçiler ve kullanıcının sekmeleri */
  tabs: TabInfo[];
  transactions: Transaction[];
  /** Az önce eklenen kayıt: listede kaydırılıp vurgulanır */
  highlightId?: string | null;
  onSelectParty: (id: string) => void;
  /** Satır sağa kaydırılıp "Arşive al" ile arşive gönderilir */
  onArchive: (id: string) => void;
  /** Satır sola kaydırılıp "Sil" ile kişi ve işlemleri silinir (onaydan sonra) */
  onDeleteParty: (id: string) => void;
  /** Etkin sekmeye yeni kayıt ekler */
  onNewParty: () => void;
  /** Sekme değişince üstteki istatistikler yerinde kalır, yalnızca alttaki liste değişir */
  onSelectTab: (id: string) => void;
  onCreateTab: (name: string) => void;
  onRenameTab: (id: string, name: string) => void;
  onDeleteTab: (id: string) => void;
  /** Kasa satırına dokununca nakit ve banka sayfası açılır */
  onOpenKasa: () => void;
  /** Firma logosundaki + ile işletme paketleri sayfası açılır */
  onOpenPlans: () => void;
  /** Paketler sayfasını açar (işletme sınırı dolunca) */
  onPlans: () => void;
  /** Yalnızca yetkili kişi yeni işletme açabilir */
  canCreateBusiness: boolean;
  /** Sunucudaki, bu cihazda olmayan ortak işletmeler (üye olunanlar) */
  serverBusinesses: { id: string; name: string }[];
  /** Sol üstteki Menü: yan menü penceresini açar */
  onOpenMenu: () => void;
  /** Liste sıralaması: A'dan Z'ye, bakiyeye göre artan ya da azalan */
  listSort: "name" | "balance-asc" | "balance-desc";
}) {
  /** Kasa tutarı varsayılan gizli; kasa satırına bir kez dokununca görünür */
  const [cashRevealed, setCashRevealed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Firma kutusuna basılı tutunca altında "+" çıkar; konumu bu kutudan alınır
  const markRef = useRef<HTMLButtonElement>(null);
  const [plusAt, setPlusAt] = useState<{ top: number; left: number } | null>(null);
  // Silinmek üzere seçilen işletme (e-posta ve şifre onayı açılır)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  // Logoya dokununca + açılır; konum logonun altından alınır
  function openPlus() {
    const m = markRef.current?.getBoundingClientRect();
    if (m) setPlusAt({ top: m.bottom, left: m.left + 14 });
  }
  const [query, setQuery] = useState("");
  const highlightRef = useRef<HTMLButtonElement>(null);
  /**
   * Kayan alan: üstteki grafik sabit durur, alt bölüm (kasa, sekmeler, liste) kayarak
   * grafiğin üzerini kapatır. Üst çubuk bu alanın dışındadır ve yerinde kalır.
   */
  const scrollRef = useRef<HTMLDivElement>(null);
  // Liste yukarı çıktıkça arkadaki özet (grafik) hafifçe bulanıklaşır ve kararır
  const summaryRef = useRef<HTMLElement>(null);
  const onScrollSummary = () => {
    const el = scrollRef.current;
    const summary = summaryRef.current;
    if (!el || !summary) return;
    const p = Math.min(1, Math.max(0, el.scrollTop / 180));
    summary.style.opacity = String(1 - p * 0.6);
    summary.style.filter = p > 0 ? `blur(${(p * 4).toFixed(2)}px)` : "";
  };
  // Alt bölüm en az kayan alanın yüksekliği kadar olur; böylece grafiği tamamen kapatacak kadar kayabilir
  const [sheetMin, setSheetMin] = useState(0);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setSheetMin(el.clientHeight + (summaryRef.current?.offsetHeight ?? 0));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Arama değişince sonuçlar en üstten başlar
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    // Geniş ekranda liste kendi içinde kayar
    scrollRef.current?.querySelector(".sheet")?.scrollTo({ top: 0 });
  }, [query]);

  // Az önce eklenen kayıt listede görünür alana kaydırılır
  useEffect(() => {
    highlightRef.current?.scrollIntoView({ block: "center" });
  }, []);

  const labels = labelsFor(activeTab, stockActive, expenseActive);
  const activeName =
    t(tabs.find((tab) => tab.id === activeTab)?.name ?? "").toLocaleUpperCase(locale());

  const productRow = (p: Product, range: MatchRange | null): Row => {
    const qty = qtyOf(stockMoves, p.id);
    return { id: p.id, name: p.name, balance: qty, range, product: { qty, unit: unitShort(p.unit), critical: isCritical(p, qty) } };
  };
  const thisMonth = monthRange(0);
  /** Gider kalemi satırı: tutar olarak bu ayın gideri, ödenmemiş tutar ayrıca */
  const expenseRow = (c: Customer, range: MatchRange | null): Row => ({
    id: c.id,
    name: c.name,
    balance: expenseTotal(transactions, new Set([c.id]), thisMonth),
    range,
    expense: (() => {
      const unpaid = unpaidOf(transactions, c.id);
      return { unpaid, due: unpaid > 0 ? nearestDue(transactions, c.id) : null };
    })(),
  });
  const allRows: Row[] = (stockActive
    ? tabProducts.map((p) => productRow(p, null))
    : members.map((c) =>
        expenseActive
          ? expenseRow(c, null)
          : {
              id: c.id,
              name: c.name,
              balance: balanceOf(transactions, c.id),
              range: null,
            },
      ))
    .sort((a, b) => {
      if (listSort === "balance-asc") return a.balance - b.balance || a.name.localeCompare(b.name, locale());
      if (listSort === "balance-desc") return b.balance - a.balance || a.name.localeCompare(b.name, locale());
      return a.name.localeCompare(b.name, locale());
    });

  /** Basılı tutulan kayıt: altında arşivle / sil kartı açılır */
  const [sheetFor, setSheetFor] = useState<{ id: string; name: string } | null>(null);
  /** Basılı tutulan ürün: silme onayı */
  const [productSheet, setProductSheet] = useState<{ id: string; name: string } | null>(null);

  const searching = searchOpen && query.trim() !== "";
  // Aramada isim başında eşleşenler öne gelir, sonra alfabetik sıra
  // Arama tüm sekmelerde yapılır (arşivdekiler hariç); başka sekmedeki kayıt da bulunur
  const rows: Row[] = searching
    ? [
        ...parties
          .filter((c) => !c.archived)
          .map((c): Row =>
            expenseIds.has(c.id)
              ? expenseRow(c, findMatch(c.name, query))
              : { id: c.id, name: c.name, balance: balanceOf(transactions, c.id), range: findMatch(c.name, query) },
          ),
        ...products.map((p) => productRow(p, findMatch(p.name, query))),
      ]
        .filter((r) => r.range !== null)
        .sort(
          (a, b) =>
            a.range![0] - b.range![0] || a.name.localeCompare(b.name, locale()),
        )
    : allRows;

  function closeSearch() {
    setSearchOpen(false);
    setQuery("");
  }

  return (
    <div className="app">
      {sheetFor && (
        <PartyActionSheet
          name={sheetFor.name}
          onArchive={() => {
            onArchive(sheetFor.id);
            setSheetFor(null);
          }}
          // Peşin satış kaydı silinemez: silinseydi tüm peşin satışların kasaya giren parası da silinirdi
          onDelete={
            sheetFor.id === CASH_SALE_PARTY
              ? undefined
              : () => {
                  if (window.confirm(t("{name} silinsin mi? Kişinin tüm işlemleri de silinir.", { name: sheetFor.name }))) {
                    onDeleteParty(sheetFor.id);
                  }
                  setSheetFor(null);
                }
          }
          onClose={() => setSheetFor(null)}
        />
      )}
      {productSheet && (
        <div className="party-sheet-layer" onClick={() => setProductSheet(null)}>
          <div className="party-sheet" role="alertdialog" aria-label={productSheet.name} onClick={(e) => e.stopPropagation()}>
            <p className="party-sheet-title">{productSheet.name}</p>
            <p className="party-sheet-sub">
              {t("{name} silinsin mi? Ürünün tüm stok hareketleri de silinir; müşteri ve tedarikçi hesaplarına işlenmiş tutarlar kalır.", { name: productSheet.name })}
            </p>
            <button
              type="button"
              className="party-sheet-btn is-danger"
              onClick={() => {
                haptic("warning");
                onDeleteProduct(productSheet.id);
                setProductSheet(null);
              }}
            >
              {t("Sil")}
            </button>
            <button type="button" className="party-sheet-btn is-cancel" onClick={() => setProductSheet(null)}>
              {t("Vazgeç")}
            </button>
          </div>
        </div>
      )}
      {searchOpen ? (
        <header className="topbar topbar-search">
          <div className="search-field" role="search">
            <Svg d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3" />
            <input
              id="customer-search"
              type="search"
              autoFocus
              autoComplete="off"
              placeholder={labels.search}
              aria-label={labels.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
                if (e.key === "Enter" && searching && rows[0]) {
                  if (rows[0].product) onSelectProduct(rows[0].id);
                  else onSelectParty(rows[0].id);
                }
              }}
            />
            {query && (
              <button
                className="search-clear"
                type="button"
                aria-label={t("Aramayı temizle")}
                onClick={() => setQuery("")}
              >
                ×
              </button>
            )}
          </div>
          <button className="search-cancel" type="button" onClick={closeSearch}>
            {t("Vazgeç")}
          </button>
        </header>
      ) : (
        <>
          {/* Üst çubuk */}
          <header className="topbar">
            {/* Hesabım logosu: yalnızca geniş ekranda, üst şeridin en solunda görünür */}
            <svg className="topbar-logo" viewBox="0 0 1024 1024" aria-hidden="true">
              <defs>
                <linearGradient id="topbar-logo-bg" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#24497a" />
                  <stop offset="1" stopColor="#14304a" />
                </linearGradient>
              </defs>
              <rect width="1024" height="1024" fill="url(#topbar-logo-bg)" />
              <path d="M276 760V264h88v206h296V264h88v496h-88V552H364v208z" fill="#f5f7fa" />
              <path d="M338 824 L400 884 L526 758" fill="none" stroke="#3fbf82" strokeWidth="40" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <button
              className="topbar-menu"
              aria-label={t("Menüyü aç")}
              aria-haspopup="dialog"
              onClick={() => {
                haptic("light");
                onOpenMenu();
              }}
            >
              {t("Menü")}
            </button>
            <div className="company-pill" onClick={openPlus}>
              <span
                className="company-mark"
                ref={markRef}
                aria-hidden="true"
                style={{ color: businessColor(Math.max(0, businessList(serverBusinesses).findIndex((b) => b.id === activeWorkspace()))) }}
              >
                {profile.logo ? <img src={profile.logo} alt="" /> : <Svg d={SHOP_ICON} />}
              </span>
              <span className="company-text">
                <strong>{profile.name || BRAND}</strong>
                {profile.email && <small>{profile.email}</small>}
              </span>
            </div>
            {deleteTarget && (
              <DeleteBusinessDialog id={deleteTarget.id} name={deleteTarget.name} onClose={() => setDeleteTarget(null)} />
            )}
            {plusAt && (
              <BusinessPlus
                top={plusAt.top}
                left={plusAt.left}
                businesses={businessList(serverBusinesses).map((b, i) => ({ ...b, color: businessColor(i) }))}
                activeId={activeWorkspace()}
                onSwitch={(id) => switchWorkspace(id)}
                onDelete={(id) => {
                  const b = businessList(serverBusinesses).find((x) => x.id === id);
                  setPlusAt(null);
                  setDeleteTarget({ id, name: b?.name ?? "" });
                }}
                canAdd={canCreateBusiness}
                businessCount={businessList(serverBusinesses).length}
                onPlans={onPlans}
                onClose={() => setPlusAt(null)}
                onAdd={() => {
                  setPlusAt(null);
                  onOpenPlans();
                }}
              />
            )}
            <div className="topbar-actions">
              <button
                className="icon-btn"
                aria-label={t("Kayıt ara")}
                onClick={() => setSearchOpen(true)}
              >
                <Svg d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3" />
              </button>
              <button
                className="icon-btn"
                aria-label={labels.add}
                onClick={() => {
                  haptic("light");
                  onNewParty();
                }}
              >
                <Svg d="M12 5v14M5 12h14" />
              </button>
            </div>
          </header>

        </>
      )}

      <div className="scroll-wrap">
        <div className="scroll" ref={scrollRef} onScroll={onScrollSummary}>
          {/* Özet bölümü: gelir ve gider grafiği (basılı tutunca dönem seçilir). Yukarıda sabit
              durur, alt bölüm kayarak üzerini kapatır. */}
          {!searchOpen && (
            <section className="summary" ref={summaryRef}>
              <StatsCarousel transactions={transactions} parties={parties} expenseIds={expenseIds} />
            </section>
          )}

          {/* Alt bölüm: kasa ve etkin sekmenin kayıtları (aramada yalnızca etkin sekmede arama yapılır) */}
      <section className="sheet" style={{ minHeight: sheetMin || undefined }}>

        {!searchOpen && (
          <ul className="list">
            <li>
              <button
                className="row row-big"
                aria-label={t("Kasa: nakit ve banka")}
                onClick={() => {
                  haptic("light");
                  // İlk dokunuş tutarı gösterir; tutar açıkken bir kez daha dokununca kasa açılır
                  if (!cashRevealed) {
                    setCashRevealed(true);
                    return;
                  }
                  onOpenKasa();
                }}
              >
                <span className="row-name">{t("Kasa")}</span>
                <span className="row-amount">
                  {cashRevealed ? money.format(cashTotal(transactions, accounts)) : "••••••"}
                  <span className="row-chevron" aria-hidden="true">
                    ›
                  </span>
                </span>
              </button>
            </li>
          </ul>
        )}


        {/* Sekmeler yukarı çıkınca üstte sabit kalır; altındaki liste kaymaya devam eder */}
        <div className="sheet-head">
        {searchOpen ? (
          <div className="group-head">
            <span>{searching ? t("ARAMA SONUÇLARI") : activeName}</span>
            <span className="group-total" aria-live="polite">
              {searching
                ? t("{n} sonuç", { n: rows.length })
                : labels.count(rows.length)}
            </span>
          </div>
        ) : (
          <PartyTabs
            tabs={tabs}
            active={activeTab}
            onCreate={onCreateTab}
            onRename={onRenameTab}
            onDelete={onDeleteTab}
            onSelect={onSelectTab}
          />
        )}

        </div>

        <div className="party-list">
        {nextStep && !searchOpen && (
          <div className="next-step" role="note">
            <div className="next-step-text">
              <strong>{t("Müşterilerinizi ekleyin")}</strong>
              <p>{t("Kimin ne kadar borcu olduğunu tek ekranda görmek için müşterilerinizi ekleyin.")}</p>
            </div>
            <div className="next-step-actions">
              <button
                type="button"
                className="next-step-btn"
                onClick={() => {
                  haptic("light");
                  nextStep.onAdd();
                }}
              >
                {contactPickerAvailable() ? t("Rehberden seç") : t("Yeni müşteri ekle")}
              </button>
              <button type="button" className="next-step-close" onClick={nextStep.onDismiss}>
                {t("Kapat")}
              </button>
            </div>
          </div>
        )}
        {rows.length === 0 && nextStep && !searchOpen ? null : rows.length === 0 ? (
          <div className="search-empty">
            <p>
              {searching
                ? t("“{q}” ile eşleşen kayıt yok.", { q: query.trim() })
                : labels.empty}
            </p>
            <button type="button" className="help-link" onClick={onNewParty}>
              {labels.add}
            </button>
          </div>
        ) : (
          <ul className="list">
            {rows.map((r, i) => (
              <li key={r.id}>
                <PartyRow
                  buttonRef={r.id === highlightId ? highlightRef : undefined}
                  className={`row ${searching ? "is-match" : ""} ${searching && i === 0 ? "is-top" : ""} ${r.id === highlightId ? "is-new" : ""}`}
                  onOpen={() => (r.product ? onSelectProduct(r.id) : onSelectParty(r.id))}
                  onHold={() => {
                    if (r.product) {
                      setProductSheet({ id: r.id, name: r.name });
                      return;
                    }
                    setSheetFor({ id: r.id, name: r.name });
                  }}
                >
                  {r.expense ? (
                    <span className="row-name row-name-stack">
                      <span className="row-name-text">
                        <Highlight text={r.name} range={r.range} />
                      </span>
                      <small className={r.expense.unpaid > 0 ? "row-sub is-debt" : "row-sub"}>
                        {r.expense.unpaid > 0
                          ? [t("Ödenecek {amount}", { amount: money.format(r.expense.unpaid) }), dueNote(r.expense.due)].filter(Boolean).join(" · ")
                          : t("Bu ay")}
                      </small>
                    </span>
                  ) : (
                    <span className="row-name">
                      <Highlight text={r.name} range={r.range} />
                    </span>
                  )}
                  {r.product ? (
                    <span className={`row-amount row-qty ${r.product.critical || r.product.qty < 0 ? "is-debt" : ""}`}>
                      {formatQty(r.product.qty)} {r.product.unit}
                    </span>
                  ) : (
                    <span className={`row-amount ${!r.expense && r.balance < 0 ? "is-debt" : ""}`}>
                      {money.format(r.balance)}
                    </span>
                  )}
                </PartyRow>
              </li>
            ))}
          </ul>
        )}
        {usage && !searchOpen && (
          <button
            type="button"
            className={`usage-note ${usage.used >= usage.max ? "is-full" : ""}`}
            onClick={() => {
              haptic("light");
              usage.onOpen();
            }}
          >
            <span>{t("Bu sekmede {max} kayıt hakkınızdan {n} tanesini kullandınız.", { max: usage.max, n: usage.used })}</span>
            <b>{t("Premium'u incele")}</b>
          </button>
        )}
        </div>
      </section>
        </div>
      </div>
    </div>
  );
}
