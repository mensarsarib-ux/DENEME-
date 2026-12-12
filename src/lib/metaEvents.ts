import { Capacitor } from "@capacitor/core";

/**
 * Meta (Facebook) uygulama olayları. Reklamların yalnızca yükleme değil, gerçekten kullanan kişileri getirip
 * getirmediğini ölçmek için dört adım bildirilir. Yalnızca olayın adı gönderilir; müşteri adı, tutar, telefon
 * gibi hiçbir veri gönderilmez.
 *
 * Yalnızca iOS uygulamasında çalışır (ios/App/App/AppDelegate.swift içindeki "metaEvents" köprüsü). Android'de,
 * tarayıcıda ve köprü yokken sessizce atlanır; uygulamanın akışını hiçbir durumda etkilemez.
 * Satın almalar burada bildirilmez: Meta SDK'sı abonelikleri kendiliğinden bildirir (Subscribe olayı).
 *
 * Her olay bir kurulumda yalnızca bir kez gönderilir.
 */
export const META_EVENT = {
  /** Yeni hesap açıldı */
  registered: "fb_mobile_complete_registration",
  /** İlk müşteri rehberi sonuna kadar tamamlandı (atlanmadı) */
  guideDone: "fb_mobile_tutorial_completion",
  /** Yeni hesap üç kayda ulaştı: uygulamayı gerçekten kullanmaya başladı */
  active: "fb_mobile_level_achieved",
  /** Paket sınırına ulaştı: Premium'a en yakın kullanıcı */
  limit: "fb_mobile_achievement_unlocked",
} as const;

type MetaEventName = (typeof META_EVENT)[keyof typeof META_EVENT];

/** Bu kurulumda yeni hesap açıldı mı? ("üç kayıt" olayı yalnızca yeni hesaplar için anlamlıdır) */
const NEW_ACCOUNT_KEY = "hesabim:meta:yeni";

type Handler = { postMessage: (body: unknown) => void };

function handler(): Handler | null {
  try {
    if (Capacitor.getPlatform() !== "ios") return null;
    const w = window as unknown as { webkit?: { messageHandlers?: Record<string, Handler | undefined> } };
    return w.webkit?.messageHandlers?.metaEvents ?? null;
  } catch {
    return null;
  }
}

/** Olayı bir kez gönderir. Köprü hazır değilse işaretlenmez; sonraki fırsatta yeniden denenir. */
function sendOnce(name: MetaEventName) {
  try {
    const key = `hesabim:meta:${name}`;
    if (localStorage.getItem(key)) return;
    const h = handler();
    if (!h) return;
    h.postMessage({ name });
    localStorage.setItem(key, "1");
  } catch {
    /* ölçüm hatası uygulamayı etkilemesin */
  }
}

/** Yeni hesap açıldı (ekibe katılanlar ve var olan hesaba girişler sayılmaz) */
export function metaRegistered() {
  try {
    localStorage.setItem(NEW_ACCOUNT_KEY, "1");
  } catch {
    /* depolama yoksa yalnızca üyelik olayı gönderilir */
  }
  sendOnce(META_EVENT.registered);
}

/** İlk müşteri rehberi tamamlandı */
export function metaGuideDone() {
  sendOnce(META_EVENT.guideDone);
}

/** Bu kurulumda açılan yeni hesap üç kayda ulaştı (eski hesaplar ve başka cihazdan gelen kayıtlar sayılmaz) */
export function metaActive() {
  try {
    if (!localStorage.getItem(NEW_ACCOUNT_KEY)) return;
  } catch {
    return;
  }
  sendOnce(META_EVENT.active);
}

/** Paket sınırı uyarısı gösterildi */
export function metaLimitReached() {
  sendOnce(META_EVENT.limit);
}
