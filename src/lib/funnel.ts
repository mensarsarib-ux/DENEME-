import { trackEvent } from "./tapTrack";

/**
 * İlk açılış hunisi: uygulamayı yeni yükleyen birinin üyeliğe kadar geçtiği adımlar
 * (tanıtım → işletme adı → ilk müşteri rehberi → telefon → kod → üyelik).
 *
 * Her adım kurulum başına yalnızca bir kez kaydedilir. Böylece bir adımın kayıt sayısı o adıma ulaşan
 * kurulum sayısıdır; iki adım arasındaki fark o arada bırakanları verir.
 *
 * Kayıtlar anonim dokunma kayıtlarıyla aynı tabloya gider (ekran adı "ilk_acilis"). Telefon numarası,
 * işletme adı ya da başka kişisel veri gönderilmez; kuruluma özel kalıcı bir kimlik de tutulmaz.
 * Hangi adımların gönderildiği yalnızca bu telefonda saklanır.
 *
 * Yalnızca yeni kurulumlarda çalışır: tanıtım ekranı açılınca başlar, üyelik ya da giriş tamamlanınca biter.
 * Güncelleme ile gelen mevcut kullanıcılar için hiçbir şey kaydedilmez.
 * Hata olursa sessizce atlanır; uygulamanın akışını etkilemez.
 */

const KEY = "hesabim:huni";
const SCREEN = "ilk_acilis";
/** Bir kurulumun gönderebileceği en fazla adım (beklenen 15–30; üst sınır hatalı döngülere karşı) */
const MAX_STEPS = 120;
const DAY_MS = 86_400_000;

type Rec = {
  /** Tanıtımın ilk açıldığı an (ms) */
  t0: number;
  /** Gönderilmiş adımlar */
  sent: string[];
  /** Son ana adım: uygulamadan çıkış ve geri dönüş kayıtlarına eklenir */
  last: string;
  /** Üyelik ya da giriş tamamlandı: artık kayıt gönderilmez */
  done: boolean;
};

function read(): Rec | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Rec> | null;
    if (!v || typeof v.t0 !== "number" || !Array.isArray(v.sent)) return null;
    return {
      t0: v.t0,
      sent: v.sent.filter((s): s is string => typeof s === "string"),
      last: typeof v.last === "string" ? v.last : "",
      done: v.done === true,
    };
  } catch {
    return null;
  }
}

function write(rec: Rec): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(rec));
    return true;
  } catch {
    return false;
  }
}

/** Adım adı: yalnızca küçük harf, rakam ve ayraç; metin ya da numara taşımaz */
const clean = (step: string) => step.toLowerCase().replace(/[^a-z0-9_:.-]/g, "").slice(0, 52);

function send(rec: Rec, step: string, main: boolean) {
  const name = clean(step);
  if (!name || rec.done || rec.sent.includes(name) || rec.sent.length >= MAX_STEPS) return;
  rec.sent.push(name);
  if (main) rec.last = name;
  // Önce telefona yazılır: gönderim sırasında uygulama kapanırsa adım ikinci kez sayılmaz
  if (!write(rec)) return;
  // Kurulumdan sonraki günlerde gelinen adımlar ":g1", ":g2"… ekiyle ayrılır (aynı gün ek almaz)
  const days = Math.floor((Date.now() - rec.t0) / DAY_MS);
  trackEvent(SCREEN, days >= 1 ? `${name}:g${Math.min(days, 9)}` : name, true);
}

/** Tanıtım ekranı açıldı: yeni kurulumda huni başlar */
export function funnelStart(): void {
  try {
    let rec = read();
    if (!rec) {
      rec = { t0: Date.now(), sent: [], last: "", done: false };
      if (!write(rec)) return;
    }
    send(rec, "tanitim", true);
  } catch {
    /* ölçüm hatası uygulamayı etkilemesin */
  }
}

/**
 * Bir adıma gelindi. Huni başlamadıysa (mevcut kullanıcı) ya da bittiyse hiçbir şey yapmaz.
 * main=true: ekrana gelinen bir adım (tanıtım, telefon, kod ekranı…); uygulamadan çıkış ve dönüş kayıtları bu ada bağlanır.
 * main=false: o ekranda yapılan işlem ya da hata (kod istendi, kod yazıldı, kod hatası…).
 */
export function funnelStep(step: string, main = true): void {
  try {
    const rec = read();
    if (rec) send(rec, step, main);
  } catch {
    /* ölçüm hatası uygulamayı etkilemesin */
  }
}

/** Üyelik ya da giriş tamamlandı: son adım kaydedilir ve huni kapanır */
export function funnelDone(step: string): void {
  try {
    const rec = read();
    if (!rec || rec.done) return;
    send(rec, step, true);
    rec.done = true;
    write(rec);
  } catch {
    /* ölçüm hatası uygulamayı etkilemesin */
  }
}

/**
 * Uygulama açılışında bir kez çağrılır. Kurulum yarıda kaldıysa uygulamanın yeniden açıldığını,
 * kurulum sürerken uygulamadan çıkıldığını (ör. kod için WhatsApp'a geçiş) ve geri dönüldüğünü kaydeder.
 */
export function initFunnel(): void {
  if (typeof document === "undefined") return;
  try {
    const rec = read();
    if (rec && !rec.done && rec.last) send(rec, `yeniden_acildi:${rec.last}`, false);
  } catch {
    /* ölçüm hatası uygulamayı etkilemesin */
  }
  document.addEventListener("visibilitychange", () => {
    try {
      const rec = read();
      if (!rec || rec.done || !rec.last) return;
      send(rec, `${document.visibilityState === "hidden" ? "arka_plan" : "geri_dondu"}:${rec.last}`, false);
    } catch {
      /* ölçüm hatası uygulamayı etkilemesin */
    }
  });
}
