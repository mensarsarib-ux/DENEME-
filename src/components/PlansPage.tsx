import { Fragment, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { CURRENT_PLAN, PLAN_NAME, planName, switchLabel, type Plan } from "../lib/plan";
import { buyPlan, loadProducts, ownsOnDevice, PENDING_MESSAGE, PREMIUM_OPTIONS, planProduct, purchasesAvailable, refreshPlan, restorePlan } from "../lib/purchases";
import { haptic } from "../lib/haptics";
import { locale, t, getLanguage } from "../lib/i18n";
import { SUPPORT_ICON } from "../lib/menu";
import PageHeader from "./PageHeader";
import { trackEvent } from "../lib/tapTrack";
import { loadSession } from "../lib/cloud";
import { clearPurchaseStarted, logPurchase, markPurchaseStarted } from "../lib/purchaseLog";
import WhySheet, { type WhyReason } from "./WhySheet";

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
    // Yalnızca mağaza fiyatı gelmezse Türkçede gösterilir (App Store'daki yıllık Premium fiyatı)
    price: 1999.99,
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
    badge: "EN ÇOK TERCİH EDİLEN",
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


/**
 * Ödeme (Apple abonelikleri) açılana kadar false. İlk sürümde yalnızca ücretsiz paket gösterilir;
 * ürünler App Store Connect'te hazır olunca true yapılıp satın alma bağlanır.
 */
const PURCHASES_OPEN = purchasesAvailable();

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

/** Ücretsiz paketin fiyatı: mağazanın para birimi biliniyorsa onunla ("$0", "0 €"); bilinmiyorsa Türkçede "₺0", diğer dillerde yalnızca "0" */
const freePrice = (currency?: string) => {
  if (!currency) return getLanguage() === "tr" ? "₺0" : "0";
  try {
    return new Intl.NumberFormat(locale(), { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(0);
  } catch {
    return "0";
  }
};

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

/** Satın alma sonucu kaydı için hata metni: kısa, tek satır, rakam dizileri (işlem numarası vb.) çıkarılmış */
function errText(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw.replace(/\s+/g, " ").replace(/\d{4,}/g, "#").trim().slice(0, 40);
}

/** "Neden vazgeçtiniz?" sorusu her hesaba bu telefonda yalnızca bir kez sorulur */
const WHY_KEY = "hesabim:neden-soruldu";
function whyAlreadyAsked(): boolean {
  try {
    return localStorage.getItem(`${WHY_KEY}:${loadSession()?.userId ?? "-"}`) === "1";
  } catch {
    // Kayıt okunamıyorsa soru hiç gösterilmez (her seferinde sorup rahatsız etmemek için)
    return true;
  }
}
function markWhyAsked() {
  try {
    localStorage.setItem(`${WHY_KEY}:${loadSession()?.userId ?? "-"}`, "1");
  } catch {
    // önemli değil
  }
}

/** Satın alma hatasının türü (kayıt için): vazgeçme, onay bekleme, giriş yok, Apple/Google aktif abonelik göstermedi ya da hata */
function purchaseOutcome(reason: string): string {
  if (/cancel/i.test(reason)) return "vazgecti";
  if (reason === PENDING_MESSAGE()) return "beklemede";
  if (reason === t("Paket almak için önce hesabınıza giriş yapın")) return "giris_yok";
  if (reason === t("Apple bu hesap için aktif abonelik göstermedi") || reason === t("Google Play bu hesap için aktif abonelik göstermedi"))
    return "sunucu_aktif_yok";
  return "hata";
}

/** Paketler sayfası: üstte görsel, altta paket kartları, abonelik bilgisi ve geri yükleme */
export default function PlansPage({
  onBack,
  onPrivacy,
  onTerms,
  reason,
  autoBuy,
}: {
  onBack: () => void;
  onPrivacy: () => void;
  onTerms: () => void;
  /** Sınır uyarısından gelindiyse hangi sınırın dolduğunu anlatan metin */
  reason?: string | null;
  /** Sınır penceresinde Premium seçeneğine basıldıysa: fiyatlar gelince o seçenekle satın alma bir kez kendiliğinden başlar */
  autoBuy?: "yearly" | "monthly" | null;
}) {
  // App Store'dan gelen fiyatlar (yalnızca yerel uygulamada); satın alma sürüyorsa düğmeler kilitlenir
  const [storePrices, setStorePrices] = useState<Record<string, string>>({});
  // Sayısal fiyatlar: "ayda şu kadar" ve tasarruf oranı hesabı için (para birimi App Store'dan)
  const [storeAmounts, setStoreAmounts] = useState<Record<string, { price: number; currency: string }>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Ödeme penceresinde vazgeçildiyse "Neden vazgeçtiniz?" sorusu (hangi ürün için sorulduğu)
  const [whyFor, setWhyFor] = useState<string | null>(null);
  // Sonuç mesajı satın alma düğmelerinin hemen altında çıkar ve görünür alana kaydırılır (gözden kaçmasın)
  const messageRef = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [message]);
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
  // Sınır penceresinden gelen satın alma yalnızca bir kez ve yalnızca ilk fiyat isteği başarılıysa başlar
  const autoBuyUsed = useRef(false);
  function loadPrices() {
    setPricesFailed(false);
    loadProducts()
      .then((products) => {
        if (products.length === 0) throw new Error("bos");
        trackEvent("satin_alma", `fiyat_geldi:${products.length}`);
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
      .catch((e: unknown) => {
        trackEvent("satin_alma", `fiyat_yok:${errText(e)}`);
        autoBuyUsed.current = true;
        setPricesFailed(true);
        setMessage(t("Fiyatlar alınamadı; bağlantınızı kontrol edin."));
      });
  }

  // Sınır penceresinde seçilen Premium seçeneği: fiyat gelince Apple / Google ödeme penceresi doğrudan açılır
  useEffect(() => {
    if (!autoBuy || autoBuyUsed.current || !PURCHASES_OPEN || shownPlan !== "free") return;
    const productId = PREMIUM_OPTIONS[autoBuy];
    if (!storePrices[productId]) return;
    autoBuyUsed.current = true;
    void purchase("premium", productId, "sinir_penceresi");
    // purchase her çizimde yeniden tanımlanır; yalnızca fiyat ya da paket değişince bakılır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoBuy, storePrices, shownPlan]);

  async function purchase(plan: Exclude<Plan, "free">, productId?: string, source?: string) {
    if (busy) return;
    haptic("medium");
    setBusy(true);
    setMessage(null);
    const which = productId === PREMIUM_OPTIONS.monthly ? "aylik" : productId === PREMIUM_OPTIONS.yearly ? "yillik" : plan;
    const product = productId ?? planProduct(plan);
    trackEvent("satin_alma", `basla:${which}`);
    // Kaynak (ör. sınır penceresi) yalnızca başlangıç kaydına yazılır; diğer kayıtlarda bu alan hata metnidir
    logPurchase("basla", { product, ...(source ? { detail: source } : {}) });
    markPurchaseStarted(product, which);
    try {
      await buyPlan(plan, productId);
      trackEvent("satin_alma", `basarili:${which}`);
      logPurchase("basarili", { product });
      showPlan(CURRENT_PLAN);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      trackEvent("satin_alma", `${purchaseOutcome(reason)}:${which}:${errText(e)}`);
      logPurchase(purchaseOutcome(reason), { product, detail: errText(e) });
      if (/cancel/i.test(reason)) {
        // Vazgeçme ya da Apple'ın "Bu öğeye abonesiniz" penceresi: paket sunucuda tekrar kontrol edilir.
        // "Başka hesapta" uyarısı yalnızca bu paket telefonda zaten etkinse gösterilir (düz vazgeçmede değil).
        const owned = await ownsOnDevice(plan);
        let nowPlan: Plan | null = null;
        try {
          nowPlan = await refreshPlan(true);
          showPlan(nowPlan);
        } catch (err) {
          if (owned) setMessage(err instanceof Error ? err.message : String(err));
        }
        // Gerçekten vazgeçtiyse (paket telefonda ya da hesapta etkin değilse) bir kez nedeni sorulur
        if (!owned && (nowPlan === null || nowPlan === "free") && !whyAlreadyAsked()) {
          markWhyAsked();
          setWhyFor(product);
        }
      } else if (reason === PENDING_MESSAGE()) {
        setMessage(reason);
      } else {
        setMessage(`${t("Satın alma tamamlanamadı.")} ${reason}`);
      }
    } finally {
      // Sonuç (başarı, vazgeçme ya da hata) kaydedildi: yarım kalan deneme işareti silinir
      clearPurchaseStarted();
      setBusy(false);
    }
  }

  /** "Neden vazgeçtiniz?" cevabı: hesaba bağlı kaydedilir; yazılan not anonim dokunma kaydına gönderilmez */
  function answerWhy(reason: WhyReason, note?: string) {
    trackEvent("satin_alma", `neden:${reason}`);
    logPurchase("neden", { product: whyFor ?? undefined, reason, ...(note ? { note } : {}) });
    setWhyFor(null);
    setMessage(t("Teşekkürler, notunuzu aldık."));
  }
  function closeWhy() {
    trackEvent("satin_alma", "neden:kapatti");
    logPurchase("neden", { product: whyFor ?? undefined, reason: "kapatti" });
    setWhyFor(null);
  }

  async function restore() {
    if (busy) return;
    haptic("light");
    setBusy(true);
    setMessage(null);
    try {
      const plan = await restorePlan();
      trackEvent("satin_alma", `geri_yukle:${plan}`);
      if (plan === "free") setMessage(t("Geri yüklenecek aktif abonelik bulunamadı."));
      else {
        showPlan(plan);
        setMessage(t("{p} paketiniz geri yüklendi.", { p: t(planName(plan)) }));
      }
    } catch (e) {
      trackEvent("satin_alma", `geri_yukle_hata:${errText(e)}`);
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
  const showMonthly = PURCHASES_OPEN && shownPlan !== "premium";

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
          <p className="paywall-lead">{t("Sınırsız işletme, sekme ve kayıt için Premium'a geçin.")}</p>
        </div>

        {/* Yalnızca mevcut paket ve Premium gösterilir; Pro ve Pro Plus aboneleri kendi paketlerini görmeye devam eder */}
        {PLANS.filter((p) => (p.id === shownPlan || p.id === "premium") && (PURCHASES_OPEN || p.id === "free")).map((p) => {
          const current = p.id === shownPlan;
          // Premium iki seçenekle satılır (aylık ve yıllık); Android'de ikisi aynı Play aboneliğinin temel planlarıdır
          const twoOptions = p.id === "premium" && !current && PURCHASES_OPEN;
          const cardPriceId = p.id === "premium" ? PREMIUM_OPTIONS.yearly : p.id === "free" ? "" : planProduct(p.id as Exclude<Plan, "free">);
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
                  {/* Fiyat App Store'dan geldiyse o gösterilir (ülkeye göre para birimi doğru olur). Gelmediyse TL fiyatı
                      yalnızca Türkçede yazılır; başka dilde mağaza başka para birimi kullanabileceği için yanlış tutar gösterilmez. */}
                  {(cardPriceId && storePrices[cardPriceId]) ||
                    (p.price === 0 ? freePrice(Object.values(storeAmounts)[0]?.currency) : getLanguage() === "tr" ? price(p.price) : "…")}
                  <small>{p.price === 0 ? t("sonsuza kadar") : t("yıllık")}</small>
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
                <>
                  <button
                    type="button"
                    className="paywall-btn"
                    disabled={busy || !storePrices[PREMIUM_OPTIONS.yearly]}
                    onClick={() => void purchase("premium", PREMIUM_OPTIONS.yearly)}
                  >
                    {storePrices[PREMIUM_OPTIONS.yearly] ? switchLabel(t(PLAN_NAME.premium)) : t("Fiyat bekleniyor…")}
                  </button>
                  {/* Karar anında güvence: iptal (yenilemeyi kapatma) her zaman mümkün; iade vaadi yoktur */}
                  <p className="paywall-assure">
                    {t("Yenilemeyi istediğiniz zaman kapatabilirsiniz; ödediğiniz dönemin sonuna kadar Premium devam eder.")}
                  </p>
                </>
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

        {PURCHASES_OPEN && message && (
          <p ref={messageRef} className="field-hint paywall-message" role="status">
            {message}
          </p>
        )}
        {PURCHASES_OPEN && pricesFailed && (
          <button type="button" className="paywall-restore" onClick={loadPrices}>
            {t("Tekrar dene")}
          </button>
        )}
        {PURCHASES_OPEN && (
          <>
            <p className="paywall-note">
              {ON_ANDROID
                ? t("Abonelik Google Play hesabınız üzerinden ücretlendirilir. Dönem sonunda otomatik olarak yenilenir. Google Play → Profil → Ödemeler ve abonelikler → Abonelikler bölümünden istediğiniz zaman iptal edebilirsiniz.")
                : t("Abonelik Apple Kimliğiniz üzerinden ücretlendirilir. Dönem sonunda otomatik olarak yenilenir. Ayarlar → Apple Hesabı → Abonelikler bölümünden en az 24 saat önce iptal edebilirsiniz.")}
            </p>
            <button type="button" className="paywall-restore" disabled={busy} onClick={() => void restore()}>
              {t("Satın alımı geri yükle")}
            </button>
          </>
        )}
        {PURCHASES_OPEN && shownPlan !== "free" && (
          <a className="paywall-link" href={MANAGE_URL} target="_blank" rel="noreferrer">
            {t("Aboneliği yönet veya iptal et")}
          </a>
        )}
        {whyFor && <WhySheet onAnswer={answerWhy} onClose={closeWhy} />}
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
