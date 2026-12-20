/**
 * Hesap planı. Apple aboneliği sunucuda doğrulanır ve hesabın kaydında tutulur
 * (verify-purchase fonksiyonu, entitlements tablosu); cihaz yalnızca son bilinen planı saklar.
 */
import { getLanguage, t } from "./i18n";

export type Plan = "free" | "pro" | "proplus" | "premium";

/** Satın alımdan ya da geri yüklemeden gelen, cihazda saklanan plan */
function storedPlan(): Plan | null {
  try {
    const raw = localStorage.getItem("hesabim:plan");
    if (!raw) return null;
    const saved = JSON.parse(raw) as { plan?: string; userId?: string };
    // Plan yalnızca kendi hesabına aittir; başka hesapta (ya da çıkıştan sonra) geçerli değildir
    const auth = JSON.parse(localStorage.getItem("hesabim:auth") ?? "null") as { userId?: string } | null;
    if (!auth?.userId || saved.userId !== auth.userId) return null;
    const p = saved.plan;
    return p === "free" || p === "pro" || p === "proplus" || p === "premium" ? p : null;
  } catch {
    return null;
  }
}

export let CURRENT_PLAN: Plan = storedPlan() ?? "free";

/** Satın alma ya da geri yüklemeden sonra paketi uygulamayı yeniden başlatmadan değiştirir */
export function setCurrentPlan(plan: Plan): void {
  if (plan === CURRENT_PLAN) return;
  CURRENT_PLAN = plan;
  listeners.forEach((fn) => fn());
}

const listeners = new Set<() => void>();

/** Paket değişince ekranların yeniden çizilmesi için; aboneliği bırakan fonksiyon döner */
export function onPlanChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Dolabilecek sınır türleri (uyarı penceresi ve paketler sayfasının üstündeki neden) */
export type LimitKind = "businesses" | "tabs" | "items" | "team";

/** Plan sınırları. Infinity = sınırsız. */
export const LIMITS: Record<
  Plan,
  {
    /** Açılabilir işletme sayısı */
    businesses: number;
    /** Sekme sayısı (Müşteriler ve Tedarikçiler dahil) */
    tabs: number;
    /** Her sekmedeki (ve Müşteriler/Tedarikçiler listesindeki) kayıt sayısı */
    itemsPerTab: number;
    /** Ekip sayısı, yönetici dahil. 0 = ekip kapalı */
    team: number;
  }
> = {
  free: { businesses: 1, tabs: 4, itemsPerTab: 10, team: 0 },
  pro: { businesses: 3, tabs: 8, itemsPerTab: 20, team: 3 },
  proplus: { businesses: 6, tabs: 10, itemsPerTab: 40, team: 5 },
  premium: { businesses: Infinity, tabs: Infinity, itemsPerTab: Infinity, team: Infinity },
};

export const PLAN_NAME: Record<Plan, string> = {
  free: "Ücretsiz",
  pro: "Pro",
  proplus: "Pro Plus",
  premium: "Premium",
};

/** Oturumdaki hesabın kimliği (cihazda saklanan bilgiler yalnızca bu hesaba aittir) */
function authUserId(): string | null {
  try {
    return (JSON.parse(localStorage.getItem("hesabim:auth") ?? "null") as { userId?: string } | null)?.userId ?? null;
  } catch {
    return null;
  }
}

const PRODUCT_KEY = "hesabim:plan-product";

/** Ücretli paketin mağaza ürünü (aylık mı yıllık mı); yalnızca kendi hesabı için geçerlidir */
function storedProduct(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(PRODUCT_KEY) ?? "null") as { product?: string; userId?: string } | null;
    return saved?.product && saved.userId === authUserId() ? saved.product : null;
  } catch {
    return null;
  }
}

export let CURRENT_PRODUCT: string | null = storedProduct();

/** Satın alınan ya da sunucudan okunan ürünü uygular ve cihazda saklar (ücretsizde null) */
export function setCurrentProduct(product: string | null): void {
  if (product !== CURRENT_PRODUCT) {
    CURRENT_PRODUCT = product;
    listeners.forEach((fn) => fn());
  }
  try {
    const userId = authUserId();
    if (product && userId) localStorage.setItem(PRODUCT_KEY, JSON.stringify({ product, userId }));
    else localStorage.removeItem(PRODUCT_KEY);
  } catch {
    /* depolama erişilemiyorsa bir sonraki açılışta sunucudan okunur */
  }
}

/**
 * Ekranda gösterilen paket adı (çevrilmemiş, t() ile kullanılır). Premium aylık ya da yıllık olarak ayrılır;
 * ürün bilinmiyorsa (eski yıllık Premium) yıllık sayılır. Pro ve Pro Plus aboneleri kendi adlarını görür.
 */
export function planName(plan: Plan = CURRENT_PLAN, product: string | null = CURRENT_PRODUCT): string {
  if (plan === "premium") return product && /monthly/.test(product) ? "Premium Aylık" : "Premium Yıllık";
  return PLAN_NAME[plan];
}

/**
 * "… geç" düğmesi. Türkçede yönelme eki adın son ünlüsüne göre değişir (Pro'ya, Premium'a);
 * diğer dillerde çeviri kullanılır.
 */
export function switchLabel(name: string): string {
  if (getLanguage() !== "tr") return t("{p}'ya geç", { p: name });
  const vowels = name.toLowerCase().match(/[aeıioöuü]/g) ?? ["a"];
  const back = "aıou".includes(vowels[vowels.length - 1]);
  const endsWithVowel = /[aeıioöuü]$/i.test(name);
  return `${name}'${endsWithVowel ? "y" : ""}${back ? "a" : "e"} geç`;
}

/** Ekip özelliği açık mı? */
export function canUseTeam(plan: Plan = CURRENT_PLAN): boolean {
  return LIMITS[plan].team > 0;
}

/** Yeni işletme eklenebilir mi? (mevcut işletme sayısına göre) */
export function canAddBusiness(count: number, plan: Plan = CURRENT_PLAN): boolean {
  return count < LIMITS[plan].businesses;
}

/** Yeni sekme eklenebilir mi? (mevcut sekme sayısına göre) */
export function canAddTab(count: number, plan: Plan = CURRENT_PLAN): boolean {
  return count < LIMITS[plan].tabs;
}

/** Bir sekmeye/listeye yeni kayıt eklenebilir mi? (o listedeki kayıt sayısına göre) */
export function canAddItem(count: number, plan: Plan = CURRENT_PLAN): boolean {
  return count < LIMITS[plan].itemsPerTab;
}

/** Ekibe yeni üye eklenebilir mi? Yönetici de sayılır, bu yüzden üye sayısı en fazla team-1 olabilir. */
export function canAddTeamMember(memberCount: number, plan: Plan = CURRENT_PLAN): boolean {
  return memberCount < LIMITS[plan].team - 1;
}
