import { Capacitor } from "@capacitor/core";
import { NativePurchases, PURCHASE_TYPE, type Product } from "@capgo/native-purchases";
import { setCurrentPlan, setCurrentProduct, type Plan } from "./plan";
import { loadSession, verifyPurchase } from "./cloud";
import { t } from "./i18n";

/** App Store Connect'teki abonelik kimlikleri ve karşılık gelen paketler */
export const PRODUCT_PLAN: Record<string, Exclude<Plan, "free">> = {
  "com.mensar.hesabim.pro.yearly": "pro",
  "com.mensar.hesabim.proplus.yearly": "proplus",
  "com.mensar.hesabim.premium.yearly": "premium",
  "com.mensar.hesabim.premium.monthly.a": "premium",
  "com.mensar.hesabim.premium.yearly.a": "premium",
};

/** Premium paketin iOS seçenekleri (aylık ve yıllık); fiyatları App Store'dan gelir */
export const PREMIUM_OPTIONS = {
  monthly: "com.mensar.hesabim.premium.monthly.a",
  yearly: "com.mensar.hesabim.premium.yearly.a",
} as const;

/** Plan → ürün kimliği (ters eşleme) */
export const PLAN_PRODUCT: Record<Exclude<Plan, "free">, string> = {
  pro: "com.mensar.hesabim.pro.yearly",
  proplus: "com.mensar.hesabim.proplus.yearly",
  premium: "com.mensar.hesabim.premium.yearly",
};

/** Android'de Play Console'daki abonelik kimlikleri; her birinin tek temel planı "yearly" */
const ANDROID_PRODUCT: Record<Exclude<Plan, "free">, string> = {
  pro: "pro.yearly",
  proplus: "proplus.yearly",
  premium: "premium.yearly",
};

/** Play Console'daki yıllık temel plan kimliği (üç abonelikte de aynı) */
const ANDROID_BASE_PLAN = "yearly";
/** Premium aboneliğinin (premium.yearly) aylık temel planı */
const ANDROID_MONTHLY_PLAN = "monthly";

const isAndroid = () => Capacitor.getPlatform() === "android";

/** Mağaza ya da sunucu cevap vermezse beklemeyi keser: düğmeler kilitli kalmaz, kullanıcı tekrar deneyebilir */
function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Seçilen paketin bu platformdaki ürün kimliği */
export const planProduct = (plan: Exclude<Plan, "free">): string =>
  isAndroid() ? ANDROID_PRODUCT[plan] : PLAN_PRODUCT[plan];

/** Satın alma yalnızca yerel uygulamada çalışır; tarayıcıda her zaman kapalıdır */
export const purchasesAvailable = () => Capacitor.isNativePlatform();

/** Abonelik ürünlerini mağazadan getirir (fiyat ve açıklama dahil) */
export async function loadProducts(): Promise<Product[]> {
  if (!purchasesAvailable()) return [];
  // Mağaza 15 saniyede cevap vermezse "Fiyatlar alınamadı" ve "Tekrar dene" gösterilir
  const { products } = await withTimeout(
    NativePurchases.getProducts({
      productIdentifiers: isAndroid() ? Object.values(ANDROID_PRODUCT) : Object.keys(PRODUCT_PLAN),
      productType: PURCHASE_TYPE.SUBS,
    }),
    15000,
    "fiyat_zaman_asimi",
  );
  if (!isAndroid()) return products;
  // Android'de eklenti her temel plan için ayrı ürün döndürür: identifier = temel plan ("yearly" / "monthly"),
  // planIdentifier = abonelik kimliği. Fiyatlar iOS'taki kimliklerle eşlenir: Premium'un yıllık ve aylık planı
  // PREMIUM_OPTIONS anahtarlarıyla, diğer paketler abonelik kimliğiyle.
  return products.flatMap((p) => {
    const sub = (p as Product & { planIdentifier?: string }).planIdentifier;
    if (!sub) return [p];
    if (sub === ANDROID_PRODUCT.premium) {
      if (p.identifier === ANDROID_MONTHLY_PLAN) return [{ ...p, identifier: PREMIUM_OPTIONS.monthly }];
      if (p.identifier === ANDROID_BASE_PLAN) return [{ ...p, identifier: PREMIUM_OPTIONS.yearly }, { ...p, identifier: sub }];
      return [];
    }
    return p.identifier === ANDROID_BASE_PLAN ? [{ ...p, identifier: sub }] : [];
  });
}

