/**
 * Hesap ve bulut eşitleme (Supabase): e-posta + şifre ile kayıt/giriş, verinin sunucuda saklanması.
 * Ek bir kütüphane kullanılmaz; Supabase'in kimlik (GoTrue) ve tablo (PostgREST) uçlarına doğrudan istek atılır.
 * VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY tanımlı değilse uygulama yalnızca bu cihazda çalışır.
 */

import { defaultDialCode } from "./countries";
import { Capacitor } from "@capacitor/core";
import { getLanguage, t } from "./i18n";

const URL_BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
const ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

export const cloudEnabled = URL_BASE !== "" && ANON !== "";

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Erişim anahtarının bitiş zamanı (ms) */
  expiresAt: number;
  userId: string;
  email: string;
}

export class CloudError extends Error {
  constructor(
    /** invalid_credentials | no_account | email_taken | phone_taken | too_many_attempts | weak_password | email_not_confirmed | network | unknown */
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const SESSION_KEY = "hesabim:auth";

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* depolama kapalıysa oturum yalnızca bellekte kalır */
  }
}

async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<Response> {
  const { token, headers, ...rest } = init;
  try {
    return await fetch(`${URL_BASE}${path}`, {
      ...rest,
      headers: {
        apikey: ANON,
        Authorization: `Bearer ${token ?? ANON}`,
        "Content-Type": "application/json",
        ...headers,
      },
    });
  } catch {
    throw new CloudError("network", "network");
  }
}

interface AuthBody {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id: string; email?: string; phone?: string; app_metadata?: { phone_verified?: string } };
  error_code?: string;
  msg?: string;
  error_description?: string;
  message?: string;
}

/** Telefonla (SMS koduyla) açılan hesabın iç e-postası: numaradan üretilir, kullanıcıya gösterilmez */
const PHONE_EMAIL_DOMAIN = "@tel.hesabimmuhasebe.com";
export const isPhoneAccountEmail = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(PHONE_EMAIL_DOMAIN);
/**
 * Ekranda gösterilecek kimlik. Sunucu, telefonla açılan hesaplarda iç e-posta yerine SMS ile doğrulanmış numarayı
 * döndürür; iç adres yine de gelirse (numarası doğrulanmamış) gösterilmez.
 */
export const displayIdentity = (email: string | null | undefined): string =>
  isPhoneAccountEmail(email) ? "—" : ltrText(email ?? "");

/**
 * Telefon numarası ve e-posta sağdan sola dillerde (Arapça) de soldan sağa yazılır: "+966552104471" Arapça metin
 * içinde "966552104471+" görünmesin. Metin, yönü ayrı tutulan bir parça olarak işaretlenir (görünmez karakterler).
 */
export const ltrText = (s: string): string => (s ? `\u2066${s}\u2069` : s);

function toSession(body: AuthBody, fallbackEmail: string): Session | null {
  if (!body.access_token || !body.refresh_token || !body.user) return null;
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
    userId: body.user.id,
    // Telefonla açılan hesapta e-posta yoktur; giriş kimliği olarak +90… biçiminde telefon tutulur
    // Telefonla açılan hesapta kimlik, sunucunun yazdığı doğrulanmış numaradır
    email: isPhoneAccountEmail(body.user.email)
      ? body.user.app_metadata?.phone_verified ?? ""
      : body.user.email
        ? body.user.email
        : body.user.phone
        ? `+${body.user.phone.replace(/^\+/, "")}`
        : fallbackEmail,
  };
}

/** Giriş kimliği e-posta mı (değilse telefon numarasıdır) */
export const isEmailLogin = (id: string) => id.includes("@");

/** Giriş kimliğini Supabase'in beklediği alana koyar: e-posta (telefonla girişte sunucu çevirir) */
function loginBody(id: string): { email: string } {
  return { email: id.trim() };
}

/** Telefon başka bir hesapta kayıtlıysa veritabanı kaydı reddeder (phone-security.sql); Supabase bunu genel hata olarak döndürür */
function phoneError(body: AuthBody, phone: string | undefined): CloudError {
  const e = authError(body);
  const rejected = ["database error", "updating user", "unexpected_failure"].some((m) => e.message.includes(m));
  return phone && rejected ? new CloudError("phone_taken", e.message) : e;
}

function authError(body: AuthBody): CloudError {
  const text = `${body.error_code ?? ""} ${body.msg ?? ""} ${body.error_description ?? ""} ${body.message ?? ""}`.toLowerCase();
  // Aynı adrese 60 sn içinde ikinci kez kod istendi: kod zaten gönderilmiştir ("…request this after 27 seconds")
  if (text.includes("request this after")) return new CloudError("code_recently_sent", text);
  // Sunucunun saatlik e-posta sınırı doldu: kod gönderilemedi
  if (text.includes("rate limit") || text.includes("over_email_send_rate_limit")) return new CloudError("email_busy", text);
  // Supabase adresi geçersiz buldu (ör. alan adı hatalı)
  if (text.includes("validate email") || text.includes("email_address_invalid")) return new CloudError("invalid_email", text);
  if (text.includes("already") || text.includes("registered")) return new CloudError("email_taken", text);
  if (text.includes("not confirmed")) return new CloudError("email_not_confirmed", text);
  if (text.includes("different from the old")) return new CloudError("same_password", text);
  if (text.includes("password") && (text.includes("weak") || text.includes("least") || text.includes("short")))
    return new CloudError("weak_password", text);
  if (text.includes("invalid") || text.includes("credentials")) return new CloudError("invalid_credentials", text);
  return new CloudError("unknown", text);
}

/** Telefon numarasını uluslararası biçime (+90…, +49…) çevirir; geçersizse null */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  // Başında + yoksa telefonun bölgesinin alan kodu eklenir
  const dial = defaultDialCode();
  const plus = digits.startsWith("+") ? digits : digits.startsWith("0") ? `+${dial}${digits.slice(1)}` : `+${dial}${digits}`;
  return /^\+\d{10,15}$/.test(plus) ? plus : null;
}

