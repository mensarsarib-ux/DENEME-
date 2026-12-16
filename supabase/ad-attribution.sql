-- Apple Ads kaynak bilgisi (AdServices): bir hesabın hangi Apple Ads kampanyası / reklam grubu / anahtar kelimeden
-- geldiği. Uygulama ilk açılışta Apple'dan aldığı jetonu ad-attribution fonksiyonuna gönderir; fonksiyon Apple'a sorar
-- ve sonucu buraya yazar. Kişisel veri içermez (yalnızca Apple'ın kampanya numaraları).
-- Yalnızca sunucu (service role) erişir: RLS açık, hiçbir politika yok.

create table if not exists public.ad_attribution (
  user_id uuid primary key references auth.users (id) on delete cascade,
  attribution boolean not null default false,
  org_id bigint,
  campaign_id bigint,
  ad_group_id bigint,
  keyword_id bigint,
  ad_id bigint,
  conversion_type text,
  country text,
  click_date timestamptz,
  app_version text,
  created_at timestamptz not null default now(),
  raw jsonb
);

alter table public.ad_attribution enable row level security;
revoke all on public.ad_attribution from anon, authenticated;

create index if not exists ad_attribution_campaign_idx on public.ad_attribution (campaign_id, created_at desc);
