import { Fragment, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { CURRENT_PLAN, CURRENT_PRODUCT, PLAN_NAME, planName, switchLabel, type Plan } from "../lib/plan";
import { buyPlan, loadProducts, ownsOnDevice, PENDING_MESSAGE, PREMIUM_OPTIONS, planProduct, purchasesAvailable, refreshPlan, restorePlan } from "../lib/purchases";
import { haptic } from "../lib/haptics";
import { locale, t } from "../lib/i18n";
import { SUPPORT_ICON } from "../lib/menu";
import PageHeader from "./PageHeader";

/** Paket kartları (en üst paket önce): fiyat yıllık TL, özellikler kısa ve açık cümlelerle */
const PLANS: {
  id: Plan;
  tagline: string;
  price: number;
  tone: "free" | "pro" | "plus" | "prem";
  badge?: string;
  lines: string[];
}[] = [
  {
    id: "premium",
    tagline: "Sınır istemeyenler için",
    price: 1299.99,
    tone: "prem",
    badge: "SINIRSIZ",
    lines: [
      "İşletme sayısında sınır olmadan çalışın.",
      "Sekme ve kayıt sayısında sınır olmadan kayıt tutun.",
      "Ekip üyesi sınırı olmadan ekibinizi büyütün.",
    ],
  },
  {
    id: "proplus",
    tagline: "Büyüyen işletmeler için",
    price: 899.99,
    tone: "plus",
    lines: [
      "Altı işletmeyi tek hesaptan yönetin.",
      "10 sekmeye kadar liste oluşturun.",
      "Her listede 40 kayda kadar kayıt tutun.",
      "Siz dahil beş kişilik bir ekiple çalışın.",
    ],
  },
  {
    id: "pro",
    tagline: "Küçük ekipler için",
    price: 499.99,
    tone: "pro",
    badge: "EN UYGUN FİYAT",
    lines: [
      "Üç işletmeyi ayrı defterlerde yönetin.",
      "Müşteriler ve tedarikçiler dahil 8 sekmeye kadar liste oluşturun.",
      "Her listede 20 kayda kadar kişi ve firma ekleyin.",
      "Siz dahil üç kişilik bir ekiple birlikte çalışın.",
    ],
  },
  {
    id: "free",
    tagline: "Başlamak için",
    price: 0,
    tone: "free",
    lines: [
      "Bir işletme ile başlayın.",
      "4 sekmeye kadar liste oluşturun.",
      "Her listede 10 kayda kadar kayıt tutun.",
    ],
  },
];

/** Paket sırası: yalnızca mevcut paket ve üstündekiler gösterilir */
const RANK: Record<Plan, number> = { free: 0, pro: 1, proplus: 2, premium: 3 };

/**
 * Ödeme (Apple abonelikleri) açılana kadar false. İlk sürümde yalnızca ücretsiz paket gösterilir;
 * ürünler App Store Connect'te hazır olunca true yapılıp satın alma bağlanır.
 */
const PURCHASES_OPEN = purchasesAvailable();

/**
 * Premium'un aylık ve yeni yıllık (1.999,99) seçenekleri. Kapalıyken 1.6'daki düzen geçerlidir: Pro, Pro Plus ve
 * Premium yıllık (premium.yearly, 1.299,99). Aylık seçenek denenmek istenirse true yapılır.
 */
const PREMIUM_OPTIONS_ON = false;

/** Android'de abonelik Google Play üzerinden yürür; metin ve yönetim bağlantısı ona göre gösterilir */
const ON_ANDROID = Capacitor.getPlatform() === "android";
const MANAGE_URL = ON_ANDROID
  ? "https://play.google.com/store/account/subscriptions?package=com.hesabimmuhasebe"
  : "https://apps.apple.com/account/subscriptions";

/** Fiyat: tam sayı değilse kuruşla gösterilir (ör. ₺499,99) */
const price = (value: number) =>
  value === 0
    ? "₺0"
    : `₺${value.toLocaleString(locale(), { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Para tutarı, App Store'un para birimiyle (ör. ₺166,67) */
const money = (value: number, currency: string) => {
  try {
    return new Intl.NumberFormat(locale(), { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  } catch {
    return value.toFixed(2);
  }
};

/** Üstteki görsel: mağaza, yükselen grafik ve taç; uygulamanın mavi tonlarında */
function Hero() {
  return (
    <svg className="paywall-hero-art" viewBox="0 0 320 120" aria-hidden="true">
      <defs>
        <linearGradient id="pw-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e3a5f" />
          <stop offset="1" stopColor="#3c8fd9" />
        </linearGradient>
      </defs>
      <rect width="320" height="120" rx="20" fill="url(#pw-bg)" />
      <circle cx="262" cy="26" r="44" fill="#ffffff" opacity="0.07" />
      <circle cx="40" cy="112" r="56" fill="#ffffff" opacity="0.05" />
      <g fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
        <path d="M46 92V58l14-12 14 12v34M42 92h44M61 92V76h10v16M70 66h2M66 66h2" />
      </g>
      <g fill="#ffffff" opacity="0.85">
        <rect x="140" y="78" width="14" height="22" rx="3" />
        <rect x="162" y="64" width="14" height="36" rx="3" />
        <rect x="184" y="50" width="14" height="50" rx="3" />
        <rect x="206" y="38" width="14" height="62" rx="3" />
      </g>
      <path d="M134 44 L152 58 L172 36 L196 52 L224 22" fill="none" stroke="#3fbf82" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M262 30 L270 42 L282 26 L294 42 L302 30 L300 52 L264 52 Z" fill="#d9a441" />
    </svg>
  );
}

/** Paketler sayfası: üstte görsel, altta paket kartları, abonelik bilgisi ve geri yükleme */
export default function PlansPage({
  onBack,
  onPrivacy,
  onTerms,
  reason,
}: {
  onBack: () => void;
  onPrivacy: () => void;
  onTerms: () => void;
  /** Sınır uyarısından gelindiyse hangi sınırın dolduğunu anlatan metin */
  reason?: string | null;
}) {
  // App Store'dan gelen fiyatlar (yalnızca yerel uygulamada); satın alma sürüyorsa düğmeler kilitlenir
  const [storePrices, setStorePrices] = useState<Record<string, string>>({});
  // Sayısal fiyatlar: "ayda şu kadar" ve tasarruf oranı hesabı için (para birimi App Store'dan)
  const [storeAmounts, setStoreAmounts] = useState<Record<string, { price: number; currency: string }>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Paket değişince sayfa yeni paketle yeniden çizilir (uygulama yeniden başlatılmaz, veriler yerinde kalır)
  const [shownPlan, setShownPlan] = useState<Plan>(CURRENT_PLAN);
  function showPlan(plan: Plan | null) {
    if (plan && plan !== shownPlan) {
      setShownPlan(plan);
      if (plan !== "free") setMessage(t("{p} paketiniz etkin.", { p: t(planName(plan)) }));
    }
  }
  useEffect(() => {
    if (!PURCHASES_OPEN) return;
    // Sayfa açılınca paket Apple'dan tekrar okunur; farklıysa uygulama yeni paketle açılır
    void refreshPlan().then(showPlan);
    loadPrices();
  }, []);

  // Fiyatlar gelmezse düğmeler kilitli kalmasın: "Tekrar dene" ile yeniden istenir
  const [pricesFailed, setPricesFailed] = useState(false);
  function loadPrices() {
    setPricesFailed(false);
    loadProducts()
      .then((products) => {
        if (products.length === 0) throw new Error("bos");
        const map: Record<string, string> = {};
        const amounts: Record<string, { price: number; currency: string }> = {};
        for (const p of products) {
          map[p.identifier] = p.priceString;
          const { price: amount, currencyCode } = p as { price?: number; currencyCode?: string };
          if (typeof amount === "number" && amount > 0 && currencyCode) amounts[p.identifier] = { price: amount, currency: currencyCode };
        }
        setStorePrices(map);
        setStoreAmounts(amounts);
        setMessage(null);
      })
      .catch(() => {
        setPricesFailed(true);
        setMessage(t("Fiyatlar alınamadı; bağlantınızı kontrol edin."));
      });
  }

  async function purchase(plan: Exclude<Plan, "free">, productId?: string) {
    if (busy) return;
    haptic("medium");
    setBusy(true);
    setMessage(null);
    try {
      await buyPlan(plan, productId);
      showPlan(CURRENT_PLAN);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      if (/cancel/i.test(reason)) {
        // Vazgeçme ya da Apple'ın "Bu öğeye abonesiniz" penceresi: paket sunucuda tekrar kontrol edilir.
        // "Başka hesapta" uyarısı yalnızca bu paket telefonda zaten etkinse gösterilir (düz vazgeçmede değil).
        const owned = await ownsOnDevice(plan);
        try {
          showPlan(await refreshPlan(true));
        } catch (err) {
          if (owned) setMessage(err instanceof Error ? err.message : String(err));
        }
      } else if (reason === PENDING_MESSAGE()) {
        setMessage(reason);
      } else {
        setMessage(`${t("Satın alma tamamlanamadı.")} ${reason}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (busy) return;
    haptic("light");
    setBusy(true);
    setMessage(null);
    try {
      const plan = await restorePlan();
      if (plan === "free") setMessage(t("Geri yüklenecek aktif abonelik bulunamadı."));
      else {
        showPlan(plan);
        setMessage(t("{p} paketiniz geri yüklendi.", { p: t(planName(plan)) }));
      }
    } catch (e) {
      setMessage(`${t("Geri yükleme yapılamadı.")} ${String(e instanceof Error ? e.message : e)}`);
    } finally {
      setBusy(false);
    }
  }
  // Premium yıllık öne çıkarılır: aylığa göre tasarruf ve "ayda şu kadar" (yalnızca iOS, fiyatlar geldiyse)
  const yearlyAmount = storeAmounts[PREMIUM_OPTIONS.yearly];
  const monthlyAmount = storeAmounts[PREMIUM_OPTIONS.monthly];
  const perMonth = yearlyAmount ? money(yearlyAmount.price / 12, yearlyAmount.currency) : null;
  const saving =
    yearlyAmount && monthlyAmount && monthlyAmount.currency === yearlyAmount.currency
      ? Math.round((1 - yearlyAmount.price / (monthlyAmount.price * 12)) * 100)
      : null;
  const showMonthly = PREMIUM_OPTIONS_ON && PURCHASES_OPEN && !ON_ANDROID && shownPlan !== "premium";

  return (
    <div className="cust-page">
      <PageHeader title={t("İşletme paketleri")} subtitle={t("{p} paketini kullanıyorsunuz", { p: t(planName(shownPlan)) })} icon={SUPPORT_ICON} onBack={onBack} />
      {reason && (
        <p className="paywall-reason" role="status">
          {reason}
        </p>
      )}
      <div className="paywall">
        <div className="paywall-hero">
          <Hero />
          <h2 className="paywall-title">{t("İşletmeniz büyüdükçe Hesabım da büyüsün")}</h2>
          <p className="paywall-lead">{t("Daha fazla işletme, sekme ve kayıt için paketinizi yükseltin.")}</p>
        </div>

        {/* Mevcut paket ve üstündekiler gösterilir (Premium, Pro Plus, Pro); uygun fiyatlı paketler satışın yarısını getiriyordu */}
        {PLANS.filter((p) => RANK[p.id] >= RANK[shownPlan] && (PURCHASES_OPEN || p.id === "free")).map((p) => {
          const current = p.id === shownPlan;
          // iOS'ta Premium iki seçenekle satılır (aylık ve yıllık); Android'de şimdilik tek yıllık ürün
          const twoOptions = PREMIUM_OPTIONS_ON && p.id === "premium" && !current && !ON_ANDROID && PURCHASES_OPEN;
          // Mevcut abone kendi ürününün fiyatını görür (ör. aylık ya da yeni yıllık Premium); diğerlerine satıştaki ürün gösterilir
          const cardPriceId =
            p.id === "free"
              ? ""
              : current && CURRENT_PRODUCT && !ON_ANDROID
                ? CURRENT_PRODUCT
                : twoOptions
                  ? PREMIUM_OPTIONS.yearly
                  : planProduct(p.id as Exclude<Plan, "free">);
          const monthlyCard = /monthly/.test(cardPriceId);
          return (
            <Fragment key={p.id}>
            <section className={`paywall-card tone-${p.tone} ${current ? "is-current" : ""} ${twoOptions ? "is-yearly" : ""}`} aria-label={t(PLAN_NAME[p.id])}>
              {(current || p.badge) && (
                <span className="paywall-badge">
                  {current
                    ? t("MEVCUT PAKET")
                    : twoOptions
                      ? saving && saving > 0
                        ? t("EN AVANTAJLI · %{n} TASARRUF", { n: saving })
                        : t("EN AVANTAJLI")
                      : t(p.badge ?? "")}
                </span>
              )}
              <div className="paywall-top">
                <div>
                  <h3 className="paywall-name">
                    {p.id === "premium" && (
                      <svg className="paywall-crown" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
                      </svg>
                    )}
                    {twoOptions ? t("Premium Yıllık") : current ? t(planName(p.id)) : t(PLAN_NAME[p.id])}
                  </h3>
                  <p className="paywall-tag">{twoOptions ? t("Yıllık abonelik · 12 ay sınırsız") : t(p.tagline)}</p>
                </div>
                <p className="paywall-price">
                  {/* Fiyat App Store'dan geldiyse o gösterilir (ülkeye göre para birimi doğru olur) */}
                  {(cardPriceId && storePrices[cardPriceId]) || price(p.price)}
                  <small>{p.price === 0 ? t("sonsuza kadar") : monthlyCard ? t("aylık") : t("yıllık")}</small>
                </p>
              </div>
              {twoOptions && perMonth && <p className="paywall-permonth">{t("Ayda yalnızca {p}", { p: perMonth })}</p>}
              <ul className="paywall-lines">
                {p.lines.map((line) => (
                  <li key={line}>{t(line)}</li>
                ))}
              </ul>
              {current || p.id === "free" ? (
                <button type="button" className="paywall-btn" disabled>
                  {current ? t("Kullanılıyor") : t("Ücretsiz")}
                </button>
              ) : twoOptions ? (
                // Ana seçenek yıllık Premium; aylık seçenek sayfanın altında küçük bir bağlantı olarak durur
                <button
                  type="button"
                  className="paywall-btn"
                  disabled={busy || !storePrices[PREMIUM_OPTIONS.yearly]}
                  onClick={() => void purchase("premium", PREMIUM_OPTIONS.yearly)}
                >
                  {storePrices[PREMIUM_OPTIONS.yearly] ? switchLabel(t(PLAN_NAME.premium)) : t("Fiyat bekleniyor…")}
                </button>
              ) : (
                <button
                  type="button"
                  className="paywall-btn"
                  disabled={busy || !storePrices[planProduct(p.id as Exclude<Plan, "free">)]}
                  onClick={() => void purchase(p.id as Exclude<Plan, "free">)}
                >
                  {storePrices[planProduct(p.id as Exclude<Plan, "free">)]
                    ? switchLabel(t(PLAN_NAME[p.id]))
                    : t("Fiyat bekleniyor…")}
                </button>
              )}
            </section>
            {/* Aylık seçenek Premium kartının hemen altında, ikincil düğme olarak */}
            {p.id === "premium" && showMonthly && (
              <button
                type="button"
                className="paywall-monthly"
                disabled={busy || !storePrices[PREMIUM_OPTIONS.monthly]}
                onClick={() => void purchase("premium", PREMIUM_OPTIONS.monthly)}
              >
                {storePrices[PREMIUM_OPTIONS.monthly]
                  ? t("Aylık ödemeyi tercih ederim · {p} / ay", { p: storePrices[PREMIUM_OPTIONS.monthly] })
                  : t("Fiyat bekleniyor…")}
              </button>
            )}
            </Fragment>
          );
        })}

        {PURCHASES_OPEN && (
          <>
            <p className="paywall-note">
              {ON_ANDROID
                ? t("Abonelik Google Play hesabınız üzerinden ücretlendirilir. Dönem sonunda otomatik olarak yenilenir. Google Play → Profil → Ödemeler ve abonelikler → Abonelikler bölümünden istediğiniz zaman iptal edebilirsiniz.")
                : t("Abonelik Apple Kimliğiniz üzerinden ücretlendirilir. Dönem sonunda otomatik olarak yenilenir. Ayarlar → Apple Hesabı → Abonelikler bölümünden en az 24 saat önce iptal edebilirsiniz.")}
            </p>
            {ON_ANDROID && <p className="paywall-note">{t("Fiyatlar yıllık abonelik ücretidir.")}</p>}
            <button type="button" className="paywall-restore" disabled={busy} onClick={() => void restore()}>
              {t("Satın alımı geri yükle")}
            </button>
            {message && <p className="field-hint" role="status">{message}</p>}
            {pricesFailed && (
              <button type="button" className="paywall-restore" onClick={loadPrices}>
                {t("Tekrar dene")}
              </button>
            )}
          </>
        )}
        {PURCHASES_OPEN && shownPlan !== "free" && (
          <a className="paywall-link" href={MANAGE_URL} target="_blank" rel="noreferrer">
            {t("Aboneliği yönet veya iptal et")}
          </a>
        )}
        <div className="paywall-links">
          <button type="button" className="paywall-link" onClick={onPrivacy}>
            {t("Gizlilik politikası")}
          </button>
          <button type="button" className="paywall-link" onClick={onTerms}>
            {t("Kullanım koşulları")}
          </button>
        </div>
      </div>
    </div>
  );
}