/**
 * Yeni hesap: e-posta ve şifre; ad ve telefon hesabın bilgilerine yazılır (telefon, telefonla girişte kullanılır).
 * Doğrulama kodu e-postaya gider; oturum dönmezse "pending".
 */
export async function signUp(
  email: string,
  password: string,
  info: { name?: string; phone?: string } = {},
): Promise<Session | "pending"> {
  const data = { ...info, lang: getLanguage() };
  const res = await call("/auth/v1/signup", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password, data }),
  });
  const body = (await res.json().catch(() => ({}))) as AuthBody & { identities?: unknown[] };
  if (!res.ok) throw phoneError(body, info.phone);
  // Bu e-posta zaten bir hesapta kayıtlıysa Supabase kod göndermez; kimlik listesi boş döner
  if (Array.isArray((body as { identities?: unknown[] }).identities) && (body as { identities?: unknown[] }).identities!.length === 0) {
    throw new CloudError("email_taken", "email taken");
  }
  const session = toSession(body, email.trim());
  if (!session) return "pending";
  // Oturum burada kaydedilmez: kayıt akışı (şifre adımı) bitince kaydedilir.
  // Kullanıcı yarıda bırakırsa uygulama bilmediği geçici şifreyle açılmaz.
  return session;
}

/**
 * Giriş: e-posta ile doğrudan; telefon ile sunucu (phone-login) numarayı hesabın e-postasına çevirip şifreyle girer.
 * Hangi bilginin yanlış olduğu söylenmez.
 */
export async function signIn(id: string, password: string): Promise<Session> {
  const byPhone = !isEmailLogin(id);
  const res = byPhone
    ? await call("/functions/v1/phone-login", {
        method: "POST",
        body: JSON.stringify({ phone: normalizePhone(id) ?? id, password }),
      })
    : await call("/auth/v1/token?grant_type=password", {
        method: "POST",
        body: JSON.stringify({ email: id.trim(), password }),
      });
  const body = (await res.json().catch(() => ({}))) as AuthBody;
  if (byPhone && res.status === 429) throw new CloudError("too_many_attempts", "too many");
  if (byPhone && res.status === 401 && (body as { error?: string }).error === "no_account") throw new CloudError("no_account", "no account");
  if (!res.ok) throw byPhone && res.status === 401 ? new CloudError("invalid_credentials", "invalid") : authError(body);
  const session = toSession(body, id.trim());
  if (!session) throw new CloudError("unknown", "no session");
  saveSession(session);
  return session;
}

export function signOut() {
  const session = loadSession();
  saveSession(null);
  if (session) void call("/auth/v1/logout", { method: "POST", token: session.accessToken }).catch(() => undefined);
}

/** Şifre sıfırlama: e-posta bağlantısı gönderir (bağlantı uygulamaya geri döner) */
export async function sendResetEmail(email: string): Promise<void> {
  const res = await call("/auth/v1/recover", { method: "POST", body: JSON.stringify({ email }) });
  if (!res.ok) throw authError((await res.json().catch(() => ({}))) as AuthBody);
}

/** Geçerli bir oturumla şifreyi değiştirir (kurtarma bağlantısı ya da SMS doğrulaması sonrası) */
export async function setPassword(accessToken: string, password: string): Promise<void> {
  const res = await call("/auth/v1/user", {
    method: "PUT",
    token: accessToken,
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw authError((await res.json().catch(() => ({}))) as AuthBody);
}

/** E-posta bağlantısıyla dönüldüyse adresteki kurtarma belirtecini okur (#access_token=…&type=recovery) */
/** Şifre yenileme e-postasındaki 6 haneli kodu doğrular; geçerliyse şifreyi değiştirmek için geçici anahtar döner */
export async function verifyRecoveryCode(email: string, code: string): Promise<string | "invalid"> {
  const res = await call("/auth/v1/verify", {
    method: "POST",
    body: JSON.stringify({ type: "recovery", email: email.trim(), token: code.trim() }),
  });
  const body = (await res.json().catch(() => ({}))) as AuthBody;
  return res.ok && body.access_token ? body.access_token : "invalid";
}

export function readRecoveryToken(): string | null {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  if (hash.get("type") !== "recovery") return null;
  return hash.get("access_token");
}

/** Süresi dolmak üzere olan oturumu yeniler; yenilenemiyorsa oturumu kapatır (null) */
/** Aynı anda tek yenileme: birden fazla istek aynı yenileme belirtecini harcamasın */
let refreshing: Promise<Session | null> | null = null;

async function fresh(session: Session): Promise<Session | null> {
  // Başka bir istek ya da sekme oturumu zaten yenilediyse kayıtlı yeni oturum kullanılır
  const stored = loadSession();
  if (stored && stored.userId === session.userId && stored.refreshToken !== session.refreshToken && stored.expiresAt - Date.now() > 60_000) return stored;
  if (session.expiresAt - Date.now() > 60_000) return session;
  if (!refreshing) {
    refreshing = refreshSession(session).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function refreshSession(session: Session): Promise<Session | null> {
  const res = await call("/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });
  if (!res.ok) {
    if (res.status === 409) {
      // Eşzamanlı yenileme: diğer istek yeni oturumu kaydetmiş olabilir; oturum silinmez
      await new Promise((r) => setTimeout(r, 1500));
      const latest = loadSession();
      return latest && latest.userId === session.userId && latest.expiresAt - Date.now() > 60_000 ? latest : null;
    }
    // Oturum yalnızca sunucu gerçekten geçersiz dediğinde (400/401) silinir.
    // Ama bu arada başka bir istek oturumu yenileyip kaydettiyse (eski belirteç "zaten kullanıldı") yeni oturum kullanılır.
    if (res.status === 400 || res.status === 401) {
      const latest = loadSession();
      if (latest && latest.userId === session.userId && latest.refreshToken !== session.refreshToken) return latest;
      saveSession(null);
      return null;
    }
    // Sunucu geçici olarak yanıt veremedi (5xx, 429): oturum geçerli; işlem hata olarak döner, giriş ekranına atılmaz
    throw new CloudError("network", `refresh ${res.status}`);
  }
  const next = toSession((await res.json()) as AuthBody, session.email);
  if (next) saveSession(next);
  return next;
}

export interface RemoteData {
  data: Record<string, unknown>;
  updatedAt: string;
}

/** Sunucudaki veriyi getirir; hiç kaydedilmemişse null. Oturum bittiyse "expired".
 *  businessId verilirse kişinin kendi verisi yerine ortak işletme verisi okunur. */
/**
 * Satın almayı sunucuda Apple'a doğrulatır; onaylanan planı döner. transactionId verilmezse
 * sunucu hesabın kayıtlı son işlemini kullanır (geri yükleme ve yenileme). Hata olursa sebebi döner.
 */
export async function verifyPurchase(
  session: Session,
  transactionId?: string,
): Promise<{ plan: string; expiresAt: string } | { error: string } | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/functions/v1/verify-purchase", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify(transactionId ? { transactionId } : {}),
  });
  const body = (await res.json().catch(() => null)) as
    | { plan?: string; expiresAt?: string; error?: string; reason?: string }
    | null;
  if (res.ok && body?.plan && body.expiresAt) return { plan: body.plan, expiresAt: body.expiresAt };
  return { error: body?.error ? `${body.error}${body.reason ? ` (${body.reason})` : ""}` : `http_${res.status}` };
}

/**
 * Apple Ads kaynak jetonunu sunucuya iletir (ad-attribution). "done": sunucu Apple'dan cevabı aldı ve kaydetti
 * (reklamdan gelmemiş olsa da); "retry": oturum, ağ ya da Apple geçici olarak yanıt vermedi, sonra yeniden denenir.
 */
export async function sendAdAttribution(session: Session, token: string, version: string): Promise<"done" | "retry"> {
  const s = await fresh(session);
  if (!s) return "retry";
  const res = await call("/functions/v1/ad-attribution", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ token, appVersion: version }),
  });
  return res.ok ? "done" : "retry";
}

