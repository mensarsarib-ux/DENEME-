import { Capacitor } from "@capacitor/core";

/**
 * iPhone ya da Android uygulaması mı (tarayıcıdaki web sürümü değil). Uygulamanın açılış akışı web sürümünden
 * farklıdır. VITE_FORCE_APP_FLOW yalnızca otomatik testte verilir: uygulama akışı tarayıcıda denenebilsin diye.
 */
export const NATIVE_APP = Capacitor.isNativePlatform() || import.meta.env.VITE_FORCE_APP_FLOW === "1";

/** Hesapsız denemede telefon doğrulaması kaç kayıttan (müşteri, tedarikçi ve işlem toplamı) sonra istenir */
export const TRIAL_RECORD_LIMIT = 3;
