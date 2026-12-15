-- 15 Aralık 2026: denetim sonrası canlıya uygulanan değişiklikler (canlıda uygulandı).
-- Bütün güncel yapı için: canli-sema.sql

-- 1) WhatsApp giriş kodları: rastgele üretilir, yalnızca özeti saklanır; yanlış denemeler sayılır (phone-verify işlevi kullanır)
create table if not exists public.phone_otp (
  phone text primary key,
  code_hash text not null,
  created_at timestamptz not null default now(),
  fails int not null default 0
);
alter table public.phone_otp enable row level security;
revoke all on public.phone_otp from anon, authenticated, public;

-- 2) Ekip üyesi kendi üyeliğini silebilir (işletmeden ayrılma). Sahip satırı silinemez.
drop policy if exists "uye kendi uyeligini siler" on public.business_members;
create policy "uye kendi uyeligini siler" on public.business_members
  for delete to authenticated
  using (user_id = (select auth.uid()) and role = 'member');

-- 3) Hesap silme: telefon numarasına bağlı giriş kayıtları, kodlar, WhatsApp mesajları ve arama kayıtları da silinir
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  uid uuid := auth.uid();
  p text;
begin
  if uid is null then
    raise exception 'oturum yok';
  end if;
  select coalesce(raw_user_meta_data->>'phone', '') into p from auth.users where id = uid;
  if p ~ '^\+\d{8,15}$' then
    delete from public.phone_login_attempts where phone in (p, 'wa:' || p, 'otpfail:' || p);
    delete from public.phone_otp where phone = p;
    delete from public.wa_messages where wa_from = substr(p, 2);
  end if;
  delete from public.lookup_log where user_id = uid;
  delete from public.entitlements where user_id = uid;
  delete from auth.users where id = uid;
end;
$function$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 4) Eski kayıtların günlük temizliği (her gün 03:17 UTC)
create extension if not exists pg_cron;
create or replace function public.cleanup_old_records()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  delete from public.phone_login_attempts where at < now() - interval '30 days';
  delete from public.phone_otp where created_at < now() - interval '1 day';
  delete from public.lookup_log where at < now() - interval '30 days';
  delete from public.wa_messages where created_at < now() - interval '180 days';
  delete from public.tap_events where created_at < now() - interval '180 days';
end;
$function$;
revoke all on function public.cleanup_old_records() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'eski-kayit-temizligi';
select cron.schedule('eski-kayit-temizligi', '17 3 * * *', 'select public.cleanup_old_records()');