/** Satın alma denemesi kaydı (public.purchase_events): denemenin sonucu ve vazgeçenin isteğe bağlı cevabı */
export interface PurchaseEventRow {
  event: string;
  product?: string;
  detail?: string;
  reason?: string;
  note?: string;
  platform: string;
  app_version: string;
}

/**
 * Satın alma denemesini hesaba bağlı kaydeder (yalnızca ekleme; uygulama geri okumaz). Oturum yoksa ya da
 * sunucuya ulaşılamazsa sessizce atlanır: satın alma akışını hiçbir zaman bekletmez ya da bozmaz.
 */
export async function logPurchaseEvent(row: PurchaseEventRow): Promise<void> {
  try {
    const session = loadSession();
    if (!session) return;
    const s = await fresh(session);
    if (!s) return;
    await call("/rest/v1/purchase_events", {
      method: "POST",
      token: s.accessToken,
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ ...row, user_id: s.userId }),
    });
  } catch {
    // Kayıt yalnızca ölçüm içindir; hata kullanıcıya yansımaz
  }
}

/**
 * Ekip üyesi için: işletme sahibinin paketi süresi dolmuş görünüyorsa sunucu sahibin aboneliğini Apple'a
 * yeniden sorar (sahip uygulamayı açmadan yenilenen abonelik üyelere de yansısın). Plan ya da null döner.
 */
export async function refreshOwnerPlan(session: Session, businessId: string): Promise<string | null> {
  const s = await fresh(session);
  if (!s) return null;
  const res = await call("/functions/v1/verify-purchase", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ ownerOf: businessId }),
  });
  const body = (await res.json().catch(() => null)) as { plan?: string } | null;
  return res.ok && typeof body?.plan === "string" ? body.plan : null;
}

/**
 * Hesabın sunucudaki planını okur. Kayıt yoksa ya da süresi dolmuşsa "free" döner;
 * süresi dolmuş bir ücretli kayıt varsa expired true olur (yenilenmiş olabilir, tekrar doğrulanır).
 * Oturum bittiyse "expired", bağlantı yoksa null döner.
 */
export async function fetchPlan(
  session: Session,
): Promise<{ plan: string; expired: boolean; expiresAt: string | null; productId: string | null } | "expired" | null> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call(`/rest/v1/entitlements?select=plan,expires_at,product_id&user_id=eq.${s.userId}`, {
    token: s.accessToken,
  });
  if (res.status === 401) return "expired";
  if (!res.ok) return null;
  const rows = (await res.json()) as { plan: string; expires_at: string | null; product_id?: string | null }[];
  const row = rows[0];
  const productId = row?.product_id ?? null;
  if (!row || row.plan === "free" || !row.expires_at) return { plan: "free", expired: false, expiresAt: null, productId: null };
  if (new Date(row.expires_at).getTime() <= Date.now()) return { plan: "free", expired: true, expiresAt: row.expires_at, productId };
  return { plan: row.plan, expired: false, expiresAt: row.expires_at, productId };
}

/** Hesap bilgileri: ad, telefon (kayıtta girilen) ve e-postanın doğrulanıp doğrulanmadığı */
export interface AccountProfile {
  name: string;
  /** Hesabın telefonu (+90…); telefonla girişte kullanılır */
  phone: string;
  /** Telefon SMS koduyla doğrulandı mı (numara sonradan değiştiyse hayır) */
  phoneVerified: boolean;
  emailConfirmed: boolean;
  /** Girişte kullanılan e-posta */
  loginEmail: string;
}

export async function getAccountProfile(session: Session): Promise<AccountProfile | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/auth/v1/user", { token: s.accessToken });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const user = (await res.json()) as {
    email?: string | null;
    email_confirmed_at?: string | null;
    user_metadata?: { name?: string; phone?: string };
    app_metadata?: { phone_verified?: string; email_unverified?: boolean };
  };
  const phone = user.user_metadata?.phone ?? "";
  return {
    name: user.user_metadata?.name ?? "",
    phone,
    phoneVerified: phone !== "" && user.app_metadata?.phone_verified === phone,
    // "Confirm email" kapalıyken Supabase yeni hesabı onaylı sayar; gerçekte doğrulanmadıysa sunucu email_unverified işaretler
    // Telefonla açılan hesabın iç e-postası gösterilmez: "E-posta eklenmedi" görünür
    emailConfirmed:
      !!user.email && !isPhoneAccountEmail(user.email) && !!user.email_confirmed_at && user.app_metadata?.email_unverified !== true,
    loginEmail: isPhoneAccountEmail(user.email) ? "" : user.email ?? "",
  };
}

