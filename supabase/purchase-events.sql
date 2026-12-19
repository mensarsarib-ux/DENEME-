-- Satın alma denemeleri ve vazgeçme nedeni (1.21).
-- Uygulama "Satın al"a basıldığında, sonucunda (başarılı / vazgeçti / hata) ve vazgeçen kişinin isteğe bağlı
-- cevabında ("Neden vazgeçtiniz?") bir satır ekler. Satır hesaba bağlıdır; hesap silinince satırlar da silinir.
-- Uygulama yalnızca kendi adına ekleyebilir, geri okuyamaz; raporlar sunucuda (service role) okunur.

create table if not exists public.purchase_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event text not null check (char_length(event) between 1 and 40),
  product text check (char_length(product) <= 80),
  detail text check (char_length(detail) <= 80),
  reason text check (char_length(reason) <= 40),
  note text check (char_length(note) <= 500),
  platform text check (char_length(platform) <= 16),
  app_version text check (char_length(app_version) <= 32),
  created_at timestamptz not null default now()
);

alter table public.purchase_events enable row level security;
revoke all on public.purchase_events from anon, authenticated;
grant insert (user_id, event, product, detail, reason, note, platform, app_version) on public.purchase_events to authenticated;
grant usage on sequence public.purchase_events_id_seq to authenticated;

drop policy if exists purchase_events_insert_own on public.purchase_events;
create policy purchase_events_insert_own on public.purchase_events
  for insert to authenticated
  with check (user_id = auth.uid());

create index if not exists purchase_events_created_idx on public.purchase_events (created_at desc);
create index if not exists purchase_events_user_idx on public.purchase_events (user_id, created_at desc);