/**
 * Sınır penceresindeki teklif için fiyatlar: uygulama açıkken bir kez istenir ve bellekte tutulur (pencere her
 * açıldığında mağazaya tekrar sorulmaz). İstek başarısız olursa ya da boş dönerse bir sonraki çağrıda yeniden denenir.
 */
let cachedProducts: Promise<Product[]> | null = null;
export function loadProductsCached(): Promise<Product[]> {
  if (!cachedProducts) {
    const request = loadProducts().then((products) => {
      if (products.length === 0) throw new Error("bos");
      return products;
    });
    cachedProducts = request;
    request.catch(() => {
      if (cachedProducts === request) cachedProducts = null;
    });
  }
  return cachedProducts;
}

/** Seçilen paketi satın alır; Apple'dan gelen işlem sunucuda doğrulanır, plan ancak onaydan sonra açılır */
export async function buyPlan(plan: Exclude<Plan, "free">, productId?: string): Promise<void> {
  // Ödeme alınmadan önce giriş kontrol edilir; paket hesaba bağlanacağı için giriş şarttır
  const session = loadSession();
  if (!session) throw new Error(t("Paket almak için önce hesabınıza giriş yapın"));
  // Abonelik bu hesaba bağlanır (appAccountToken); başka bir hesap işlem numarasıyla aboneliği alamaz
  const plugin = NativePurchases as unknown as {
    purchaseProduct(options: {
      productIdentifier: string;
      planIdentifier?: string;
      productType: PURCHASE_TYPE;
      appAccountToken?: string;
    }): Promise<{ transactionId: string }>;
  };
  const tx = await plugin
    .purchaseProduct(
      isAndroid()
        ? // Android: planIdentifier = abonelik (pro.yearly), productIdentifier = temel plan (yearly).
          // Hesap kimliği Google'a obfuscatedAccountId olarak gider; sunucu satın almanın hangi hesaba ait olduğunu görür.
          {
            productIdentifier: plan === "premium" && productId === PREMIUM_OPTIONS.monthly ? ANDROID_MONTHLY_PLAN : ANDROID_BASE_PLAN,
            planIdentifier: ANDROID_PRODUCT[plan],
            productType: PURCHASE_TYPE.SUBS,
            appAccountToken: session.userId,
          }
        : { productIdentifier: productId ?? PLAN_PRODUCT[plan], productType: PURCHASE_TYPE.SUBS, appAccountToken: session.userId },
    )
    .catch((e: unknown) => {
      // Onay bekleyen satın alma, onaylanınca açılışta ya da uygulamaya dönüldüğünde hesaba bağlanır
      if (/pending/i.test(e instanceof Error ? e.message : String(e))) throw new Error(PENDING_MESSAGE());
      throw e;
    });
  const id = String(tx.transactionId);
  // Sunucuya ulaşılamazsa satın alma kaybolmasın: işlem, doğrulanana kadar cihazda bekletilir
  savePendingTransaction(id);
  const confirmed = await confirmWithServer(id);
  if (confirmed === "free")
    throw new Error(
      isAndroid() ? t("Google Play bu hesap için aktif abonelik göstermedi") : t("Apple bu hesap için aktif abonelik göstermedi"),
    );
  // Menüde "Premium Aylık / Premium Yıllık" yazabilmek için alınan ürün saklanır
  setCurrentProduct(isAndroid() && !productId ? ANDROID_PRODUCT[plan] : (productId ?? PLAN_PRODUCT[plan]));
}

type DeviceEntitlement = { transactionId: string; productIdentifier: string; appAccountToken?: string };