/** E-postaların (doğrulama, şifre yenileme) gönderileceği dil hesaba yazılır; aynı dil tekrar gönderilmez */
export async function syncAccountLanguage(session: Session, lang: string): Promise<void> {
  const key = `hesabim:account-lang:${session.userId}`;
  try {
    if (localStorage.getItem(key) === lang) return;
  } catch {
    // Depolama kapalıysa her açılışta bir kez gönderilir
  }
  const s = await fresh(session);
  if (!s) return;
  const res = await call("/auth/v1/user", {
    method: "PUT",
    token: s.accessToken,
    body: JSON.stringify({ data: { lang } }),
  });
  if (!res.ok) return;
  try {
    localStorage.setItem(key, lang);
  } catch {
    // önemsiz
  }
}

/** Hesaba yeni e-posta ekler; adrese doğrulama kodu gider (e-posta değişikliği şablonu) */
export async function startAddEmail(session: Session, email: string): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/auth/v1/user", { method: "PUT", token: s.accessToken, body: JSON.stringify({ email: email.trim() }) });
  if (res.status === 401) return "expired";
  if (!res.ok) throw authError((await res.json().catch(() => ({}))) as AuthBody);
  return true;
}

/** E-posta değişikliğinde yeni adrese gelen kodu doğrular */
export async function confirmEmailChange(session: Session, email: string, code: string): Promise<boolean | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/auth/v1/verify", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ type: "email_change", email: email.trim(), token: code.trim() }),
  });
  return res.ok;
}

/** Ad ve telefonu hesabın bilgilerine yazar */
export async function updateAccountProfile(session: Session, name: string): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/auth/v1/user", {
    method: "PUT",
    token: s.accessToken,
    // Yalnızca ad yazılır: telefon SMS ile doğrulanarak sunucuda değiştirilir (eski numara geri yazılmasın)
    body: JSON.stringify({ data: { name } }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw authError((await res.json().catch(() => ({}))) as AuthBody);
  return true;
}

/**
 * SMS doğrulamasından sonra: numara başka bir hesapta doğrulanmış mı?
 * idToken Firebase'in verdiği belirteçtir; numara sunucuda bu belirteçten okunur.
 */
export async function checkVerifiedPhone(idToken: string): Promise<{ phone: string; taken: boolean }> {
  const res = await call("/functions/v1/phone-verify", { method: "POST", body: JSON.stringify({ idToken, action: "check" }) });
  if (!res.ok) throw new CloudError(res.status === 401 ? "invalid_credentials" : "unknown", String(res.status));
  return (await res.json()) as { phone: string; taken: boolean };
}

/** Telefon numarasına gelmiş ekip daveti */
export interface TeamInvite {
  id: string;
  businessName: string;
  /** Giriş yapmış kişinin davetlerinde: katılınca bu işletmeye geçilir */
  businessId?: string;
}

/**
 * SMS koduyla giriş ya da kayıt. Numarayı doğrulamış hesaba oturum açılır. Hesap yoksa: create verilmediyse
 * { noAccount, invites } döner (numaraya gelmiş ekip davetleriyle); create ile numarayla yeni hesap açılır.
 */
export async function smsSession(
  idToken: string,
  create: boolean,
): Promise<{ session: Session; isNew: boolean } | { noAccount: true; invites: TeamInvite[] }> {
  const res = await call("/functions/v1/phone-verify", {
    method: "POST",
    body: JSON.stringify({ idToken, action: "session", create, lang: getLanguage() }),
  });
  if (res.status === 404) {
    const body = (await res.json().catch(() => ({}))) as { invites?: TeamInvite[] };
    return { noAccount: true, invites: Array.isArray(body.invites) ? body.invites : [] };
  }
  // Kod hatalı ya da süresi dolmuşsa ayrı bir hata: "şifre hatalı" yerine kodun yeniden istenmesi söylenir
  if (res.status === 401) throw new CloudError("invalid_sms_code", "token");
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const { tokenHash, isNew } = (await res.json()) as { tokenHash: string; isNew: boolean };
  const verify = await call("/auth/v1/verify", {
    method: "POST",
    body: JSON.stringify({ type: "magiclink", token_hash: tokenHash }),
  });
  const body = (await verify.json().catch(() => ({}))) as AuthBody;
  const session = verify.ok ? toSession(body, "") : null;
  if (!session) throw new CloudError("unknown", "no session");
  return { session, isNew };
}

/**
 * Numaraya WhatsApp'tan 6 haneli giriş kodu gönderir (onaylı "hesabim_giris_kodu" şablonu).
 * Sunucu sınırları: aynı numaraya dakikada 1, saatte en fazla 5 kod.
 */
/**
 * WhatsApp ile giriş kodu ister. smsFallback: çağıran Google SMS yedeğini destekliyorsa true; o zaman sunucu WhatsApp
 * sınırı dolmak üzereyken kod göndermeyip "use_sms" der (eski sürümler bu alanı göndermez, onlar için davranış aynıdır).
 */
export async function sendWaCode(phone: string, smsFallback = false): Promise<Response> {
  return call("/functions/v1/phone-verify", {
    method: "POST",
    body: JSON.stringify({ action: "wa-send", phone, lang: getLanguage(), ...(smsFallback ? { sms: true } : {}) }),
  });
}

