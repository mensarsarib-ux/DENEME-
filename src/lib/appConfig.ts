import { Capacitor } from "@capacitor/core";
import { fetchAppConfigData } from "./cloud";
import { getLanguage } from "./i18n";
import { testDevice } from "./testHooks";
import { appVersion } from "./version";

/**
 * Sunucudan gelen uygulama ayarı (public.app_config, tek satır):
 *  - min_build: bu numaradan eski derlemeler "Güncelleme gerekli" ekranında kalır (yalnızca telefon uygulaması)
 *  - announcement: uygulama içi duyuru; sürüm çıkarmadan her dilde gösterilebilir
 *
 * Örnek: { "min_build": { "ios": 133, "android": 133 },
 *          "announcement": { "id": "hesap-makinesi", "min_build": 133, "platforms": ["ios", "android"],
 *                            "texts": { "tr": { "title": "…", "body": "…" }, "en": { "title": "…", "body": "…" } } } }
 * Sunucuya ulaşılamazsa son bilinen ayar kullanılır; hiç ayar yoksa hiçbir şey kısıtlanmaz.
 */
export interface Announcement {
  id: string;
  title: string;
  body: string;
}
export interface AppConfig {
  minBuild: number;
  announcement: Announcement | null;
}

const CACHE_KEY = "hesabim:uygulama-ayari";
const SEEN_KEY = "hesabim:duyuru-goruldu";
const EMPTY: AppConfig = { minBuild: 0, announcement: null };

/** Bu derlemenin numarası, ör. "1.26 (133)" → 133. Okunamazsa çok büyük bir sayı döner (kimse yanlışlıkla kilitlenmesin) */
export function currentBuild(): number {
  const m = appVersion().match(/\((\d+)\)\s*$/);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/** Telefon uygulamasında mı (testlerde sahte cihaz da sayılır) */
const onPhoneApp = (): boolean => testDevice() !== null || Capacitor.isNativePlatform();
const devicePlatform = (): string => testDevice()?.platform ?? Capacitor.getPlatform();

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function parse(data: unknown): AppConfig {
  if (!isObj(data)) return EMPTY;
  const platform = devicePlatform();
  const native = onPhoneApp();
  const min = isObj(data.min_build) ? data.min_build : {};
  const minBuild = native ? num(min[platform]) : 0;

  let announcement: Announcement | null = null;
  const a = data.announcement;
  if (isObj(a) && typeof a.id === "string" && a.id && isObj(a.texts)) {
    const platforms = Array.isArray(a.platforms) ? a.platforms : null;
    const platformOk = !platforms || platforms.includes(platform);
    // Derleme sınırı yalnızca telefon uygulamasında anlamlıdır (web her zaman en güncel sürümdür)
    const buildOk = !native || currentBuild() >= num(a.min_build);
    const texts = a.texts;
    const pick = [getLanguage(), "en", "tr"].map((l) => texts[l]).find(isObj);
    if (platformOk && buildOk && pick && typeof pick.title === "string" && typeof pick.body === "string" && pick.title.trim()) {
      announcement = { id: a.id, title: pick.title.slice(0, 120), body: pick.body.slice(0, 600) };
    }
  }
  return { minBuild, announcement };
}

/** Son bilinen ayar (uygulama açılır açılmaz kullanılır) */
export function cachedAppConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? parse(JSON.parse(raw)) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Ayarı sunucudan getirir; ulaşılamazsa null döner (çağıran son bilinen ayarla devam eder) */
export async function loadAppConfig(): Promise<AppConfig | null> {
  let data: unknown;
  try {
    data = await fetchAppConfigData();
  } catch {
    return null;
  }
  if (!isObj(data)) return null;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    /* depolama dolu ya da kapalı: yalnızca bu açılışta kullanılır */
  }
  return parse(data);
}

/** Bu telefon uygulaması zorunlu sürümden eski mi? */
export const updateRequired = (config: AppConfig): boolean =>
  onPhoneApp() && config.minBuild > currentBuild();

/** Duyuru bu telefonda daha önce kapatıldı mı? */
export function announcementSeen(id: string): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === id;
  } catch {
    return false;
  }
}
export function markAnnouncementSeen(id: string): void {
  try {
    localStorage.setItem(SEEN_KEY, id);
  } catch {
    /* yoksayılır */
  }
}

/** Mağazadaki uygulama sayfası (güncelleme düğmesi) */
export const storeUrl = (): string =>
  devicePlatform() === "android"
    ? "https://play.google.com/store/apps/details?id=com.hesabimmuhasebe"
    : "https://apps.apple.com/app/id6826814944";
