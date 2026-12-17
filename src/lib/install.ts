import { Capacitor } from "@capacitor/core";

/**
 * Web uygulamasını bilgisayara (Windows, Mac, Chromebook) "uygulama olarak yükleme".
 * Chrome ve Edge yüklenebilir sayfada "beforeinstallprompt" olayını verir; olay saklanır ve menüdeki
 * "Uygulamayı bilgisayara yükle" satırı ondan sonra görünür. Telefon uygulamasında hiç çalışmaz.
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function initInstall(): void {
  if (Capacitor.isNativePlatform()) return;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
  // Hizmet çalışanı yalnızca güvenli adreste ve /app altında; önbellek tutmaz
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("/sw.js", { scope: "/app" }).catch(() => undefined);
  }
}

/** Yükleme şu an önerilebilir mi */
export const canInstall = (): boolean => deferred !== null;

/** Tarayıcının yükleme penceresini açar */
export async function promptInstall(): Promise<void> {
  const event = deferred;
  if (!event) return;
  deferred = null;
  notify();
  await event.prompt();
  await event.userChoice.catch(() => undefined);
}

export function onInstallChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