/** Sunucudaki bir fonksiyonu (rpc) çağırır; oturum düştüyse "expired" */
async function rpc<T>(session: Session, name: string, args: Record<string, unknown> = {}): Promise<T | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call(`/rest/v1/rpc/${name}`, { method: "POST", token: s.accessToken, body: JSON.stringify(args) });
  if (res.status === 401) return "expired";
  const text = await res.text();
  if (!res.ok) {
    if (text.includes("ekip_siniri")) throw new CloudError("team_limit", text);
    throw new CloudError("unknown", String(res.status));
  }
  return (text ? JSON.parse(text) : null) as T;
}

/** Giriş yapmış kişinin numarasına gelmiş ekip davetleri */
export async function myInvites(session: Session): Promise<TeamInvite[] | "expired"> {
  const r = await rpc<{ id: string; business_id: string; business_name: string }[]>(session, "my_invites");
  return r === "expired" ? r : (r ?? []).map((i) => ({ id: i.id, businessName: i.business_name, businessId: i.business_id }));
}
/** Daveti kabul eder: yetkilinin işletmesine üye olunur (ekip sınırı doluysa team_limit) */
export const acceptInvite = (session: Session, id: string) => rpc<null>(session, "accept_invite", { inv: id });
/** Daveti reddeder: davet silinir, yetkilinin bekleyen davetlerinden kalkar */
export const declineInvite = (session: Session, id: string) => rpc<null>(session, "decline_invite", { inv: id });
/** Yetkili: çalışanını telefon numarasıyla ekibe davet eder */
export const inviteMember = (session: Session, businessId: string, phone: string) =>
  rpc<null>(session, "invite_member", { biz: businessId, p: phone });
export interface SentInvite {
  id: string;
  phone: string;
  business_name: string;
}
/** Yetkili: gönderdiği ve henüz kabul edilmemiş davetler */
export const sentInvites = (session: Session) => rpc<SentInvite[]>(session, "my_sent_invites");
export const cancelInvite = (session: Session, id: string) => rpc<null>(session, "cancel_invite", { inv: id });

/** Doğrulanan numarayı hesaba yazar; numara başka bir hesapta doğrulanmışsa phone_taken */
export async function attachVerifiedPhone(session: Session, idToken: string): Promise<string | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/functions/v1/phone-verify", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ idToken, action: "attach" }),
  });
  if (res.status === 409) throw new CloudError("phone_taken", "taken");
  if (res.status === 401) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (body.error === "expired") return "expired";
    throw new CloudError("invalid_credentials", "token");
  }
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return ((await res.json()) as { phone: string }).phone;
}

/** Menüden e-posta doğrulaması: adrese 6 haneli kod gönderir (yeni hesap açılmaz) */
export async function sendEmailVerifyCode(email: string): Promise<void> {
  const res = await call("/auth/v1/otp", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), create_user: false }),
  });
  if (!res.ok) throw authError((await res.json().catch(() => ({}))) as AuthBody);
}

/** Menüden e-posta doğrulaması: kodu doğrular ve hesaptaki "doğrulanmadı" işaretini kaldırır */
export async function confirmEmailVerify(email: string, code: string): Promise<boolean> {
  const res = await call("/auth/v1/verify", {
    method: "POST",
    body: JSON.stringify({ type: "email", email: email.trim(), token: code.trim() }),
  });
  if (!res.ok) return false;
  const body = (await res.json().catch(() => ({}))) as AuthBody;
  if (!body.access_token) return false;
  const mark = await call("/functions/v1/email-verified", { method: "POST", token: body.access_token, body: "{}" });
  return mark.ok;
}

/** Şifremi unuttum (telefon): SMS ile doğrulanan numaranın hesabına yeni şifre yazar */
export async function resetPasswordByPhone(idToken: string, password: string): Promise<void> {
  const res = await call("/functions/v1/phone-verify", {
    method: "POST",
    body: JSON.stringify({ idToken, action: "reset", password }),
  });
  if (res.status === 404) throw new CloudError("no_account", "no account");
  if (res.status === 400) throw new CloudError("weak_password", "weak");
  if (!res.ok) throw new CloudError("unknown", String(res.status));
}

/** Şifre değiştirme: önce mevcut şifre doğrulanır (oturum değiştirilmeden), sonra yeni şifre yazılır */
export async function changePassword(session: Session, current: string, next: string): Promise<true | "expired"> {
  const check = await call("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ ...loginBody(session.email), password: current }),
  });
  if (!check.ok) throw authError((await check.json().catch(() => ({}))) as AuthBody);
  const s = await fresh(session);
  if (!s) return "expired";
  await setPassword(s.accessToken, next);
  return true;
}

/** Sunucudaki verinin güncelleme zamanı; veri indirilmeden yalnızca değişiklik kontrolü için kullanılır */
export async function pullStamp(session: Session, businessId?: string | null): Promise<string | null | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const path = businessId
    ? `/rest/v1/business_data?select=updated_at&business_id=eq.${businessId}`
    : `/rest/v1/user_data?select=updated_at&user_id=eq.${s.userId}`;
  const res = await call(path, { token: s.accessToken });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { updated_at: string }[];
  return rows.length ? rows[0].updated_at : null;
}

export async function pull(session: Session, businessId?: string | null): Promise<RemoteData | null | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const path = businessId
    ? `/rest/v1/business_data?select=data,updated_at&business_id=eq.${businessId}`
    : `/rest/v1/user_data?select=data,updated_at&user_id=eq.${s.userId}`;
  const res = await call(path, { token: s.accessToken });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { data: Record<string, unknown>; updated_at: string }[];
  return rows.length ? { data: rows[0].data, updatedAt: rows[0].updated_at } : null;
}

