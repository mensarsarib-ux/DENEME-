import { Capacitor } from "@capacitor/core";

/**
 * App Store puan penceresi (yalnızca iPhone). Apple'ın kendi penceresi açılır; gösterip göstermemeye Apple karar verir
 * (yılda en fazla 3 kez). Tetik: bu cihazda girilen 5. kayıt ya da ilk ekstre paylaşımı; sonra düzenli kullananlara,
 * son sorudan en az 30 gün ve 20 yeni kayıt geçince yeniden. Ödül, indirim ya da yönlendirici metin yok.
 */
const KEY_RECORDS = "hesabim:puan-kayit-sayisi";
const KEY_SHARED = "hesabim:puan-ekstre-paylasildi";
const KEY_LAST = "hesabim:puan-son-istek";
/** Son soru sorulduğunda girilmiş olan kayıt sayısı */
const KEY_LAST_COUNT = "hesabim:puan-son-istek-kayit";
const WAIT_DAYS = 30;
const FIRST_AT = 5;
const AGAIN_AFTER = 20;

const recentlyAsked = (last: number) => Date.now() - last < WAIT_DAYS * 86_400_000;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* depolama kapalıysa sessizce geç */
  }
}

async function ask(): Promise<void> {
  if (Capacitor.getPlatform() !== "ios") return;
  const last = Number(read(KEY_LAST) || 0);
  if (last && recentlyAsked(last)) return;
  write(KEY_LAST, String(Date.now()));
  write(KEY_LAST_COUNT, read(KEY_RECORDS) ?? "0");
  try {
    const { InAppReview } = await import("@capacitor-community/in-app-review");
    await InAppReview.requestReview();
  } catch {
    /* puan penceresi açılamazsa uygulama etkilenmesin */
  }
}

/** Yeni bir kayıt kaydedildiğinde çağrılır (düzenleme sayılmaz) */
export function noteRecordAdded(): void {
  if (Capacitor.getPlatform() !== "ios") return;
  const count = Number(read(KEY_RECORDS) || 0) + 1;
  write(KEY_RECORDS, String(count));
  const last = Number(read(KEY_LAST) || 0);
  // Sayaç yoksa (önceki sürümde sorulmuş) ilk sorunun 5. kayıtta sorulduğu kabul edilir
  const since = count - Number(read(KEY_LAST_COUNT) ?? FIRST_AT);
  if (count === FIRST_AT || (last && !recentlyAsked(last) && since >= AGAIN_AFTER)) window.setTimeout(() => void ask(), 1200);
}

/** Ekstre paylaşım penceresi başarıyla kapandığında çağrılır */
export function noteStatementShared(): void {
  if (Capacitor.getPlatform() !== "ios") return;
  if (read(KEY_SHARED)) return;
  write(KEY_SHARED, "1");
  window.setTimeout(() => void ask(), 1200);
}
