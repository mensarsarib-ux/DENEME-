// Supabase Edge Function: phone-verify
// Telefon numarasının doğrulanması. İki kanıt türü: WhatsApp kodu ("wa:+90…:123456") ya da eski Firebase SMS belirteci.
//   action "wa-send": numaraya WhatsApp'tan 6 haneli kod gönderir (onaylı hesabim_giris_kodu şablonu, kullanıcının dilinde)
//   action "owner-info" / "owner-send" / "owner-check": oturumdaki hesabın kendi numarasıyla kod gönderme ve doğrulama (silme için)
//   action "check":  numara başka bir hesapta doğrulanmış mı? (oturum gerekmez)
//   action "attach": numarayı giriş yapmış kullanıcının hesabına doğrulanmış olarak yazar (Authorization: Bearer <oturum>)
//   action "session": kodla giriş; hesap yoksa create ile numarayla yeni hesap açılır (e-posta ve şifre istenmez)
//   action "reset":  şifremi unuttum; numarayı doğrulamış hesabın şifresini yeniler (yalnızca doğrulanmış numara)
//
// Kod güvenliği: kod rastgele üretilir ve yalnızca özeti phone_otp tablosunda saklanır. Yalnızca gerçekten gönderilmiş
// kod, gönderimden sonra 20 dakika geçerlidir. Uygulama aynı kodu birkaç adımda kullanır (ör. önce hesap kontrolü, sonra
// hesap açma), bu yüzden doğru kod süresi içinde tekrar kullanılabilir. Yanlış denemeler sayılır: bir kodda 5 yanlışta kod
// geçersiz olur, bir numarada 24 saatte 20 yanlışta numara kilitlenir.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const FIREBASE_PROJECT = "hesabim-46214";
const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);
/** Belirteç SMS doğrulamasından en fazla bu kadar sonra kullanılabilir */
const MAX_AGE_SEC = 60 * 60;
/** Telefonla açılan hesabın iç e-postası (kullanıcıya gösterilmez, bu alana e-posta gönderilmez) */
const PHONE_EMAIL_DOMAIN = "tel.hesabimmuhasebe.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

type Admin = ReturnType<typeof createClient>;

/** Firebase belirtecini doğrular ve içindeki telefon numarasını (+905…) döndürür */
async function verifiedPhone(idToken: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(idToken, JWKS, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT}`,
      audience: FIREBASE_PROJECT,
    });
    const authTime = Number(payload.auth_time ?? 0);
    if (!authTime || Date.now() / 1000 - authTime > MAX_AGE_SEC) return null;
    const provider = (payload.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider;
    const phone = String(payload.phone_number ?? "");
    if (provider !== "phone" || !/^\+\d{8,15}$/.test(phone)) return null;
    return phone;
  } catch {
    return null;
  }
}

const WA_NUMBER_ID = "1481441048382966";
/** Gönderilen kod bu kadar süre geçerli */
const CODE_TTL_MS = 20 * 60 * 1000;
/** Bir kodda en fazla bu kadar yanlış deneme; sonra kod geçersiz olur (yeni kod istenir) */
const MAX_CODE_FAILS = 5;
/** Bir numarada 24 saatte en fazla bu kadar yanlış deneme; sonra numara 24 saat kilitlenir */
const MAX_DAILY_FAILS = 20;
/** Aynı IP adresinden saatte en fazla bu kadar kod gönderimi (operatör ortak IP'si düşünülerek geniş tutuldu) */
const IP_HOURLY_LIMIT = 30;
/** Tüm numaralar toplamı: günde en fazla bu kadar WhatsApp kodu (kötüye kullanımda maliyeti sınırlar; normal kullanım birkaç yüz) */
const WA_DAILY_LIMIT = 3000;
/**
 * Meta'nın günlük sınırı: son 24 saatte en fazla 10.000 farklı numaraya mesaj (görünen ad onayından sonra; önceden 250).
 * 24 saatte kod gönderilen farklı numara bu sayıya ulaşınca WhatsApp denenmez: kod Twilio SMS ile gider, o da yoksa
 * Google SMS yedeğini destekleyen sürümlere (istekte sms: true) "use_sms" döner. Eski sürümlerde davranış aynı kalır.
 */
const WA_SMS_SWITCH = 9500;
/** Twilio Verify SMS yedeği: günde en fazla bu kadar SMS (maliyet üst sınırı) */
const SMS_DAILY_LIMIT = 300;
/** phone_otp satırında "kod Twilio'da" işareti (kodun kendisi Twilio'da tutulur, ilk doğru girişte özeti yazılır) */
const TWILIO_MARK = "twilio";

/** Twilio Verify ayarları; üç gizli değer de tanımlı değilse yedek kapalıdır (eski davranış) */
function twilioConfig(): { sid: string; token: string; service: string } | null {
  const sid = (Deno.env.get("TWILIO_ACCOUNT_SID") ?? "").trim();
  const token = (Deno.env.get("TWILIO_AUTH_TOKEN") ?? "").trim();
  const service = (Deno.env.get("TWILIO_VERIFY_SID") ?? "").trim();
  return sid && token && service ? { sid, token, service } : null;
}

async function twilioCall(path: string, form: Record<string, string>): Promise<Response | null> {
  const cfg = twilioConfig();
  if (!cfg) return null;
  return await fetch(`https://verify.twilio.com/v2/Services/${cfg.service}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${cfg.sid}:${cfg.token}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(form),
  }).catch(() => null);
}