/** Veriyi sunucuya yazar; sunucunun verdiği güncelleme zamanını döndürür */
export async function push(session: Session, data: Record<string, unknown>, businessId?: string | null): Promise<string | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const body = businessId
    ? { path: "/rest/v1/business_data?on_conflict=business_id", row: { business_id: businessId, data, updated_at: new Date().toISOString() } }
    : { path: "/rest/v1/user_data?on_conflict=user_id", row: { user_id: s.userId, data, updated_at: new Date().toISOString() } };
  const res = await call(body.path, {
    method: "POST",
    token: s.accessToken,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify(body.row),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { updated_at: string }[];
  return rows[0]?.updated_at ?? new Date().toISOString();
}

/**
 * Veriyi yalnızca sunucudaki veri hâlâ "expectedAt" zamanındaki haliyse yazar (araya başka telefon girmediyse).
 * Araya başka bir yazma girdiyse "conflict" döner; çağıran taraf yeni veriyi alıp birleştirir ve yeniden dener.
 */
export async function pushIfUnchanged(
  session: Session,
  data: Record<string, unknown>,
  expectedAt: string,
  businessId?: string | null,
): Promise<string | "expired" | "conflict"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const at = encodeURIComponent(expectedAt);
  const path = businessId
    ? `/rest/v1/business_data?business_id=eq.${businessId}&updated_at=eq.${at}`
    : `/rest/v1/user_data?user_id=eq.${s.userId}&updated_at=eq.${at}`;
  const res = await call(path, {
    method: "PATCH",
    token: s.accessToken,
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ data, updated_at: new Date().toISOString() }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { updated_at: string }[];
  return rows.length ? rows[0].updated_at : "conflict";
}

/* ---------- Bağlı cihazlar ---------- */

export interface DeviceInfo {
  deviceId: string;
  label: string;
  lastSeen: string;
}

const DEVICE_KEY = "hesabim:device";

/** Bu tarayıcıya özgü kimlik; ilk açılışta üretilir */
export function currentDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "memory";
  }
}

/** "iPhone · Safari", "Android · Chrome" gibi kısa bir cihaz adı */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const platform = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Macintosh/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : t("Bilinmeyen cihaz");
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox|FxiOS/.test(ua)
      ? "Firefox"
      : /CriOS|Chrome/.test(ua)
        ? "Chrome"
        : /Safari/.test(ua)
          ? "Safari"
          : "";
  // Paket içi uygulama, ana ekran uygulaması ve tarayıcı birbirinden ayrılır
  const mode = Capacitor.isNativePlatform()
    ? t("Uygulama")
    : (navigator as Navigator & { standalone?: boolean }).standalone
      ? t("Ana ekran")
      : browser;
  return mode ? `${platform} · ${mode}` : platform;
}

/** Hesabın bir cihazını listeden kaldırır (kendi cihazı dışındakiler için) */
export async function removeDevice(session: Session, deviceId: string): Promise<boolean | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call(
    `/rest/v1/user_devices?user_id=eq.${s.userId}&device_id=eq.${encodeURIComponent(deviceId)}`,
    { method: "DELETE", token: s.accessToken },
  );
  if (res.status === 401) return "expired";
  return res.ok;
}

/** Erişim belirtecinin oturum kimliği (session_id); cihaz sınırı bu oturuma göre uygulanır */
function sessionIdOf(accessToken: string): string | null {
  try {
    const part = accessToken.split(".")[1] ?? "";
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    const sid = (JSON.parse(json) as { session_id?: unknown }).session_id;
    return typeof sid === "string" ? sid : null;
  } catch {
    return null;
  }
}

/**
 * Bu cihazın açık olduğunu sunucuya bildirir. Paketin cihaz sınırı doluysa bu cihaz reddedilir ve "limit" döner.
 */
export async function heartbeat(session: Session): Promise<void | "expired" | "limit"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/register_device", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({
      p_device_id: currentDeviceId(),
      p_label: deviceLabel(),
      p_session_id: sessionIdOf(s.accessToken),
    }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const result = (await res.json().catch(() => null)) as string | null;
  if (result === "kicked") return "expired";
  if (result === "limit") return "limit";
}

/** Cihaz sınırı nedeniyle çıkış yapıldığında giriş ekranında gösterilecek uyarı */
export const DEVICE_LIMIT_NOTICE_KEY = "hesabim:notice";

/** Hesabın tüm cihazları, en son görülen önce */
export async function listDevices(session: Session): Promise<DeviceInfo[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call(
    `/rest/v1/user_devices?select=device_id,label,last_seen&user_id=eq.${s.userId}&order=last_seen.desc`,
    { token: s.accessToken },
  );
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { device_id: string; label: string; last_seen: string }[];
  return rows.map((r) => ({ deviceId: r.device_id, label: r.label, lastSeen: r.last_seen }));
}

export interface FoundBusiness {
  id: string;
  name: string;
}

/** Yetkilinin e-postasıyla işletmeyi bulur (şifre gerekmez) */
export async function findBusinessByOwnerEmail(session: Session, email: string): Promise<FoundBusiness[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/find_business_by_owner_email", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ owner_email: email.trim() }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return (await res.json()) as FoundBusiness[];
}

/** Bu işletmeye katılma isteği gönderir; yetkili onaylayana kadar bekler */
export async function requestJoin(session: Session, businessId: string): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/join_requests", {
    method: "POST",
    token: s.accessToken,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ business_id: businessId, requester_id: s.userId }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return true;
}

export interface PendingRequest {
  request_id: string;
  business_id: string;
  business_name: string;
  requester_email: string;
  created_at: string;
}

/** Yetkili olunan işletmelere gelen bekleyen katılma istekleri */
export async function listPendingRequests(session: Session): Promise<PendingRequest[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/pending_requests", {
    method: "POST",
    token: s.accessToken,
    body: "{}",
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return (await res.json()) as PendingRequest[];
}

/**
 * İsteği onaylar ya da reddeder; paketin ekip sınırı doluysa sunucu onaylamaz ("limit").
 * only: onayda üyenin göreceği işletmeler (verilmezse yetkilinin tüm işletmeleri)
 */
export async function decideJoin(
  session: Session,
  requestId: string,
  approve: boolean,
  only?: string[],
): Promise<true | "expired" | "limit"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/decide_join", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify(only ? { req: requestId, approve, chosen: only } : { req: requestId, approve }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (text.includes("ekip_siniri")) return "limit";
    throw new CloudError("unknown", String(res.status));
  }
  return true;
}