/** Telefondaki Apple hesabının şu an geçerli abonelikleri (Transaction.currentEntitlements) */
async function deviceEntitlements(): Promise<DeviceEntitlement[]> {
  // Android: Google Play'deki aktif abonelik satın almaları (purchaseToken). Ürün kimliği iOS karşılığına çevrilir.
  if (isAndroid()) {
    try {
      const plugin = NativePurchases as unknown as {
        getSubscriptionPurchases(): Promise<{ purchases: { transactionId: string; productIdentifier: string; appAccountToken?: string }[] }>;
      };
      const { purchases } = await plugin.getSubscriptionPurchases();
      return (purchases ?? []).flatMap((p) => {
        const entry = (Object.entries(ANDROID_PRODUCT) as [Exclude<Plan, "free">, string][]).find(([, id]) => id === p.productIdentifier);
        return entry ? [{ transactionId: p.transactionId, productIdentifier: PLAN_PRODUCT[entry[0]], appAccountToken: p.appAccountToken }] : [];
      });
    } catch {
      return [];
    }
  }
  try {
    const plugin = NativePurchases as unknown as {
      getCurrentEntitlements(): Promise<{ entitlements: DeviceEntitlement[] }>;
    };
    const { entitlements } = await plugin.getCurrentEntitlements();
    return (entitlements ?? []).filter((e) => PRODUCT_PLAN[e.productIdentifier]);
  } catch {
    return [];
  }
}

/**
 * Telefondaki Apple hesabının şu an geçerli aboneliği (en üst paket). Hesabın sunucudaki kaydı eski ya da
 * başka bir Apple hesabına ait olabilir; geri yüklemede ve "zaten abonesiniz" durumunda asıl kaynak budur.
 * (Metot, scripts/patch-native-purchases.cjs ile eklentiye eklenir.)
 */
async function deviceTransactionId(onlyAccount?: string): Promise<string | undefined> {
  const RANK: Record<string, number> = { pro: 1, proplus: 2, premium: 3 };
  let best: { id: string; rank: number } | undefined;
  for (const e of await deviceEntitlements()) {
    // onlyAccount: yalnızca bu hesapla satın alınmış abonelik (başka hesabın aboneliği kendiliğinden alınmaz)
    if (onlyAccount && (e.appAccountToken ?? "").toLowerCase() !== onlyAccount.toLowerCase()) continue;
    const rank = RANK[PRODUCT_PLAN[e.productIdentifier]];
    if (!best || rank > best.rank) best = { id: String(e.transactionId), rank };
  }
  return best?.id;
}

/** Bu paket telefondaki Apple hesabında zaten etkin mi? (Apple'ın "Bu öğeye abonesiniz" penceresi) */
export async function ownsOnDevice(plan: Exclude<Plan, "free">): Promise<boolean> {
  return (await deviceEntitlements()).some((e) => PRODUCT_PLAN[e.productIdentifier] === plan);
}

/** Aile onayı ya da banka onayı bekleyen satın alma için gösterilen mesaj */
export const PENDING_MESSAGE = () => t("Satın alma onay bekliyor. Onaylandığında paketiniz otomatik açılır.");

/** Abonelik başka bir Hesabım hesabına bağlıysa gösterilen mesaj */
const OTHER_ACCOUNT = () =>
  isAndroid()
    ? t("Bu Google Play aboneliği başka bir Hesabım hesabında kullanılıyor.")
    : t("Bu Apple aboneliği başka bir Hesabım hesabında kullanılıyor.");

const PENDING_KEY = "hesabim:pending-transaction";

/** Henüz sunucuda doğrulanamamış son satın alma (yalnızca aynı hesap için geçerli) */
function pendingTransaction(): string | undefined {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const saved = raw ? (JSON.parse(raw) as { id?: string; userId?: string }) : null;
    return saved?.id && saved.userId === loadSession()?.userId ? saved.id : undefined;
  } catch {
    return undefined;
  }
}

function savePendingTransaction(id: string | null) {
  try {
    const userId = loadSession()?.userId;
    if (id && userId) localStorage.setItem(PENDING_KEY, JSON.stringify({ id, userId }));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* depolama erişilemiyorsa geri yükleme sunucudaki kayıtla yapılır */
  }
}

/**
 * Sunucuda doğrulanan planı kaydeder. transactionId yoksa sunucu hesabın kayıtlı işlemini kullanır.
 * Aktif abonelik ya da kayıtlı işlem yoksa plan ücretsizdir; diğer hatalarda sebep yazılır.
 */
