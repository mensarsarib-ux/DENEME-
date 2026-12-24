import { Capacitor } from "@capacitor/core";
import { FirebaseMessaging } from "@capacitor-firebase/messaging";
import { registerPushToken, removePushToken, type Session } from "./cloud";
import { getLanguage } from "./i18n";
import { testDevice } from "./testHooks";
import { appVersion } from "./version";

/**
 * Telefon bildirimleri (yalnızca iPhone ve Android uygulamasında; web'de yoktur).
 * İzin ilk açılışta sorulmaz: numarasını doğrulamış ve ilk müşterisini eklemiş kişiye, önce kendi
 * penceremizle sorulur; "Bildirimleri aç" denirse telefonun izin penceresi açılır. "Şimdi değil" diyene
 * bir hafta sonra bir kez daha sorulur, sonra bir daha sorulmaz.
 * İzin verilince cihazın jetonu hesaba kaydedilir (public.push_tokens); gönderim sunucudan yapılır.
 */
type Permission = "granted" | "denied" | "prompt";
interface Driver {
  platform: "ios" | "android";
  check(): Promise<Permission>;
  request(): Promise<Permission>;
  token(): Promise<string>;
}

const normalize = (v: string): Permission => (v === "granted" ? "granted" : v === "denied" ? "denied" : "prompt");

const nativeDriver: Driver | null = Capacitor.isNativePlatform()
  ? {
      platform: Capacitor.getPlatform() === "android" ? "android" : "ios",
      check: async () => normalize((await FirebaseMessaging.checkPermissions()).receive),
      request: async () => normalize((await FirebaseMessaging.requestPermissions()).receive),
      token: async () => (await FirebaseMessaging.getToken()).token,
    }
  : null;

/** Testlerde sahte cihaz, gerçekte telefonun kendi sürücüsü */
const driver = (): Driver | null => testDevice() ?? nativeDriver;

const ASK_KEY = "hesabim:bildirim-izni";
const TOKEN_KEY = "hesabim:bildirim-jetonu";
const ASK_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ASKS = 2;

interface AskState {
  /** Kaç kez soruldu */
  n: number;
  /** Son sorulma zamanı (ms) */
  at: number;
  /** Bir daha sorulmaz (izin verildi, reddedildi ya da soru hakkı bitti) */
  done?: boolean;
}

function readAsk(): AskState {
  try {
    const raw = localStorage.getItem(ASK_KEY);
    const s = raw ? (JSON.parse(raw) as Partial<AskState>) : null;
    if (s && typeof s.n === "number" && typeof s.at === "number") return { n: s.n, at: s.at, done: !!s.done };
  } catch {
    /* bozuk kayıt: hiç sorulmamış sayılır */
  }
  return { n: 0, at: 0 };
}
function writeAsk(s: AskState): void {
  try {
    localStorage.setItem(ASK_KEY, JSON.stringify(s));
  } catch {
    /* yoksayılır */
  }
}

/** Bu cihazda bildirim kullanılabilir mi? */
export const pushAvailable = (): boolean => driver() !== null;

/** Bildirim izni şimdi sorulmalı mı? (Koşulları çağıran denetler: doğrulanmış numara ve en az bir müşteri) */
export async function shouldAskPush(): Promise<boolean> {
  const d = driver();
  if (!d) return false;
  const s = readAsk();
  if (s.done || s.n >= MAX_ASKS) return false;
  if (s.n > 0 && Date.now() - s.at < ASK_AGAIN_MS) return false;
  const permission = await d.check().catch(() => "denied" as Permission);
  if (permission !== "prompt") {
    // Zaten verilmiş ya da telefonun ayarlarından kapatılmış: pencere gösterilmez
    writeAsk({ ...s, done: true });
    return false;
  }
  return true;
}

/** Kendi penceremizdeki cevap. "accept" ise telefonun izin penceresi açılır; izin verilirse jeton kaydedilir. */
export async function answerPushAsk(accept: boolean, session: Session): Promise<Permission> {
  const d = driver();
  const s = readAsk();
  const next: AskState = { n: s.n + 1, at: Date.now() };
  if (!d) return "denied";
  if (!accept) {
    writeAsk({ ...next, done: next.n >= MAX_ASKS });
    return "prompt";
  }
  const permission = await d.request().catch(() => "denied" as Permission);
  // Telefonun penceresi bir kez açılır; cevap ne olursa olsun bir daha sorulmaz
  writeAsk({ ...next, done: true });
  if (permission === "granted") await syncPushToken(session);
  return permission;
}

/** İzin verilmişse cihazın jetonunu hesaba kaydeder (her açılışta; dil ve sürüm de güncellenir). Hata sessizce geçilir. */
export async function syncPushToken(session: Session): Promise<void> {
  const d = driver();
  if (!d) return;
  try {
    if ((await d.check()) !== "granted") return;
    const token = await d.token();
    if (!token) return;
    const ok = await registerPushToken(session, token, d.platform, getLanguage(), appVersion());
    if (ok === true) localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ağ ya da izin hatası: bir sonraki açılışta yeniden denenir */
  }
}

/** Çıkıştan hemen önce: bu telefonun jetonu hesaptan silinir */
export async function forgetPushToken(session: Session): Promise<void> {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    localStorage.removeItem(TOKEN_KEY);
    await removePushToken(session, token);
  } catch {
    /* yoksayılır */
  }
}