/** Hesabın sahibi olduğu bir işletme yoksa, verilen adla sunucuda bir tane oluşturur */
export async function ensureOwnerBusiness(session: Session, name: string): Promise<void | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const list = await call(`/rest/v1/businesses?select=id&owner_id=eq.${s.userId}&limit=1`, { token: s.accessToken });
  if (list.status === 401) return "expired";
  if (!list.ok) throw new CloudError("unknown", String(list.status));
  const rows = (await list.json()) as { id: string }[];
  if (rows.length > 0) return;
  const res = await call("/rest/v1/businesses", {
    method: "POST",
    token: s.accessToken,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ name: name.trim() || "Hesabım", owner_id: s.userId }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
}

/** Kayıt sonrası e-postaya gelen kodu doğrular; başarılıysa oturum döner */
export async function verifySignupCode(email: string, code: string, save = true): Promise<Session | "invalid"> {
  const res = await call("/auth/v1/verify", {
    method: "POST",
    body: JSON.stringify({ type: "signup", email: email.trim(), token: code.trim() }),
  });
  const body = (await res.json().catch(() => ({}))) as AuthBody;
  if (!res.ok) return "invalid";
  const session = toSession(body, email.trim());
  if (!session) return "invalid";
  if (save) saveSession(session);
  return session;
}

/** Doğrulama kodunu e-postaya yeniden gönderir */
export async function resendSignupCode(email: string): Promise<void> {
  const res = await call("/auth/v1/resend", {
    method: "POST",
    body: JSON.stringify({ type: "signup", email: email.trim() }),
  });
  if (!res.ok) throw authError((await res.json().catch(() => ({}))) as AuthBody);
}

export interface Membership {
  businessId: string;
  role: "owner" | "member";
}

/** Giriş yapan kişinin işletme üyeliği; yoksa null */
/** Ortak işletmenin sahibinin paketi (sınırlar buna göre uygulanır); bilinmiyorsa null */
export async function businessPlan(session: Session, businessId: string): Promise<string | null> {
  const s = await fresh(session);
  if (!s) return null;
  const res = await call("/rest/v1/rpc/business_plan", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ bid: businessId }),
  });
  if (!res.ok) return null;
  const plan = (await res.json().catch(() => null)) as string | null;
  return typeof plan === "string" ? plan : null;
}

export async function myMembership(session: Session): Promise<Membership | null | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/my_membership", { method: "POST", token: s.accessToken, body: "{}" });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { business_id: string; role: "owner" | "member" }[];
  return rows[0] ? { businessId: rows[0].business_id, role: rows[0].role } : null;
}

/** Son katılma isteğinin durumu: pending, approved, rejected ya da hiç yoksa null */
export async function myRequestStatus(session: Session): Promise<string | null | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/my_request_status", { method: "POST", token: s.accessToken, body: "{}" });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return ((await res.json()) as string | null) ?? null;
}

export interface ChangeNotice {
  id: string;
  message: string;
  created_at: string;
}

/** Sahibin okunmamış değişiklik bildirimleri */
export async function listChangeNotices(session: Session): Promise<ChangeNotice[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call(
    "/rest/v1/business_notifications?select=id,message,created_at&kind=eq.data_change&read=eq.false&order=created_at.desc&limit=50",
    { token: s.accessToken },
  );
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return (await res.json()) as ChangeNotice[];
}

/** Değişiklik bildirimlerini okundu olarak işaretler */
export async function markChangeNoticesRead(session: Session): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/business_notifications?kind=eq.data_change&read=eq.false", {
    method: "PATCH",
    token: s.accessToken,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ read: true }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return true;
}

/** Yetkili olarak yeni bir işletmeyi sunucuda oluşturur; ekip üyeleri otomatik üye olur. Yeni kimliği döndürür. */
export async function createBusiness(session: Session, name: string): Promise<string | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/businesses", {
    method: "POST",
    token: s.accessToken,
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ name: name.trim() || "Hesabım", owner_id: s.userId }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { id: string }[];
  return rows[0].id;
}

export interface MyBusiness {
  businessId: string;
  role: "owner" | "member";
  name: string;
}

/** Giriş yapan kişinin tüm işletmeleri (sahip ve üye olarak) */
export async function myBusinesses(session: Session): Promise<MyBusiness[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/my_businesses", { method: "POST", token: s.accessToken, body: "{}" });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  const rows = (await res.json()) as { business_id: string; role: "owner" | "member"; name: string }[];
  return rows.map((r) => ({ businessId: r.business_id, role: r.role, name: r.name }));
}

/** Üye değişikliklerini içerikleriyle sahibe bildirim olarak yazar */
export async function notifyChanges(session: Session, businessId: string, messages: string[]): Promise<void | "expired"> {
  if (messages.length === 0) return;
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/business_notifications", {
    method: "POST",
    token: s.accessToken,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ business_id: businessId, kind: "data_change", message: messages.join(" · ").slice(0, 900) }),
  });
  if (res.status === 401) return "expired";
}

export interface TeamRow {
  business_id: string;
  business_name: string;
  user_id: string;
  email: string;
  role: "owner" | "member";
}

/** Yetkilinin işletmelerindeki tüm kayıtlar (sahip ve üye satırları) */
export async function teamOverview(session: Session): Promise<TeamRow[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/team_overview", { method: "POST", token: s.accessToken, body: "{}" });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return (await res.json()) as TeamRow[];
}

/** Üyeye bu işletmeyi paylaşır ya da paylaşımı kaldırır */
export async function setBusinessShare(
  session: Session,
  businessId: string,
  userId: string,
  share: boolean,
): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = share
    ? await call("/rest/v1/business_members", {
        method: "POST",
        token: s.accessToken,
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({ business_id: businessId, user_id: userId, role: "member" }),
      })
    : await call(
        `/rest/v1/business_members?business_id=eq.${businessId}&user_id=eq.${userId}&role=eq.member`,
        { method: "DELETE", token: s.accessToken },
      );
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  // Kaldırma: sunucu hata vermese de gerçekten bir satır silinmiş mi kontrol edilir
  if (!share) {
    const check = await call(
      `/rest/v1/business_members?select=user_id&business_id=eq.${businessId}&user_id=eq.${userId}&role=eq.member`,
      { token: s.accessToken },
    );
    const rows = (await check.json().catch(() => [])) as unknown[];
    if (rows.length > 0) throw new CloudError("unknown", "paylaşım kaldırılamadı");
  }
  return true;
}

