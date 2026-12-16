// Supabase Edge Function: ad-attribution
// iPhone uygulaması ilk açılışta Apple'ın AdServices jetonunu (AAAttribution.attributionToken) gönderir.
// Fonksiyon jetonu Apple'a sorar; yükleme bir Apple Ads reklamından geldiyse kampanya, reklam grubu ve
// anahtar kelime numaralarını hesabın satırına yazar. İzleme izni (ATT) gerekmez; kişisel veri gönderilmez.

import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Apple jetonu bazen birkaç saniye sonra tanır (404): 5 saniye arayla en fazla 3 kez sorulur */
async function askApple(token: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
  for (let i = 0; i < 3; i++) {
    const res = await fetch("https://api-adservices.apple.com/api/v1/", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: token,
    });
    if (res.status === 404 && i < 2) {
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    const body = res.ok ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
    return { status: res.status, body };
  }
  return { status: 404, body: null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: who } = await admin.auth.getUser(auth);
  if (!who?.user) return json({ error: "expired" }, 401);

  const input = (await req.json().catch(() => null)) as { token?: unknown; appVersion?: unknown } | null;
  const token = typeof input?.token === "string" ? input.token.trim() : "";
  if (!token || token.length > 4096) return json({ error: "token" }, 400);
  const appVersion = typeof input?.appVersion === "string" ? input.appVersion.slice(0, 32) : null;

  // Daha önce reklamdan geldiği kaydedilmiş hesabın satırı değiştirilmez (yeniden yükleme ilk kaynağı silmesin)
  const { data: existing } = await admin.from("ad_attribution").select("attribution").eq("user_id", who.user.id).maybeSingle();
  if (existing?.attribution) return json({ ok: true, kept: true });

  const apple = await askApple(token);
  if (apple.status === 400) return json({ error: "invalid_token" }, 400);
  if (!apple.body) {
    console.log(`apple yanit ${apple.status}`);
    return json({ error: "apple", status: apple.status }, 502);
  }
  const b = apple.body;
  const row = {
    user_id: who.user.id,
    attribution: b.attribution === true,
    org_id: num(b.orgId),
    campaign_id: num(b.campaignId),
    ad_group_id: num(b.adGroupId),
    keyword_id: num(b.keywordId),
    ad_id: num(b.adId),
    conversion_type: typeof b.conversionType === "string" ? b.conversionType : null,
    country: typeof b.countryOrRegion === "string" ? b.countryOrRegion : null,
    click_date: typeof b.clickDate === "string" ? b.clickDate : null,
    app_version: appVersion,
    raw: b,
  };
  const { error } = await admin.from("ad_attribution").upsert(row, { onConflict: "user_id" });
  if (error) {
    console.log(`yazma hatasi ${error.message}`);
    return json({ error: "db" }, 500);
  }
  console.log(`kaynak attribution=${row.attribution} kampanya=${row.campaign_id ?? "-"} kelime=${row.keyword_id ?? "-"}`);
  return json({ ok: true, attribution: row.attribution });
});
