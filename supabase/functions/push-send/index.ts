// Telefon bildirimi gönderimi (Firebase Cloud Messaging, HTTP v1).
//
// Bu işlev kimden çağrılırsa çağrılsın yalnızca public.push_jobs tablosunda bekleyen işleri gönderir; o tabloya
// yalnızca veritabanı yöneticisi satır ekleyebilir. Bu yüzden çağrı için anahtar gerekmez: dışarıdan çağıran
// biri gönderilecek bildirimi belirleyemez, en fazla bekleyen işin gönderilmesini başlatır.
//
// Gizli anahtar: FIREBASE_SERVICE_ACCOUNT (Firebase konsolundan indirilen hizmet hesabı JSON dosyasının içeriği).
import { createClient } from "jsr:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** Hizmet hesabıyla Google'dan kısa ömürlü erişim anahtarı alır */
async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3000,
    }),
  );
  const pem = sa.private_key.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claim}.${b64url(sig)}`,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`google_token_${res.status}`);
  return body.access_token as string;
}

/** Yapıştırırken baştaki süslü parantez ya da görünmez karakter kaybolduysa tamamlanır */
function parseAccount(raw: string): ServiceAccount {
  const text = raw.replace(/^\uFEFF/, "").trim();
  try {
    return JSON.parse(text);
  } catch {
    const from = text.indexOf("{");
    if (from > 0) return JSON.parse(text.slice(from));
    if (from < 0 || text.startsWith('"')) return JSON.parse("{" + text.replace(/^[^"]*/, ""));
    throw new Error("not_json");
  }
}

type Texts = Record<string, { title?: string; body?: string }>;
const pick = (texts: Texts, lang: string | null) => {
  const base = (lang ?? "").split("-")[0];
  const t = texts[lang ?? ""] ?? texts[base] ?? texts.en ?? texts.tr;
  return t && t.title && t.body ? { title: String(t.title).slice(0, 120), body: String(t.body).slice(0, 400) } : null;
};

Deno.serve(async () => {
  const raw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
  if (!raw) return json({ error: "no_service_account" }, 503);
  let sa: ServiceAccount;
  try {
    sa = parseAccount(raw);
    if (!sa.project_id || !sa.client_email || !sa.private_key) throw new Error("fields");
  } catch (e) {
    // Teşhis: anahtarın kendisi asla döndürülmez; yalnızca biçimi (uzunluk, ilk/son karakter, alan adları)
    const text = raw.trim();
    let fields: string[] = [];
    try {
      fields = Object.keys(JSON.parse(text));
    } catch {
      /* JSON değil */
    }
    return json(
      {
        error: "bad_service_account",
        reason: e instanceof Error && e.message === "fields" ? "missing_fields" : "not_json",
        length: text.length,
        // İlk 12 karakter anahtar içermez (dosya {"type": ... ile başlar); nerede kesildiğini gösterir
        head: text.slice(0, 12),
        starts_with_brace: text.startsWith("{"),
        ends_with_brace: text.endsWith("}"),
        curly_quotes: /[\u201C\u201D\u2018\u2019]/.test(text),
        fields,
      },
      503,
    );
  }

  // Bekleyen işler bu çağrıya ayrılır (aynı iş iki kez gönderilmesin)
  const { data: jobs, error } = await admin
    .from("push_jobs")
    .update({ status: "sending" })
    .eq("status", "pending")
    .select("id,audience,user_ids,texts");
  if (error) return json({ error: "db" }, 500);
  if (!jobs || jobs.length === 0) return json({ jobs: 0 });

  let token: string;
  try {
    token = await accessToken(sa);
  } catch (e) {
    await admin.from("push_jobs").update({ status: "failed", result: { error: String(e) }, finished_at: new Date().toISOString() }).in("id", jobs.map((j) => j.id));
    return json({ error: "google_auth" }, 502);
  }

  const summary = [];
  for (const job of jobs) {
    let q = admin.from("push_tokens").select("token,lang,platform");
    if (job.audience === "users") q = q.in("user_id", job.user_ids);
    const { data: devices } = await q;
    const result = { devices: devices?.length ?? 0, sent: 0, failed: 0, removed: 0, no_text: 0, errors: [] as string[] };
    for (const d of devices ?? []) {
      const text = pick(job.texts as Texts, d.lang);
      if (!text) {
        result.no_text++;
        continue;
      }
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token: d.token,
            notification: text,
            apns: { payload: { aps: { sound: "default" } } },
            android: { notification: { sound: "default" } },
          },
        }),
      });
      if (res.ok) {
        result.sent++;
        continue;
      }
      const body = await res.json().catch(() => ({}));
      const code = body?.error?.details?.[0]?.errorCode ?? body?.error?.status ?? String(res.status);
      result.failed++;
      if (result.errors.length < 5) result.errors.push(String(code));
      // Uygulama silinmiş ya da jeton geçersiz: kayıt silinir
      if (code === "UNREGISTERED" || res.status === 404) {
        await admin.from("push_tokens").delete().eq("token", d.token);
        result.removed++;
      }
    }
    await admin.from("push_jobs").update({ status: "done", result, finished_at: new Date().toISOString() }).eq("id", job.id);
    summary.push({ id: job.id, ...result });
  }
  return json({ jobs: summary.length, summary });
});