/**
 * WhatsApp kullanılamadığında (Meta günlük sınırı, gönderim hatası) kodu Twilio Verify ile SMS olarak gönderir.
 * Twilio Verify ülkelerin gönderici kaydı kurallarını kendisi karşılar. Sınırlar: aynı numaraya dakikada 1, saatte 5;
 * günde toplam SMS_DAILY_LIMIT. Başarılıysa uygulamaya { ok: true, via: "sms" } döner; giriş akışı WhatsApp koduyla aynıdır.
 * Twilio ayarlı değilse ya da gönderemezse null döner ve eski davranış sürer.
 */
async function smsSend(admin: Admin, phone: string, lang?: string): Promise<Response | null> {
  if (!twilioConfig()) return null;
  const now = Date.now();
  const hourAgo = new Date(now - 60 * 60 * 1000).toISOString();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const { count: daily } = await admin
    .from("phone_login_attempts")
    .select("at", { count: "exact", head: true })
    .eq("phone", "sms:global")
    .gte("at", dayAgo);
  if ((daily ?? 0) >= SMS_DAILY_LIMIT) return null;
  const { data: rows } = await admin
    .from("phone_login_attempts")
    .select("at")
    .eq("phone", `sms:${phone}`)
    .gte("at", hourAgo)
    .order("at", { ascending: false });
  const list = rows ?? [];
  if (list.length >= 5) return json({ error: "hourly" }, 429);
  if (list.length) {
    const wait = 60 * 1000 - (now - new Date(list[0].at as string).getTime());
    if (wait > 0) return json({ error: "wait", seconds: Math.ceil(wait / 1000) }, 429);
  }
  // Twilio Verify'ın desteklediği diller; diğerleri İngilizce
  const base = (lang ?? "").toLowerCase().split(/[-_]/)[0] || "tr";
  const locale = ["tr", "en", "de", "fr", "es", "it", "pt", "ru", "nl", "pl", "ar", "id", "hi", "ja", "ko", "zh"].includes(base) ? base : "en";
  const r = await twilioCall("Verifications", { To: phone, Channel: "sms", Locale: locale });
  if (!r || !r.ok) {
    console.log(`sms-send hata ${r?.status ?? "ag"}`);
    return null;
  }
  const nowIso = new Date().toISOString();
  await admin.from("phone_login_attempts").insert([
    { phone: `sms:${phone}`, ip: null, at: nowIso },
    { phone: "sms:global", ip: null, at: nowIso },
  ]);
  const { error } = await admin.from("phone_otp").upsert({ phone, code_hash: TWILIO_MARK, created_at: nowIso, fails: 0 });
  if (error) return json({ error: "server" }, 500);
  console.log("sms-send twilio ok");
  return json({ ok: true, via: "sms" });
}