export interface TeamPerson {
  user_id: string;
  email: string;
}

/** Ekip üyeleri: onaylanmış katılmalar ve üyelikler (paylaşım kalksa da listede kalır) */
export async function teamPeople(session: Session): Promise<TeamPerson[] | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/team_people", { method: "POST", token: s.accessToken, body: "{}" });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return (await res.json()) as TeamPerson[];
}

/** Ekip üyesini siler: tüm paylaşımları kalkar, katılma kaydı reddedilmiş olur */
export async function removeTeamMember(session: Session, userId: string): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const del = await call(`/rest/v1/business_members?user_id=eq.${userId}&role=eq.member`, {
    method: "DELETE",
    token: s.accessToken,
  });
  if (del.status === 401) return "expired";
  if (!del.ok) throw new CloudError("unknown", String(del.status));
  const upd = await call(`/rest/v1/join_requests?requester_id=eq.${userId}&status=eq.approved`, {
    method: "PATCH",
    token: s.accessToken,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ status: "rejected" }),
  });
  if (!upd.ok) throw new CloudError("unknown", String(upd.status));
  return true;
}

/** Sahibin işletmesinin sunucudaki adını günceller (ekip listesinde görünen ad) */
export async function renameBusiness(session: Session, businessId: string, name: string): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call(`/rest/v1/businesses?id=eq.${businessId}`, {
    method: "PATCH",
    token: s.accessToken,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ name: name.trim() || "Hesabım" }),
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return true;
}

/** Üyeyse kendi üyeliğini kaldırır; sahipse işletmeyi sunucudan siler */
export async function leaveOrDeleteBusiness(session: Session, businessId: string): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const own = await call(`/rest/v1/businesses?select=id&id=eq.${businessId}&owner_id=eq.${s.userId}`, { token: s.accessToken });
  const owned = own.ok ? ((await own.json()) as unknown[]).length > 0 : false;
  if (owned) {
    const res = await call(`/rest/v1/businesses?id=eq.${businessId}`, { method: "DELETE", token: s.accessToken });
    if (res.status === 401) return "expired";
    if (!res.ok) throw new CloudError("unknown", String(res.status));
    return true;
  }
  const res = await call(`/rest/v1/business_members?business_id=eq.${businessId}&user_id=eq.${s.userId}&role=eq.member`, {
    method: "DELETE",
    token: s.accessToken,
  });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return true;
}

/** Giriş yapan kişinin hesabını ve tüm verisini siler */
/** Oturumdaki hesabın kendi numarası var mı (silme gibi işlemler için şifre yerine WhatsApp kodu) */
export async function ownerInfo(session: Session): Promise<{ hasPhone: boolean; masked?: string } | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/functions/v1/phone-verify", { method: "POST", token: s.accessToken, body: JSON.stringify({ action: "owner-info" }) });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return (await res.json()) as { hasPhone: boolean; masked?: string };
}

/** Hesabın kendi numarasına WhatsApp kodu gönderir */
export async function ownerSendCode(session: Session): Promise<true | "expired" | { error: string; seconds?: number }> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/functions/v1/phone-verify", { method: "POST", token: s.accessToken, body: JSON.stringify({ action: "owner-send", lang: getLanguage() }) });
  if (res.status === 401) return "expired";
  if (res.ok) return true;
  const body = (await res.json().catch(() => ({}))) as { error?: string; seconds?: number };
  return { error: body.error ?? "unknown", seconds: body.seconds };
}

/** Girilen kodu hesabın kendi numarasına göre doğrular */
export async function ownerCheckCode(session: Session, code: string): Promise<true | "invalid" | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/functions/v1/phone-verify", { method: "POST", token: s.accessToken, body: JSON.stringify({ action: "owner-check", code }) });
  if (res.status === 401) return "expired";
  if (res.ok) return true;
  return "invalid";
}

export async function deleteMyAccount(session: Session): Promise<true | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/delete_my_account", { method: "POST", token: s.accessToken, body: "{}" });
  if (res.status === 401) return "expired";
  if (!res.ok) throw new CloudError("unknown", String(res.status));
  return true;
}

/** Bu telefonun bildirim jetonunu hesaba kaydeder (aynı telefonda hesap değişirse jeton yeni hesaba geçer) */
export async function registerPushToken(
  session: Session,
  token: string,
  platform: "ios" | "android",
  lang: string,
  version: string,
): Promise<boolean | "expired"> {
  const s = await fresh(session);
  if (!s) return "expired";
  const res = await call("/rest/v1/rpc/register_push_token", {
    method: "POST",
    token: s.accessToken,
    body: JSON.stringify({ p_token: token, p_platform: platform, p_lang: lang, p_app_version: version }),
  });
  if (res.status === 401) return "expired";
  return res.ok;
}

/** Çıkışta bu telefonun bildirim jetonunu hesaptan siler (çıkış yapılan hesabın bildirimi bu telefona gelmesin) */
export async function removePushToken(session: Session, token: string): Promise<boolean> {
  const s = await fresh(session);
  if (!s) return false;
  const res = await call(`/rest/v1/push_tokens?token=eq.${encodeURIComponent(token)}`, {
    method: "DELETE",
    token: s.accessToken,
  });
  return res.ok;
}

/** Uygulama ayarı: zorunlu en düşük derleme numarası ve uygulama içi duyuru (oturum gerekmez) */
export async function fetchAppConfigData(): Promise<unknown> {
  if (!cloudEnabled) return null;
  const res = await call("/rest/v1/app_config?select=data&id=eq.1");
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => null)) as { data?: unknown }[] | null;
  return Array.isArray(rows) && rows[0] ? (rows[0].data ?? null) : null;
}
