import { Capacitor } from "@capacitor/core";

/**
 * Apple Ads kaynak ölçümü (AdServices). iPhone uygulamasında Apple'dan bir jeton istenir; jeton sunucuya
 * (ad-attribution) gönderilir ve sunucu yüklemenin hangi Apple Ads kampanyası ve anahtar kelimeden geldiğini
 * Apple'a sorar. İzleme izni (ATT) istenmez; Apple'a kişisel veri gitmez.
 *
 * Yalnızca iOS uygulamasında çalışır (ios/App/App/AppDelegate.swift içindeki "adAttribution" köprüsü).
 * Köprü yoksa ya da jeton alınamazsa sessizce null döner; uygulamanın akışını hiçbir durumda etkilemez.
 */

type Handler = { postMessage: (body: unknown) => void };
type Win = Window & {
  webkit?: { messageHandlers?: Record<string, Handler | undefined> };
  __hesabimAdToken?: (token: string | null) => void;
};

/** Bu kurulumda kaynak bilgisi sunucuya iletildi mi */
export const AD_ATTRIBUTION_KEY = "hesabim:apple-ads-kaynak";

function handler(): Handler | null {
  try {
    if (Capacitor.getPlatform() !== "ios") return null;
    return (window as Win).webkit?.messageHandlers?.adAttribution ?? null;
  } catch {
    return null;
  }
}

/** Apple'dan kaynak jetonunu ister; iOS dışında, köprü yoksa ya da 5 saniyede yanıt gelmezse null */
export function appleAdToken(): Promise<string | null> {
  const h = handler();
  if (!h) return Promise.resolve(null);
  return new Promise((resolve) => {
    const w = window as Win;
    const timer = window.setTimeout(() => {
      w.__hesabimAdToken = undefined;
      resolve(null);
    }, 5000);
    w.__hesabimAdToken = (token) => {
      window.clearTimeout(timer);
      w.__hesabimAdToken = undefined;
      resolve(typeof token === "string" && token.length > 0 ? token : null);
    };
    try {
      h.postMessage({ action: "token" });
    } catch {
      window.clearTimeout(timer);
      w.__hesabimAdToken = undefined;
      resolve(null);
    }
  });
}

/** iOS uygulaması mı (kaynak ölçümü yalnızca orada anlamlı) */
export function adAttributionSupported(): boolean {
  return handler() !== null;
}