/** İsteğin geldiği IP (Cloudflare/ara sunucu başlığından); bulunamazsa boş */
function clientIp(req: Request): string {
  return (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "").trim().slice(0, 64);
}

/** Rastgele 6 haneli kod */
function newCode(): string {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0] % 1000000).padStart(6, "0");
}

/** Kodun özeti (tabloda kodun kendisi tutulmaz) */
async function codeHash(phone: string, code: string): Promise<string> {
  const pepper = (Deno.env.get("OTP_PEPPER") ?? Deno.env.get("WA_APP_SECRET") ?? "").trim();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`otp|${pepper}|${phone}|${code}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Uzunluğu aynı iki metni zamanlamadan bağımsız karşılaştırır */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Numaranın son 24 saatteki yanlış deneme sayısı */
async function dailyFails(admin: Admin, phone: string): Promise<number> {
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("phone_login_attempts")
    .select("at", { count: "exact", head: true })
    .eq("phone", `otpfail:${phone}`)
    .gte("at", dayAgo);
  return count ?? 0;
}

async function noteFail(admin: Admin, phone: string): Promise<void> {
  await admin.from("phone_login_attempts").insert({ phone: `otpfail:${phone}`, ip: null, at: new Date().toISOString() });
}

/**
 * Girilen kodu kontrol eder: yalnızca bu numaraya gönderilmiş, süresi geçmemiş ve yanlış deneme sınırına
 * ulaşmamış kod geçerlidir. Yanlış denemeler sayılır.
 */
async function checkCode(admin: Admin, phone: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  if ((await dailyFails(admin, phone)) >= MAX_DAILY_FAILS) return false;
  // Apple/Google inceleme numarası (gizli değerler): kod WhatsApp'a gitmez, sabit kodla girilir. Yalnızca iki değer de tanımlıysa.
  const testPhone = (Deno.env.get("WA_TEST_PHONE") ?? "").trim();
  const testCode = (Deno.env.get("WA_TEST_CODE") ?? "").trim();
  if (testPhone && testCode && phone === testPhone) {
    if (sameText(code, testCode)) return true;
    await noteFail(admin, phone);
    return false;
  }
  const { data: row } = await admin.from("phone_otp").select("code_hash, created_at, fails").eq("phone", phone).maybeSingle();
  if (!row) {
    await noteFail(admin, phone);
    return false;
  }
  const r = row as { code_hash: string; created_at: string; fails: number };
  if (Date.now() - new Date(r.created_at).getTime() > CODE_TTL_MS || r.fails >= MAX_CODE_FAILS) {
    await admin.from("phone_otp").delete().eq("phone", phone);
    await noteFail(admin, phone);
    return false;
  }
  if (r.code_hash === TWILIO_MARK) {
    // Kod Twilio'da: ilk doğru girişte Twilio onaylar, sonra özeti yazılır (uygulama aynı kodu birkaç adımda kullanır)
    const res = await twilioCall("VerificationCheck", { To: phone, Code: code });
    const body = res && res.ok ? ((await res.json().catch(() => ({}))) as { status?: string }) : {};
    if (body.status === "approved") {
      await admin.from("phone_otp").update({ code_hash: await codeHash(phone, code) }).eq("phone", phone);
      return true;
    }
  } else if (sameText(await codeHash(phone, code), r.code_hash)) return true;
  const fails = r.fails + 1;
  if (fails >= MAX_CODE_FAILS) await admin.from("phone_otp").delete().eq("phone", phone);
  else await admin.from("phone_otp").update({ fails }).eq("phone", phone);
  await noteFail(admin, phone);
  return false;
}

/** "wa:+90…:123456" belirtecini doğrular */
async function waVerifiedPhone(admin: Admin, token: string): Promise<string | null> {
  const m = /^wa:(\+\d{8,15}):(\d{6})$/.exec(token);
  if (!m) return null;
  const [, phone, code] = m;
  return (await checkCode(admin, phone, code)) ? phone : null;
}

/** Uygulama dili → WhatsApp şablon dili (şablonun bu dillerde onaylı çevirisi var) */
const WA_LANG: Record<string, string> = {
  tr: "tr", en: "en", de: "de", fr: "fr", es: "es", it: "it", pt: "pt_BR", ru: "ru", uk: "uk",
  pl: "pl", nl: "nl", ar: "ar", id: "id", hi: "hi", ja: "ja", ko: "ko", zh: "zh_CN",
};

/** Denenecek şablon dilleri: kullanıcının dili, sonra İngilizce, en son Türkçe. Dil gelmezse (eski sürümler) eskisi gibi Türkçe. */
function waLangs(lang?: string): string[] {
  const base = (lang ?? "").toLowerCase().split(/[-_]/)[0];
  if (!base) return ["tr"];
  return [...new Set([WA_LANG[base] ?? "en", "en", "tr"])];
}

/** Kodu WhatsApp'tan gönderir. Sınır: aynı numaraya dakikada 1, saatte en fazla 5 kod; aynı IP'den saatte 30 */
async function waSend(admin: Admin, raw: string, req: Request, lang?: string, smsOk = false): Promise<Response> {
  const phone = raw.replace(/[^\d+]/g, "");
  if (!/^\+\d{8,15}$/.test(phone)) return json({ error: "invalid_phone" }, 400);
  // İnceleme numarasına mesaj gönderilmez (kod sabittir)
  if (phone === (Deno.env.get("WA_TEST_PHONE") ?? "").trim()) return json({ ok: true });
  // Kilitli numaraya kod gönderilmez (çok fazla yanlış deneme)
  if ((await dailyFails(admin, phone)) >= MAX_DAILY_FAILS) return json({ error: "hourly" }, 429);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  // Aynı IP'den çok sayıda farklı numaraya kod istenmesini sınırlar (giriş sisteminin toplu olarak kapatılmasını önler)
  const ip = clientIp(req);
  if (ip) {
    const { count: ipCount } = await admin
      .from("phone_login_attempts")
      .select("at", { count: "exact", head: true })
      .eq("phone", "wa-ip")
      .eq("ip", ip)
      .gte("at", hourAgo);
    if ((ipCount ?? 0) >= IP_HOURLY_LIMIT) return json({ error: "hourly" }, 429);
  }
  // Günlük toplam üst sınır: farklı numaralara toplu kod gönderilip WhatsApp maliyetinin artmasını engeller
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: dailyCount, error: dailyError } = await admin
    .from("phone_login_attempts")
    .select("at", { count: "exact", head: true })
    .eq("phone", "wa:global")
    .gte("at", dayAgo);
  if (dailyError) return json({ error: "server" }, 500);
  if ((dailyCount ?? 0) >= WA_DAILY_LIMIT) {
    const viaSms = await smsSend(admin, phone, lang);
    if (viaSms) return viaSms;
    return json({ error: smsOk ? "use_sms" : "daily" }, 429);
  }
  // phone-login ile aynı tablo: WhatsApp kayıtları "wa:" önekiyle ve IP'siz tutulur, böylece şifreli girişin sayaçlarını etkilemez
  const key = `wa:${phone}`;
  const { data: rows, error } = await admin
    .from("phone_login_attempts")
    .select("at")
    .eq("phone", key)
    .gte("at", hourAgo)
    .order("at", { ascending: false });
  if (error) return json({ error: "server" }, 500);
  const list = rows ?? [];
  if (list.length >= 5) return json({ error: "hourly" }, 429);
  if (list.length) {
    const wait = 60 * 1000 - (Date.now() - new Date(list[0].at as string).getTime());
    if (wait > 0) return json({ error: "wait", seconds: Math.ceil(wait / 1000) }, 429);
  }
  if (smsOk || twilioConfig()) {
    // Son 24 saatte WhatsApp kodu gönderilen farklı numaralar (bu numaraya zaten gittiyse sınırı artırmaz)
    const { data: recent, error: recentError } = await admin
      .from("phone_login_attempts")
      .select("phone")
      .like("phone", "wa:+%")
      .gte("at", dayAgo)
      .limit(5000);
    if (!recentError) {
      const unique = new Set((recent ?? []).map((r) => r.phone as string));
      if (!unique.has(key) && unique.size >= WA_SMS_SWITCH) {
        console.log(`wa-send sms'e yonlendirildi (${unique.size} farkli numara)`);
        const viaSms = await smsSend(admin, phone, lang);
        if (viaSms) return viaSms;
        // Twilio olmadı: yeni sürüm Google SMS'e geçer, eski sürümde eskisi gibi WhatsApp denenir
        if (smsOk) return json({ error: "use_sms" }, 429);
      }
    }
  }
  const nowIso = new Date().toISOString();
  await admin.from("phone_login_attempts").insert([
    { phone: key, ip: null, at: nowIso },
    { phone: "wa:global", ip: null, at: nowIso },
    ...(ip ? [{ phone: "wa-ip", ip, at: nowIso }] : []),
  ]);
  // Yeni kod: önceki kodu geçersiz kılar, yanlış deneme sayacı sıfırlanır
  const code = newCode();
  const { error: storeError } = await admin
    .from("phone_otp")
    .upsert({ phone, code_hash: await codeHash(phone, code), created_at: nowIso, fails: 0 });
  if (storeError) return json({ error: "server" }, 500);
  // Şablonun o dildeki çevirisi yoksa ya da henüz onaylanmadıysa sıradaki dil denenir
  let status = 0;
  for (const code_ of waLangs(lang)) {
    const r = await fetch(`https://graph.facebook.com/v21.0/${WA_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${(Deno.env.get("WA_ACCESS_TOKEN") ?? "").trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phone.slice(1),
        type: "template",
        template: {
          name: "hesabim_giris_kodu",
          language: { code: code_ },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
          ],
        },
      }),
    });
    if (r.ok) return json({ ok: true });
    status = r.status;
    const body = (await r.json().catch(() => ({}))) as { error?: { code?: number } };
    // 132001: şablon bu dilde yok; 132015/132016: şablon bu dilde duraklatıldı/kapatıldı → sıradaki dil
    const c = body.error?.code ?? 0;
    console.log(`wa-send hata ${r.status} ${c} ${code_}`);
    if (![132000, 132001, 132015, 132016].includes(c)) break;
  }
  // Önce Twilio SMS denenir; o da yoksa yedeği destekleyen sürüm aynı ekranda Google SMS'e geçer ("wa_failed" ile)
  const viaSms = await smsSend(admin, phone, lang);
  if (viaSms) return viaSms;
  return json({ error: "wa_failed", status }, 502);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const input = (await req.json().catch(() => ({}))) as {
    idToken?: string;
    action?: string;
    password?: string;
    create?: boolean;
    lang?: string;
    phone?: string;
    code?: string;
    /** Uygulama Google SMS yedeğini destekliyor (1.10 ve sonrası) */
    sms?: boolean;
  };
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Hesap sahibinin kendi numarası (oturum gerekir): silme gibi işlemler için şifre yerine WhatsApp kodu
  if (input.action === "owner-info" || input.action === "owner-send" || input.action === "owner-check") {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return json({ error: "expired" }, 401);
    const ownPhone = String((who.user.user_metadata as { phone?: string } | null)?.phone ?? "");
    const hasPhone = /^\+\d{8,15}$/.test(ownPhone);
    if (input.action === "owner-info") {
      if (!hasPhone) return json({ hasPhone: false });
      return json({ hasPhone: true, masked: ownPhone.slice(0, 3) + " *** ** " + ownPhone.slice(-2) });
    }
    if (!hasPhone) return json({ error: "no_phone" }, 404);
    if (input.action === "owner-send") return waSend(admin, ownPhone, req, input.lang);
    // owner-check: girilen kod, hesabın kendi numarasına gönderilmiş kod olmalı
    const code = String(input.code ?? "").trim();
    if (!/^\d{6}$/.test(code)) return json({ error: "invalid_code" }, 400);
    if (await checkCode(admin, ownPhone, code)) return json({ ok: true });
    return json({ error: "invalid_code" }, 403);
  }

  // WhatsApp ile kod gönderme: onaylı "hesabim_giris_kodu" şablonuyla 6 haneli kod gider (kimlik belirteci gerekmez)
  if (input.action === "wa-send") return waSend(admin, String(input.phone ?? ""), req, input.lang, input.sms === true);

  // Kimlik kanıtı: WhatsApp kodu ("wa:+90…:123456") ya da Firebase SMS belirteci (eski sürümler için)
  const idToken = String(input.idToken ?? "");
  const phone = idToken.startsWith("wa:") ? await waVerifiedPhone(admin, idToken) : await verifiedPhone(idToken);
  if (!phone) return json({ error: "invalid_token" }, 401);

  if (input.action === "check") {
    const { data, error } = await admin.rpc("phone_owner", { p: phone });
    if (error) return json({ error: "server" }, 500);
    return json({ phone, taken: !!data });
  }

  if (input.action === "attach") {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return json({ error: "expired" }, 401);
    const { data, error } = await admin.rpc("attach_verified_phone", { uid: who.user.id, p: phone });
    if (error) return json({ error: "server" }, 500);
    if (data === "taken") return json({ error: "phone_taken" }, 409);
    return json({ phone, verified: true });
  }

  if (input.action === "reset") {
    const password = String(input.password ?? "");
    if (password.length < 6) return json({ error: "weak_password" }, 400);
    // Yalnızca bu numarayı SMS ile doğrulamış (ve hâlâ kullanan) hesap: doğrulanmamış numarayla hesap ele geçirilemez
    const { data: uid, error } = await admin.rpc("phone_owner", { p: phone });
    if (error) return json({ error: "server" }, 500);
    if (!uid) return json({ error: "no_account" }, 404);
    const { error: updateError } = await admin.auth.admin.updateUserById(uid as string, { password });
    if (updateError) return json({ error: "server" }, 500);
    return json({ ok: true });
  }

  if (input.action === "session") {
    // SMS koduyla giriş ya da kayıt: numarayı doğrulamış hesaba oturum açılır. Hesap yoksa ve create istendiyse
    // (işletme adı girildi ya da davete katılındı) numarayla yeni hesap açılır. E-posta istenmez; iç e-posta rastgeledir.
    let { data: uid, error } = await admin.rpc("phone_owner", { p: phone });
    if (error) return json({ error: "server" }, 500);
    let isNew = false;
    if (!uid) {
      if (!input.create) {
        // Kayıtlı değil: bu numaraya gelmiş ekip davetleri de döner (uygulama "Katıl" ya da işletme adı sorar)
        const { data: invites } = await admin
          .from("team_invites")
          .select("id, businesses(name)")
          .eq("phone", phone)
          .order("created_at", { ascending: false });
        const list = (invites ?? []).map((i) => ({
          id: i.id as string,
          businessName: ((i as { businesses?: { name?: string } | null }).businesses?.name ?? "") as string,
        }));
        return json({ error: "no_account", invites: list }, 404);
      }
      const lang = typeof input.lang === "string" ? input.lang.slice(0, 5) : "tr";
      const created = await admin.auth.admin.createUser({
        // Tahmin edilemeyen iç adres: numaradan türetilseydi biri bu adresle önceden kayıt olup numarayı kilitleyebilirdi
        email: `${crypto.randomUUID()}@${PHONE_EMAIL_DOMAIN}`,
        email_confirm: true,
        password: crypto.randomUUID() + crypto.randomUUID(),
        // Numara burada yazılmaz: attach_verified_phone yazar (başka hesapta doğrulanmamış aynı numara varsa önce oradan kaldırır)
        user_metadata: { lang, phone_verified: true, email_verified: false },
      });
      if (created.error || !created.data.user) {
        console.log(`hesap acilamadi ${created.error?.message ?? ""}`);
        return json({ error: "server" }, 500);
      }
      uid = created.data.user.id;
      const attached = await admin.rpc("attach_verified_phone", { uid, p: phone });
      if (attached.error || attached.data === "taken") return json({ error: "server" }, 500);
      isNew = true;
    }
    const { data: user } = await admin.auth.admin.getUserById(uid as string);
    const email = user?.user?.email;
    if (!email) return json({ error: "server" }, 500);
    // Tek kullanımlık giriş anahtarı: uygulama bunu /auth/v1/verify ile oturuma çevirir (e-posta gönderilmez)
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash) return json({ error: "server" }, 500);
    return json({ tokenHash, isNew });
  }

  return json({ error: "action" }, 400);
});
