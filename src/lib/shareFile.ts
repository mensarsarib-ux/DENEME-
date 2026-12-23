import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

const FOLDER = "paylasim";
/** Paylaşılan dosyanın saklandığı en kısa süre: karşı uygulama gönderimi arka planda sürdürebilir */
const KEEP_MS = 24 * 3_600_000;

export type ShareOutcome = "shared" | "closed" | "unavailable";

const toBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Bir günden eski paylaşım kopyalarını siler; her paylaşım, adı oluşturulma zamanı olan ayrı bir klasördedir */
async function cleanOld(): Promise<void> {
  try {
    const { files } = await Filesystem.readdir({ path: FOLDER, directory: Directory.Cache });
    for (const f of files) {
      if (Date.now() - Number(f.name) < KEEP_MS) continue;
      await Filesystem.rmdir({ path: `${FOLDER}/${f.name}`, directory: Directory.Cache, recursive: true });
    }
  } catch {
    /* klasör henüz yoksa ya da silinemezse paylaşım etkilenmesin */
  }
}

/**
 * Yerel uygulamada dosyayı telefonun kendi paylaşım penceresiyle paylaşır.
 * navigator.share kullanılmaz: orada geçici dosyanın ömrü bizde değildir ve başlık ayrı bir metin olarak eklenir.
 * Dosya önbelleğe yazılır, paylaşım bitince silinmez ve yalnızca dosya gönderilir.
 * Tarayıcıda ya da dosya yazılamazsa "unavailable" döner.
 */
export async function shareNativeFile(name: string, blob: Blob, title: string): Promise<ShareOutcome> {
  if (!Capacitor.isNativePlatform()) return "unavailable";
  let uri: string;
  try {
    await cleanOld();
    const written = await Filesystem.writeFile({
      path: `${FOLDER}/${Date.now()}/${name}`,
      data: await toBase64(blob),
      directory: Directory.Cache,
      recursive: true,
    });
    uri = written.uri;
  } catch {
    return "unavailable";
  }
  try {
    await Share.share({ title, files: [uri] });
    return "shared";
  } catch {
    // Vazgeçildi ya da pencere zaten açık: ikinci bir paylaşım penceresi açılmaz
    return "closed";
  }
}