async function confirmWithServer(transactionId?: string): Promise<Plan> {
  const session = loadSession();
  if (!session) throw new Error(t("Satın alma için giriş yapmanız gerekiyor"));
  // Sunucu 30 saniyede cevap vermezse satın alma telefonda saklı kalır; açılışta ya da "geri yükle" ile tekrar doğrulanır
  let result: Awaited<ReturnType<typeof verifyPurchase>>;
  try {
    result = await withTimeout(verifyPurchase(session, transactionId ?? pendingTransaction()), 30000, "zaman_asimi");
  } catch (e) {
    const code = e instanceof Error && e.message === "zaman_asimi" ? "zaman_asimi" : "baglanti";
    throw new Error(t('Satın alma şu an doğrulanamadı ({e}). Biraz sonra "Satın alımı geri yükle" ile tekrar deneyin.', { e: code }));
  }
  if (result === "expired") throw new Error(t("Oturumunuzun süresi doldu, yeniden giriş yapın"));
  if ("error" in result) {
    if (result.error.startsWith("aktif_abonelik_yok") || result.error.startsWith("islem_yok")) {
      savePendingTransaction(null);
      saveEntitledPlan("free");
      return "free";
    }
    if (result.error.startsWith("baska_hesapta")) {
      savePendingTransaction(null);
      throw new Error(OTHER_ACCOUNT());
    }
    // Hata kodu destek için gösterilir; satın alma telefonda saklı kalır ve sonra tekrar denenebilir
    throw new Error(t('Satın alma şu an doğrulanamadı ({e}). Biraz sonra "Satın alımı geri yükle" ile tekrar deneyin.', { e: result.error }));
  }
  savePendingTransaction(null);
  const plan = result.plan as Plan;
  saveEntitledPlan(plan);
  return plan;
}

/**
 * Şifre istemeden hesabın aboneliğini sunucuda Apple'a tekrar sordurur (kayıtlı işlem üzerinden).
 * "Zaten abonesiniz" durumunda ve paketler sayfası açılınca kullanılır; bilinmiyorsa null döner.
 */
export async function refreshPlan(fromDevice = false): Promise<Plan | null> {
  if (!purchasesAvailable() || !loadSession()) return null;
  try {
    // fromDevice: kullanıcı satın almayı denediyse telefondaki geçerli abonelik bu hesaba bağlanır
    return await confirmWithServer(fromDevice ? await deviceTransactionId() : undefined);
  } catch (e) {
    // Abonelik başka bir hesaba aitse kullanıcı bunu görmeli; diğer hatalar sessizce geçilir
    if (fromDevice && e instanceof Error && e.message === OTHER_ACCOUNT()) throw e;
    return null;
  }
}

/**
 * Açılışta ve uygulamaya dönüldüğünde, sunucuda ücretsiz görünen hesap için: doğrulanamamış son satın alma
 * ya da bu hesapla satın alınıp sonradan onaylanan abonelik sessizce sunucuya bildirilir. Plan ya da null döner.
 */
export async function claimFromDevice(): Promise<Plan | null> {
  const session = loadSession();
  if (!purchasesAvailable() || !session) return null;
  const id = pendingTransaction() ?? (await deviceTransactionId(session.userId));
  if (!id) return null;
  try {
    return await confirmWithServer(id);
  } catch {
    return null;
  }
}

/**
 * Geri yükleme: Apple ile eşitlenir, sonra telefondaki geçerli abonelik (yoksa hesabın kayıtlı işlemi)
 * sunucuda Apple'a sorulur ve bu hesaba bağlanır.
 */
export async function restorePlan(): Promise<Plan> {
  if (!purchasesAvailable()) return "free";
  try {
    await NativePurchases.restorePurchases();
  } catch {
    // Apple ile eşitleme başarısız olsa da (ör. "Unable to Complete Request") abonelik sunucuda Apple'a sorulabilir
  }
  // Önce telefondaki geçerli abonelik, o yoksa hesabın kayıtlı işlemi Apple'a sorulur
  return await confirmWithServer(await deviceTransactionId());
}

/** Doğrulanan planı uygular ve hesaba bağlı olarak cihazda saklar */
function saveEntitledPlan(plan: Plan) {
  setCurrentPlan(plan);
  if (plan === "free") setCurrentProduct(null);
  try {
    const userId = loadSession()?.userId;
    if (plan === "free" || !userId) localStorage.removeItem("hesabim:plan");
    else localStorage.setItem("hesabim:plan", JSON.stringify({ plan, userId }));
  } catch {
    /* depolama erişilemiyorsa bir sonraki açılışta geri yüklemek gerekir */
  }
}
