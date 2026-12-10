import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { createBus, scheduleSound, type SoundKind } from "./sounds";

/**
 * Dokunma geri bildirimi: titreşim ve (kapalı) ses. Görsel kısım (basılan düğmenin parlaması
 * ve küçülmesi) stil dosyasındaki :active kurallarıyla verilir.
 * - Ses: Şimdilik KAPALI (SOUND_ENABLED). Kod sounds.ts içinde duruyor; true yapılınca tuş sesleri
 *   ve kaydetme çanı geri gelir.
 * - Titreşim: Android ve masaüstü Chrome'da Titreşim API'si. iPhone Safari bu API'yi desteklemez;
 *   iOS 17.4+ için gizli bir "switch" anahtarı en iyi çabayla denenir ve çerçeve ya da uygulama
 *   içi tarayıcıda çalışmayabilir.
 * Hiçbiri desteklenmiyorsa hiçbir şey olmaz, uygulama normal çalışır.
 */
export type Haptic = SoundKind;

/** Sesler şimdilik kapalı; yalnızca titreşim çalışır. Tekrar açmak için true yapın. */
const SOUND_ENABLED = false;

let audio: AudioContext | null = null;

function getAudio(): AudioContext | null {
  try {
    if (!audio) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      audio = new Ctor();
    }
    if (audio.state === "suspended") void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

// Tarayıcılar sesi yalnızca bir dokunuştan sonra açar; ilk dokunuşta ses motoru hazırlanır
if (SOUND_ENABLED && typeof document !== "undefined") {
  document.addEventListener("pointerdown", () => getAudio(), {
    capture: true,
    passive: true,
  });
}

/** Ses hattı (yankı + sıkıştırıcı), ses motoru oluşturulunca bir kez kurulur */
let bus: AudioNode | null = null;

function playSound(kind: Haptic) {
  if (!SOUND_ENABLED) return;
  const ctx = getAudio();
  if (!ctx) return;
  if (!bus) bus = createBus(ctx);
  scheduleSound(ctx, bus, kind, ctx.currentTime);
}

/** Milisaniye cinsinden titreşim desenleri */
const PATTERNS: Record<Haptic, number | number[]> = {
  light: 8,
  medium: 18,
  success: [12, 40, 12],
  warning: [30, 50, 30],
};

let iosSwitch: HTMLLabelElement | null = null;

/** iOS Safari için: gizli switch anahtarını tıklayarak sistem titreşimini tetikler */
function iosTick() {
  try {
    if (!iosSwitch) {
      const label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText =
        "position:fixed;left:-100px;top:-100px;width:1px;height:1px;opacity:0;pointer-events:none;";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      input.tabIndex = -1;
      label.appendChild(input);
      // Sahte tıklama sayfadaki "dışarı dokununca kapat" gibi dinleyicilere ulaşmasın
      label.addEventListener("click", (event) => event.stopPropagation());
      document.body.appendChild(label);
      iosSwitch = label;
    }
    iosSwitch.click();
  } catch {
    /* desteklenmiyorsa sessizce geç */
  }
}

/** Ayarlardan açılıp kapatılır */
let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

/** Uygulama iOS/Android paketi içinde çalışıyorsa gerçek titreşim motorunu kullanır */
function nativeHaptic(kind: Haptic): void {
  switch (kind) {
    case "light":
      void Haptics.impact({ style: ImpactStyle.Light });
      return;
    case "medium":
      void Haptics.impact({ style: ImpactStyle.Medium });
      return;
    case "success":
      void Haptics.notification({ type: NotificationType.Success });
      return;
    case "warning":
      void Haptics.notification({ type: NotificationType.Warning });
      return;
  }
}

/**
 * Tekerlek tıkı: seçici her satır değiştirdiğinde verilen çok kısa titreşim (iOS'taki saat seçicisi hissi).
 * Uygulama paketinde sistemin "seçim değişti" titreşimi kullanılır; tarayıcıda çok kısa bir titreşim.
 */
let tickStarted = false;
export function hapticTick(): void {
  if (!hapticsEnabled) return;
  if (Capacitor.isNativePlatform()) {
    if (!tickStarted) {
      tickStarted = true;
      void Haptics.selectionStart().catch(() => undefined);
    }
    void Haptics.selectionChanged().catch(() => undefined);
    return;
  }
  try {
    if (typeof navigator.vibrate === "function") navigator.vibrate(4);
  } catch {
    /* tarayıcı titreşimi engelliyorsa sessizce geç */
  }
}

/** Son titreşim zamanı: aynı dokunuşta ikinci kez titreşmesin diye */
let lastHapticAt = 0;

export function haptic(kind: Haptic = "light"): void {
  if (!hapticsEnabled) return;
  lastHapticAt = Date.now();
  playSound(kind);
  if (Capacitor.isNativePlatform()) {
    nativeHaptic(kind);
    return;
  }
  try {
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(PATTERNS[kind]);
      return;
    }
  } catch {
    /* tarayıcı titreşimi engelliyorsa sessizce geç */
  }
  iosTick();
}

/**
 * Genel dokunma titreşimi: düğme, seçenek, anahtar ve bağlantılara dokununca hafif titreşim verilir.
 * Düğme kendi titreşimini az önce verdiyse (ör. kaydetme, uyarı) ikinci kez titreşmez. Böylece yeni
 * eklenen düğmeler de ayrıca kod yazmadan titreşir. data-no-haptic taşıyan öğeler hariç tutulur.
 */
const TAPPABLE = 'button, a[href], [role="button"], [role="radio"], [role="switch"], [role="tab"], input[type="checkbox"], input[type="radio"], select, summary';
/** Parmağın ekrana değdiği an: aynı dokunuşta (basma → bırakma) verilen titreşimi tanımak için */
let pressStartAt = 0;
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", () => (pressStartAt = Date.now()), { capture: true, passive: true });
  // Yakalama aşamasında dinlenir: açılır pencereler "dışarı dokununca kapan" için tıklamanın yayılmasını
  // durdurduğundan (stopPropagation), belge düzeyindeki normal dinleyiciye hiç ulaşmıyordu ve pencere
  // içindeki düğmeler titreşmiyordu. Karar, düğmenin kendi işleyicisi çalıştıktan sonra verilir:
  // bu dokunuşta (parmak değdiğinden beri) zaten titreşim verildiyse (tuş takımı, kaydetme, uyarı)
  // ikinci kez titreşilmez. Önceki dokunuşun titreşimi ise yeni dokunuşu engellemez (hızlı art arda dokunuşlar).
  document.addEventListener(
    "click",
    (event) => {
      const target = (event.target as Element | null)?.closest?.(TAPPABLE);
      if (!target || target.closest("[data-no-haptic]")) return;
      if ((target as HTMLButtonElement).disabled) return;
      const now = Date.now();
      // Klavyeyle ya da programla tıklamada parmak dokunuşu yoktur; o durumda tıklama anı esas alınır
      const gestureStart = now - pressStartAt < 2000 ? pressStartAt : now;
      window.setTimeout(() => {
        if (lastHapticAt >= gestureStart) return;
        haptic("light");
      }, 0);
    },
    { capture: true },
  );
}
