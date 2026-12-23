import { useEffect, useRef, useState } from "react";

/** Kapanış animasyonunun süresi (ms); menü bu süre dolunca gerçekten kapanır */
const CLOSE_MS = 260;
import { haptic } from "../lib/haptics";
import { MENU_ITEMS, SUPPORT_ICON, type MenuPage } from "../lib/menu";
import { CURRENT_PLAN, LIMITS, PLAN_NAME, canAddBusiness, canUseTeam, planName, switchLabel } from "../lib/plan";

/** "Esnaf arkadaşına öner" simgesi: paylaş */
const RECOMMEND_ICON = "M12 15V4M8 7.5L12 3.5l4 4M7 11H5.5v9h13v-9H17";

/** Sabit menüdeki "Ana sayfa" simgesi */
const HOME_ICON = "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10";

/** Şimdilik menüde gösterilmeyen sayfalar; kodları durur, listeden çıkarılarak tekrar açılabilir */
const HIDDEN_PAGES: MenuPage[] = [];
import { Svg } from "./Icon";
import { BRAND, t } from "../lib/i18n";
import { activeWorkspace, switchWorkspace } from "../lib/storage";
import { STORE_ICON } from "./BusinessPlus";
import { appVersion } from "../lib/version";
import { canInstall, onInstallChange, promptInstall } from "../lib/install";
import { recommendApp } from "../lib/recommend";

/**
 * Soldan açılan yarı genişlikte menü penceresi. Seçenekler: işletme profili, hesaplarım, raporlar,
 * notlar, kişiler, bildirimler, ayarlar; biraz boşluktan sonra en altta "Destek al".
 */
