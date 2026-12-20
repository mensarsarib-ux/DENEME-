import { Capacitor } from "@capacitor/core";
import { loadSession, logPurchaseEvent, type PurchaseEventRow } from "./cloud";
import { trackEvent } from "./tapTrack";
import { appVersion } from "./version";

/** Satın alma kaydı: hesaba bağlı (purchase_events); platform ve sürüm eklenir, hata sessizce atlanır */
export function logPurchase(event: string, extra: Omit<Partial<PurchaseEventRow>, "event" | "platform" | "app_version"> = {}) {
  void logPurchaseEvent({ event, platform: Capacitor.getPlatform(), app_version: appVersion(), ...extra });
}

/**
 * Sonucu kaydedilemeyen satın alma denemeleri: Apple/Google ödeme penceresi açıkken uygulama kapanırsa ya da
 * sonuç hiç dönmezse ne olduğu bilinmiyordu. Deneme başlarken telefona bir işaret yazılır, sonuç gelince silinir;
 * işaret bir sonraki açılışta hâlâ duruyorsa "sonuc_yok" olarak bir kez kaydedilir.
 */
const STARTED_KEY = "hesabim:satin-alma-basladi";

export function markPurchaseStarted(product: string, which: string) {
  try {
    localStorage.setItem(STARTED_KEY, JSON.stringify({ product, which, at: Date.now(), userId: loadSession()?.userId ?? null }));
  } catch {
    // Depolama yoksa yalnızca bu ölçüm atlanır
  }
}

export function clearPurchaseStarted() {
  try {
    localStorage.removeItem(STARTED_KEY);
  } catch {
    // önemli değil
  }
}

type StartedPurchase = { product?: string; which?: string; at?: number; userId?: string | null };

function readStarted(): StartedPurchase | null {
  try {
    const raw = localStorage.getItem(STARTED_KEY);
    if (!raw) return null;
    localStorage.removeItem(STARTED_KEY);
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as StartedPurchase) : null;
  } catch {
    return null;
  }
}

/** Uygulama açılışında bir kez: önceki açılışta yarım kalan satın alma denemesi varsa kaydeder */
export function reportUnfinishedPurchase() {
  const saved = readStarted();
  if (!saved) return;
  const minutes = typeof saved.at === "number" ? Math.max(0, Math.round((Date.now() - saved.at) / 60000)) : -1;
  trackEvent("satin_alma", `sonuc_yok:${saved.which ?? "-"}`);
  // Hesaba bağlı kayıt yalnızca deneme aynı hesapla yapıldıysa yazılır
  if (saved.userId && saved.userId === loadSession()?.userId) {
    logPurchase("sonuc_yok", { product: saved.product, detail: minutes >= 0 ? `${minutes} dk sonra açıldı` : undefined });
  }
}