export default function MenuDrawer({
  unread,
  businesses,
  canCreateBusiness,
  onNavigate,
  onClose,
  onSignOut,
  isMember = false,
  docked = false,
  activePage = null,
  onHome,
}: {
  /** Okunmamış bildirim sayısı; Bildirimler satırında rozet olarak görünür */
  unread: number;
  /** Geçiş yapılabilecek işletmeler: bu cihazdakiler ve sunucudaki ortak işletmeler */
  businesses: { id: string; name: string }[];
  /** Yalnızca yetkili kişi (sahip ya da bireysel kullanıcı) yeni işletme ekleyebilir */
  canCreateBusiness: boolean;
  onNavigate: (page: MenuPage) => void;
  onClose: () => void;
  /** Giriş yapılmışsa çıkış yapar; yoksa Çıkış yap satırı gösterilmez */
  onSignOut?: () => void;
  /** Ortak işletmede üye: ekibi yetkili yönetir, Ekiplerim paketlere değil açıklamaya götürür */
  isMember?: boolean;
  /** Geniş ekran: menü solda sabit durur; arka perde, açılış ve kapanış animasyonu yoktur */
  docked?: boolean;
  /** Sabit menüde açık olan sayfa vurgulanır (ana sayfada null) */
  activePage?: MenuPage | null;
  /** Sabit menüde en üstteki "Ana sayfa" satırı */
  onHome?: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const [bizOpen, setBizOpen] = useState(false);
  /** Paylaşım penceresi açılamadığında öneri mesajı panoya kopyalandı */
  const [copied, setCopied] = useState(false);
  const currentId = activeWorkspace();
  const [closing, setClosing] = useState(false);
  // Bilgisayarda tarayıcı izin verdiyse "Uygulamayı bilgisayara yükle" satırı görünür
  const [installable, setInstallable] = useState(canInstall);
  useEffect(() => onInstallChange(() => setInstallable(canInstall())), []);

  useEffect(() => {
    if (docked) return;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** Önce kapanış animasyonu oynar, sonra menü kapanır ve varsa ardından iş yapılır */
  function requestClose(after?: () => void) {
    if (docked) {
      after?.();
      return;
    }
    if (closing) return;
    setClosing(true);
    haptic("light");
    window.setTimeout(() => {
      onClose();
      after?.();
    }, CLOSE_MS);
  }

  /** Sınır doluysa işletme ekleme yerine paketler açılır */
  function addBusiness() {
    haptic("light");
    onNavigate((canAddBusiness(businesses.length) ? "newbusiness" : "limit:businesses") as MenuPage);
  }

  function open(page: MenuPage) {
    haptic("light");
    // Ekiplerim sayfası ücretsiz pakette neden kapalı olduğunu kendisi açıklar ve paketlere yönlendirir.
    // Yalnızca giriş yapılmamışsa (ekip sayfası açılamaz) doğrudan paketler gösterilir.
    const target = page === "team" && !canUseTeam() && !isMember && !onSignOut ? "plans" : page;
    requestClose(() => onNavigate(target));
  }

  const panel = (
      <aside
        className={`drawer ${docked ? "is-docked" : ""} ${closing ? "is-closing" : ""}`}
        ref={panelRef}
        tabIndex={-1}
        role={docked ? "navigation" : "dialog"}
        aria-modal={docked ? undefined : true}
        aria-label={t("Menü")}
        onClick={(e) => e.stopPropagation()}
      >
        {docked && (
          <button type="button" className="drawer-brand" onClick={() => onHome?.()} aria-label={t("Ana sayfa")}>
            <span className="drawer-brand-logo" aria-hidden="true">H</span>
            <span>{BRAND}</span>
          </button>
        )}
        {/* Plan kartı: mevcut paket ve yükseltme */}
        <div className="plan-card">
          <div className="plan-card-text">
            <span className="plan-card-label">{t("Paket: {p}", { p: t(planName()) })}</span>
            <small>{t("{b} işletme · {s} sekme · {k} kayıt", { b: LIMITS[CURRENT_PLAN].businesses === Infinity ? "∞" : LIMITS[CURRENT_PLAN].businesses, s: LIMITS[CURRENT_PLAN].tabs === Infinity ? "∞" : LIMITS[CURRENT_PLAN].tabs, k: LIMITS[CURRENT_PLAN].itemsPerTab === Infinity ? "∞" : LIMITS[CURRENT_PLAN].itemsPerTab })}</small>
          </div>
          <button type="button" className="plan-card-btn" onClick={() => open("plans")}>
            {CURRENT_PLAN === "premium" ? t("Paketler") : switchLabel(t(PLAN_NAME.premium))}
          </button>
        </div>

        {/* Açık olan işletmenin adı; dokununca altında işletme listesi (varsa) ve + açılır */}
        <div className="drawer-head">
          <button
            type="button"
            className="drawer-biz-toggle"
            aria-expanded={bizOpen}
            onClick={() => {
              haptic("light");
              setBizOpen((v) => !v);
            }}
          >
            <span className="drawer-biz-mark" aria-hidden="true">
              <Svg d={STORE_ICON} />
            </span>
            <span className="drawer-biz-title">{businesses.find((b) => b.id === currentId)?.name ?? BRAND}</span>
          </button>
        </div>
        {bizOpen && (
          <>
            {businesses.length > 1 && (
              <div className="drawer-biz-list" role="list" aria-label={t("İşletmelerim")}>
                {businesses.map((b) => {
                  const isCurrent = b.id === currentId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      role="listitem"
                      className={isCurrent ? "drawer-biz-item is-current" : "drawer-biz-item"}
                      disabled={isCurrent}
                      onClick={() => switchWorkspace(b.id)}
                    >
                      <span className="drawer-biz-mark" aria-hidden="true">
                        <Svg d={STORE_ICON} />
                      </span>
                      <span className="drawer-biz-name">{b.name}</span>
                      {isCurrent && <small aria-hidden="true">✓</small>}
                    </button>
                  );
                })}
              </div>
            )}
            {canCreateBusiness && (
              <button type="button" className="drawer-biz-add" aria-label={t("İşletme ekle")} onClick={addBusiness}>
                +
              </button>
            )}
          </>
        )}

        <nav className="drawer-nav" aria-label={t("Menü seçenekleri")}>
          {docked && (
            <button
              type="button"
              className={`drawer-item ${activePage === null ? "is-active" : ""}`}
              aria-current={activePage === null ? "page" : undefined}
              onClick={() => onHome?.()}
            >
              <Svg d={HOME_ICON} />
              <span className="drawer-label">{t("Ana sayfa")}</span>
            </button>
          )}
          {MENU_ITEMS.filter((item) => !HIDDEN_PAGES.includes(item.page)).map((item) => (
            <button
              key={item.page}
              type="button"
              className={`drawer-item ${docked && activePage === item.page ? "is-active" : ""}`}
              aria-current={docked && activePage === item.page ? "page" : undefined}
              onClick={() => open(item.page)}
            >
              <Svg d={item.icon} />
              <span className="drawer-label">{t(item.label)}</span>
              {item.page === "notifications" && unread > 0 && (
                <span className="drawer-badge" aria-label={t("{n} okunmamış", { n: unread })}>
                  {unread}
                </span>
              )}
              <span className="drawer-chevron" aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </nav>

        <div className="drawer-spacer" />

        {/* En altta: destek al. Çıkış yap Ayarlar sayfasının en altındadır. */}
        {/* Uygulama sürümü: hangi derlemenin yüklü olduğu buradan anlaşılır */}
        <p className="drawer-version">{t("Sürüm {v}", { v: appVersion() })}</p>
        <nav className="drawer-nav drawer-footer" aria-label={t("Ekip ve hesap")}>
          {installable && (
            <button
              type="button"
              className="drawer-item drawer-install"
              onClick={() => {
                haptic("light");
                void promptInstall();
              }}
            >
              <Svg d="M12 4v11M7 10l5 5 5-5M4 20h16" />
              <span className="drawer-label">{t("Uygulamayı bilgisayara yükle")}</span>
            </button>
          )}
          <button
            type="button"
            className="drawer-item"
            data-track="oner"
            onClick={() => {
              haptic("light");
              setCopied(false);
              void recommendApp().then((r) => setCopied(r === "copied"));
            }}
          >
            <Svg d={RECOMMEND_ICON} />
            <span className="drawer-label">{t("Esnaf arkadaşına öner")}</span>
            <span className="drawer-chevron" aria-hidden="true">›</span>
          </button>
          {copied && <p className="drawer-note" role="status">{t("Mesaj kopyalandı.")}</p>}
          <button type="button" className="drawer-item" onClick={() => open("support")}>
            <Svg d={SUPPORT_ICON} />
            <span className="drawer-label">{t("Destek al")}</span>
            <span className="drawer-chevron" aria-hidden="true">›</span>
          </button>
        </nav>
      </aside>
  );
  if (docked) return panel;
  return (
    <div className={`drawer-backdrop ${closing ? "is-closing" : ""}`} onClick={() => requestClose()}>
      {panel}
    </div>
  );
}
