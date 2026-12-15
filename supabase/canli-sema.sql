-- Canlı veritabanının yapısı (yalnızca şema; veri yok). 15 Aralık 2026 tarihinde canlıdan okundu.
-- Bu dosya, depodaki tek tek SQL dosyalarının hangi sırayla uygulandığından bağımsız olarak canlının GERÇEK durumudur.
-- Yeni bir veritabanı kurmak gerekirse bu dosya esas alınır. Canlıda değişiklik yapınca yeniden üretilmelidir.


-- ===== Tablolar =====

create table if not exists public.business_data (
  business_id uuid not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone not null default now(),
  constraint business_data_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  constraint business_data_pkey PRIMARY KEY (business_id),
  constraint business_data_size CHECK ((octet_length((data)::text) < ((5 * 1024) * 1024))) NOT VALID
);
alter table public.business_data enable row level security;

create table if not exists public.business_data_history (
  id bigint not null,
  business_id uuid not null,
  data jsonb not null,
  changed_by uuid,
  changed_at timestamp with time zone not null default now(),
  constraint business_data_history_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  constraint business_data_history_pkey PRIMARY KEY (id)
);
alter table public.business_data_history enable row level security;

create table if not exists public.business_members (
  business_id uuid not null,
  user_id uuid not null,
  role text not null,
  joined_at timestamp with time zone not null default now(),
  constraint business_members_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  constraint business_members_pkey PRIMARY KEY (business_id, user_id),
  constraint business_members_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'member'::text]))),
  constraint business_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.business_members enable row level security;

create table if not exists public.business_notifications (
  id uuid not null default gen_random_uuid(),
  business_id uuid not null,
  kind text not null,
  message text not null,
  request_id uuid,
  read boolean not null default false,
  created_at timestamp with time zone not null default now(),
  constraint business_notifications_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  constraint business_notifications_pkey PRIMARY KEY (id),
  constraint business_notifications_request_id_fkey FOREIGN KEY (request_id) REFERENCES join_requests(id) ON DELETE CASCADE,
  constraint business_notifications_size CHECK ((char_length(message) < 4000)) NOT VALID
);
alter table public.business_notifications enable row level security;

create table if not exists public.businesses (
  id uuid not null default gen_random_uuid(),
  name text not null,
  owner_id uuid not null,
  created_at timestamp with time zone not null default now(),
  constraint businesses_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint businesses_pkey PRIMARY KEY (id)
);
alter table public.businesses enable row level security;

create table if not exists public.entitlements (
  user_id uuid not null,
  plan text not null default 'free'::text,
  product_id text,
  expires_at timestamp with time zone,
  updated_at timestamp with time zone default now(),
  transaction_id text,
  original_transaction_id text,
  constraint entitlements_pkey PRIMARY KEY (user_id),
  constraint entitlements_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.entitlements enable row level security;

create table if not exists public.join_requests (
  id uuid not null default gen_random_uuid(),
  business_id uuid not null,
  requester_id uuid not null,
  status text not null default 'pending'::text,
  created_at timestamp with time zone not null default now(),
  constraint join_requests_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  constraint join_requests_pkey PRIMARY KEY (id),
  constraint join_requests_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint join_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);
alter table public.join_requests enable row level security;

create table if not exists public.lookup_log (
  user_id uuid not null,
  at timestamp with time zone not null default now()
);
alter table public.lookup_log enable row level security;

create table if not exists public.phone_login_attempts (
  id bigint not null,
  phone text not null,
  ip text,
  at timestamp with time zone not null default now(),
  constraint phone_login_attempts_pkey PRIMARY KEY (id)
);
alter table public.phone_login_attempts enable row level security;

create table if not exists public.phone_otp (
  phone text not null,
  code_hash text not null,
  created_at timestamp with time zone not null default now(),
  fails integer not null default 0,
  constraint phone_otp_pkey PRIMARY KEY (phone)
);
alter table public.phone_otp enable row level security;

create table if not exists public.tap_events (
  id bigint not null,
  created_at timestamp with time zone not null default now(),
  session_id text not null,
  screen text not null,
  element text not null,
  x_pct real not null,
  y_pct real not null,
  viewport_w smallint,
  app_version text,
  constraint tap_events_app_version_check CHECK ((char_length(app_version) <= 20)),
  constraint tap_events_element_check CHECK ((char_length(element) <= 60)),
  constraint tap_events_pkey PRIMARY KEY (id),
  constraint tap_events_screen_check CHECK ((char_length(screen) <= 40)),
  constraint tap_events_session_id_check CHECK ((char_length(session_id) <= 64)),
  constraint tap_events_viewport_w_check CHECK (((viewport_w >= 1) AND (viewport_w <= 4000))),
  constraint tap_events_x_pct_check CHECK (((x_pct >= (0)::double precision) AND (x_pct <= (100)::double precision))),
  constraint tap_events_y_pct_check CHECK (((y_pct >= (0)::double precision) AND (y_pct <= (100)::double precision)))
);
alter table public.tap_events enable row level security;

create table if not exists public.team_invites (
  id uuid not null default gen_random_uuid(),
  business_id uuid not null,
  phone text not null,
  invited_by uuid not null default auth.uid(),
  created_at timestamp with time zone not null default now(),
  constraint team_invites_business_id_fkey FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  constraint team_invites_business_id_phone_key UNIQUE (business_id, phone),
  constraint team_invites_phone_check CHECK ((phone ~ '^\+\d{8,15}$'::text)),
  constraint team_invites_pkey PRIMARY KEY (id)
);
alter table public.team_invites enable row level security;

create table if not exists public.user_data (
  user_id uuid not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamp with time zone not null default now(),
  constraint user_data_pkey PRIMARY KEY (user_id),
  constraint user_data_size CHECK ((octet_length((data)::text) < ((5 * 1024) * 1024))) NOT VALID,
  constraint user_data_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.user_data enable row level security;

create table if not exists public.user_devices (
  user_id uuid not null,
  device_id text not null,
  label text not null default ''::text,
  last_seen timestamp with time zone not null default now(),
  session_id uuid,
  constraint user_devices_pkey PRIMARY KEY (user_id, device_id),
  constraint user_devices_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.user_devices enable row level security;

create table if not exists public.wa_messages (
  id bigint not null,
  wa_message_id text,
  direction text not null default 'in'::text,
  wa_from text,
  profile_name text,
  type text,
  body text,
  status text,
  sent_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  raw jsonb,
  constraint wa_messages_direction_check CHECK ((direction = ANY (ARRAY['in'::text, 'status'::text]))),
  constraint wa_messages_pkey PRIMARY KEY (id)
);
alter table public.wa_messages enable row level security;


-- ===== Dizinler =====

CREATE INDEX business_data_history_biz ON public.business_data_history USING btree (business_id, changed_at DESC);

CREATE INDEX business_members_user_id_idx ON public.business_members USING btree (user_id);

CREATE INDEX business_notifications_business_id_idx ON public.business_notifications USING btree (business_id);

CREATE INDEX business_notifications_request_id_idx ON public.business_notifications USING btree (request_id);

CREATE INDEX businesses_owner_id_idx ON public.businesses USING btree (owner_id);

CREATE INDEX entitlements_original_tx ON public.entitlements USING btree (original_transaction_id);

CREATE INDEX join_requests_business_id_idx ON public.join_requests USING btree (business_id);

CREATE INDEX join_requests_requester_id_idx ON public.join_requests USING btree (requester_id);

CREATE INDEX lookup_log_user_at ON public.lookup_log USING btree (user_id, at);

CREATE INDEX phone_login_attempts_ip ON public.phone_login_attempts USING btree (ip, at);

CREATE INDEX phone_login_attempts_phone ON public.phone_login_attempts USING btree (phone, at);

CREATE INDEX tap_events_created_at_idx ON public.tap_events USING btree (created_at);

CREATE INDEX team_invites_phone ON public.team_invites USING btree (phone);

CREATE INDEX wa_messages_from_idx ON public.wa_messages USING btree (wa_from, created_at DESC);

CREATE UNIQUE INDEX wa_messages_in_uniq ON public.wa_messages USING btree (wa_message_id) WHERE (direction = 'in'::text);


-- ===== Fonksiyonlar =====

CREATE OR REPLACE FUNCTION public.accept_invite(inv uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  i public.team_invites%rowtype;
  me uuid := auth.uid();
  my_phone text;
  owner uuid;
  owner_plan text;
  max_members int;
  current_members int;
  req uuid;
begin
  select * into i from public.team_invites where id = inv;
  if not found then raise exception 'davet_yok'; end if;
  select u.raw_app_meta_data->>'phone_verified' into my_phone from auth.users u where u.id = me;
  if my_phone is null or my_phone <> i.phone then raise exception 'yetkisiz'; end if;

  select owner_id into owner from public.businesses where id = i.business_id;
  select coalesce((select e.plan from public.entitlements e
                   where e.user_id = owner and e.expires_at > now()), 'free')
    into owner_plan;
  max_members := case owner_plan when 'pro' then 2 when 'proplus' then 4 when 'premium' then null else 0 end;
  if max_members is not null then
    select count(distinct m.user_id) into current_members
    from public.business_members m
    join public.businesses b on b.id = m.business_id
    where b.owner_id = owner and m.role = 'member' and m.user_id <> me;
    if current_members >= max_members then raise exception 'ekip_siniri'; end if;
  end if;

  insert into public.business_members (business_id, user_id, role)
  values (i.business_id, me, 'member')
  on conflict (business_id, user_id) do nothing;
  insert into public.join_requests (business_id, requester_id, status)
  values (i.business_id, me, 'approved')
  returning id into req;
  update public.business_notifications
     set message = 'Davet ettiğiniz kişi ekibinize katıldı.', read = false
   where request_id = req;
  delete from public.team_invites where id = inv;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.add_owner_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.business_members (business_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.attach_verified_phone(uid uuid, p text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if exists (select 1 from auth.users u where u.id <> uid
             and u.raw_app_meta_data->>'phone_verified' = p and u.raw_user_meta_data->>'phone' = p) then
    return 'taken';
  end if;
  update auth.users
     set raw_user_meta_data = raw_user_meta_data - 'phone'
   where id <> uid and raw_user_meta_data->>'phone' = p;
  update auth.users
     set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('phone', p),
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('phone_verified', p)
   where id = uid;
  return 'ok';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.business_plan(bid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((
    select e.plan from public.entitlements e
    join public.businesses b on b.owner_id = e.user_id
    where b.id = bid and e.expires_at > now()
  ), 'free')
  where public.is_member(bid)
     or exists (select 1 from public.businesses b where b.id = bid and b.owner_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.can_share_with(bid uuid, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.businesses b where b.id = bid and b.owner_id = auth.uid())
     and uid <> auth.uid()
     and (
       exists (select 1 from public.join_requests r join public.businesses b2 on b2.id = r.business_id
               where r.requester_id = uid and r.status = 'approved' and b2.owner_id = auth.uid())
       or exists (select 1 from public.business_members m join public.businesses b2 on b2.id = m.business_id
                  where m.user_id = uid and m.role = 'member' and b2.owner_id = auth.uid())
     );
$function$
;

CREATE OR REPLACE FUNCTION public.cancel_invite(inv uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  delete from public.team_invites i
  using public.businesses b
  where i.id = inv and b.id = i.business_id and b.owner_id = auth.uid();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.check_business_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  owner_plan text;
  max_businesses int;
  current_count int;
begin
  select coalesce((select e.plan from public.entitlements e
                   where e.user_id = new.owner_id and e.expires_at > now()), 'free')
    into owner_plan;
  max_businesses := case owner_plan when 'pro' then 3 when 'proplus' then 6 when 'premium' then null else 1 end;
  if max_businesses is not null then
    select count(*) into current_count from public.businesses where owner_id = new.owner_id;
    if current_count >= max_businesses then
      raise exception 'isletme_siniri';
    end if;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.check_data_limits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  owner uuid; plan text; max_tabs int; max_items int;
  new_tabs int; old_tabs int := 0; k text;
  new_total int; old_total int;
  old_parties jsonb := '[]'::jsonb;
  new_parties jsonb := coalesce(new.data->'parties', '[]'::jsonb);
begin
  select b.owner_id into owner from public.businesses b where b.id = new.business_id;
  select coalesce((select e.plan from public.entitlements e where e.user_id = owner and e.expires_at > now()), 'free') into plan;
  if plan = 'premium' then return new; end if;
  max_tabs := case plan when 'pro' then 8 when 'proplus' then 10 else 4 end;
  max_items := case plan when 'pro' then 20 when 'proplus' then 40 else 10 end;
  new_tabs := coalesce(jsonb_array_length(new.data->'groups'), 0);
  if tg_op = 'UPDATE' then
    old_tabs := coalesce(jsonb_array_length(old.data->'groups'), 0);
    old_parties := coalesce(old.data->'parties', '[]'::jsonb);
  end if;
  if new_tabs > max_tabs and new_tabs > old_tabs then raise exception 'sekme_siniri'; end if;
  for k in select distinct e.v->>'kind' from jsonb_array_elements(new_parties) as e(v) loop
    -- Arşivliler dahil: toplam kayıt sayısı sınırı aşmamalı
    select count(*) into new_total from jsonb_array_elements(new_parties) as e(v) where e.v->>'kind' is not distinct from k;
    select count(*) into old_total from jsonb_array_elements(old_parties) as e(v) where e.v->>'kind' is not distinct from k;
    if new_total > max_items and new_total > old_total then
      raise exception 'kayit_siniri';
    end if;
  end loop;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.check_phone_unique()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  p text := nullif(new.raw_user_meta_data->>'phone', '');
begin
  if p is null then return new; end if;
  -- Numara değişmediyse (ör. yalnızca ad güncellendi) kontrol edilmez
  if tg_op = 'UPDATE' and p is not distinct from nullif(old.raw_user_meta_data->>'phone', '') then return new; end if;
  if exists (
    select 1 from auth.users u
    where u.id <> new.id and u.raw_user_meta_data->>'phone' = p and u.email_confirmed_at is not null
  ) then
    raise exception 'telefon_kullanimda';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.check_team_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  owner uuid;
  plan text;
  max_team int;
  cnt int;
begin
  if new.role <> 'member' then return new; end if;
  select b.owner_id into owner from public.businesses b where b.id = new.business_id;
  select coalesce((select e.plan from public.entitlements e where e.user_id = owner and e.expires_at > now()), 'free') into plan;
  max_team := case plan when 'premium' then null when 'proplus' then 5 when 'pro' then 3 else 0 end;
  if max_team is null then return new; end if;
  select count(*) into cnt from public.business_members m where m.business_id = new.business_id and m.role = 'member';
  if cnt >= max_team - 1 then raise exception 'ekip_siniri'; end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.cleanup_old_records()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- Giriş denemeleri ve kod sayaçları: sınırlar en fazla 24 saate bakar
  delete from public.phone_login_attempts where at < now() - interval '30 days';
  delete from public.phone_otp where created_at < now() - interval '1 day';
  -- İşletme arama sayacı: sınır 1 saate bakar
  delete from public.lookup_log where at < now() - interval '30 days';
  -- WhatsApp mesaj ve durum kayıtları
  delete from public.wa_messages where created_at < now() - interval '180 days';
  -- Anonim dokunma kayıtları (kullanım analizi)
  delete from public.tap_events where created_at < now() - interval '180 days';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.decide_join(req uuid, approve boolean, chosen uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.join_requests%rowtype;
  owner uuid;
  owner_plan text;
  max_members int;
  current_members int;
begin
  select * into r from public.join_requests where id = req;
  if not found or not public.is_owner(r.business_id) then
    raise exception 'yetkisiz';
  end if;
  if approve then
    select owner_id into owner from public.businesses where id = r.business_id;
    if chosen is not null and not exists (
      select 1 from public.businesses b where b.owner_id = owner and b.id = any(chosen)
    ) then
      raise exception 'isletme_secilmedi';
    end if;

    -- Yetkilinin geçerli paketi ve paketin izin verdiği üye sayısı (yetkili hariç)
    select coalesce((select e.plan from public.entitlements e
                     where e.user_id = owner and e.expires_at > now()), 'free')
      into owner_plan;
    max_members := case owner_plan when 'pro' then 2 when 'proplus' then 4 when 'premium' then null else 0 end;

    if max_members is not null then
      select count(distinct m.user_id) into current_members
      from public.business_members m
      join public.businesses b on b.id = m.business_id
      where b.owner_id = owner and m.role = 'member' and m.user_id <> r.requester_id;
      if current_members >= max_members then
        raise exception 'ekip_siniri';
      end if;
    end if;

    insert into public.business_members (business_id, user_id, role)
    select b.id, r.requester_id, 'member'
    from public.businesses b
    where b.owner_id = owner and (chosen is null or b.id = any(chosen))
    on conflict (business_id, user_id) do nothing;
    update public.join_requests set status = 'approved' where id = req;
  else
    update public.join_requests set status = 'rejected' where id = req;
  end if;
  update public.business_notifications set read = true where request_id = req;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.decline_invite(inv uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  delete from public.team_invites i
  using auth.users u
  where i.id = inv and u.id = auth.uid() and i.phone = u.raw_app_meta_data->>'phone_verified';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.device_plan_limit(uid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case coalesce((
    select max(case e.plan when 'premium' then 4 when 'proplus' then 3 when 'pro' then 2 else 1 end)
      from public.entitlements e
     where e.expires_at > now()
       and (
         e.user_id = uid
         or e.user_id in (
           select b.owner_id
             from public.business_members m
             join public.businesses b on b.id = m.business_id
            where m.user_id = uid
         )
       )
  ), 1)
    when 1 then 1 when 2 then 3 when 3 then 5 else null end
$function$
;

CREATE OR REPLACE FUNCTION public.email_for_phone(p text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select u.email::text
  from auth.users u
  where u.raw_user_meta_data->>'phone' = p
    and u.email_confirmed_at is not null
  order by (u.raw_app_meta_data->>'phone_verified' = p) desc nulls last, u.email_confirmed_at
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.find_business_by_owner_email(owner_email text)
 RETURNS TABLE(id uuid, name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return;
  end if;
  if (select count(*) from public.lookup_log l where l.user_id = auth.uid() and l.at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_lookups';
  end if;
  insert into public.lookup_log (user_id) values (auth.uid());
  return query
    select b.id, b.name
      from public.businesses b
      join auth.users u on u.id = b.owner_id
     where ((position('@' in owner_email) > 0 and lower(u.email) = lower(trim(owner_email)))
        or (position('@' in owner_email) = 0 and u.raw_user_meta_data->>'phone' = regexp_replace(owner_email, '[^\d+]', '', 'g')))
       and not exists (
         select 1 from public.business_members m
          where m.business_id = b.id and m.user_id = auth.uid()
       );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.flag_unverified_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('email_unverified', true);
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.invite_member(biz uuid, p text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_owner(biz) then raise exception 'yetkisiz'; end if;
  insert into public.team_invites (business_id, phone, invited_by)
  values (biz, p, auth.uid())
  on conflict (business_id, phone) do update set created_at = now(), invited_by = auth.uid();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.is_member(bid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.business_members where business_id = bid and user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.is_owner(bid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.business_members where business_id = bid and user_id = auth.uid() and role = 'owner');
$function$
;

CREATE OR REPLACE FUNCTION public.keep_business_data_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.data is distinct from new.data then
    insert into public.business_data_history (business_id, data, changed_by)
    values (old.business_id, old.data, auth.uid());
    delete from public.business_data_history h
    where h.business_id = old.business_id
      and h.id not in (
        select id from public.business_data_history
        where business_id = old.business_id
        order by changed_at desc
        limit 30
      );
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.keep_stock_keys()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  k text;
begin
  if old.data is not null and jsonb_typeof(old.data) = 'object'
     and new.data is not null and jsonb_typeof(new.data) = 'object' then
    foreach k in array array['stockTabs', 'products', 'stockMoves'] loop
      if old.data ? k and not (new.data ? k) then
        new.data := new.data || jsonb_build_object(k, old.data -> k);
      end if;
    end loop;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.limit_invites()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select count(*) from public.team_invites where business_id = new.business_id) >= 50 then
    raise exception 'davet_siniri';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.limit_join_requests()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then return new; end if;
  if exists (select 1 from public.join_requests r
             where r.business_id = new.business_id and r.requester_id = new.requester_id and r.status = 'pending') then
    return null;
  end if;
  if (select count(*) from public.join_requests r
      where r.requester_id = new.requester_id and r.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'cok_fazla_istek';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.lock_business_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is not null and (new.owner_id is distinct from old.owner_id or new.id is distinct from old.id) then
    raise exception 'sahip_degistirilemez';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.my_businesses()
 RETURNS TABLE(business_id uuid, role text, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.business_id, m.role, b.name
  from public.business_members m
  join public.businesses b on b.id = m.business_id
  where m.user_id = auth.uid()
  order by b.created_at;
$function$
;

CREATE OR REPLACE FUNCTION public.my_invites()
 RETURNS TABLE(id uuid, business_id uuid, business_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select i.id, i.business_id, b.name
  from public.team_invites i
  join public.businesses b on b.id = i.business_id
  join auth.users u on u.id = auth.uid()
  where i.phone = u.raw_app_meta_data->>'phone_verified'
    and b.owner_id <> auth.uid()
    and not exists (select 1 from public.business_members m where m.business_id = i.business_id and m.user_id = auth.uid())
  order by i.created_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.my_membership()
 RETURNS TABLE(business_id uuid, role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.business_id, m.role
  from public.business_members m
  where m.user_id = auth.uid()
  order by
    (m.role = 'owner') desc,
    (m.business_id = (
      select r.business_id from public.join_requests r
      where r.requester_id = auth.uid() and r.status = 'approved'
      order by r.created_at desc
      limit 1
    )) desc nulls last,
    m.joined_at,
    m.business_id
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.my_request_status()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.status
  from public.join_requests r
  where r.requester_id = auth.uid()
  order by r.created_at desc
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.my_sent_invites()
 RETURNS TABLE(id uuid, phone text, business_name text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select i.id, i.phone, b.name, i.created_at
  from public.team_invites i join public.businesses b on b.id = i.business_id
  where b.owner_id = auth.uid()
  order by i.created_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_data_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  owner uuid;
begin
  select owner_id into owner from public.businesses where id = new.business_id;
  if auth.uid() is not null and auth.uid() <> owner
     and not exists (
       select 1 from public.business_notifications n
       where n.business_id = new.business_id
         and n.kind = 'data_change'
         and n.read = false
         and n.created_at > now() - interval '10 minutes'
     ) then
    insert into public.business_notifications (business_id, kind, message)
    values (new.business_id, 'data_change', 'Üye işletmede bir değişiklik yaptı (ekleme, düzenleme veya silme).');
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_join_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.business_notifications (business_id, kind, message, request_id)
  values (new.business_id, 'join_request', 'Yeni bir kişi işletmenize katılmak istiyor.', new.id);
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pending_requests()
 RETURNS TABLE(request_id uuid, business_id uuid, business_name text, requester_email text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.id, r.business_id, b.name, public.user_label(r.requester_id), r.created_at
  from public.join_requests r
  join public.businesses b on b.id = r.business_id
  where r.status = 'pending' and public.is_owner(r.business_id)
  order by r.created_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.phone_owner(p text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select u.id from auth.users u
  where u.raw_app_meta_data->>'phone_verified' = p and u.raw_user_meta_data->>'phone' = p limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.register_device(p_device_id text, p_label text, p_session_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  uid uuid := auth.uid();
  lim int;
  active int;
  prev_sid uuid;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_session_id is null then
    raise exception 'no_session';
  end if;

  if not exists (select 1 from auth.sessions where id = p_session_id and user_id = uid) then
    return 'kicked';
  end if;

  lim := public.device_plan_limit(uid);
  if lim is not null then
    select count(*) into active
      from public.user_devices d
     where d.user_id = uid
       and d.device_id <> p_device_id
       and d.last_seen > now() - interval '3 minutes'
       and (d.session_id is null or exists (select 1 from auth.sessions s where s.id = d.session_id))
       and d.session_id is distinct from p_session_id;
    if active >= lim then
      delete from auth.sessions where id = p_session_id;
      delete from public.user_devices where user_id = uid and device_id = p_device_id;
      return 'limit';
    end if;
  end if;

  select session_id into prev_sid from public.user_devices where user_id = uid and device_id = p_device_id;
  if prev_sid is not null and prev_sid <> p_session_id then
    delete from auth.sessions where id = prev_sid;
  end if;

  insert into public.user_devices (user_id, device_id, label, last_seen, session_id)
  values (uid, p_device_id, left(coalesce(p_label, ''), 80), now(), p_session_id)
  on conflict (user_id, device_id)
  do update set label = excluded.label, last_seen = excluded.last_seen, session_id = excluded.session_id;

  return 'ok';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.team_overview()
 RETURNS TABLE(business_id uuid, business_name text, user_id uuid, email text, role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.business_id, b.name, m.user_id, public.user_label(m.user_id), m.role
  from public.business_members m
  join public.businesses b on b.id = m.business_id
  where public.is_owner(m.business_id)
  order by b.created_at;
$function$
;

CREATE OR REPLACE FUNCTION public.team_people()
 RETURNS TABLE(user_id uuid, email text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select distinct u.id, public.user_label(u.id)
  from auth.users u
  where exists (
      select 1 from public.join_requests r
      where r.requester_id = u.id and r.status = 'approved' and public.is_owner(r.business_id))
     or exists (
      select 1 from public.business_members m
      where m.user_id = u.id and m.role = 'member' and public.is_owner(m.business_id));
$function$
;

CREATE OR REPLACE FUNCTION public.user_devices_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  sid uuid;
  lim int;
  active int;
begin
  begin
    sid := ((nullif(current_setting('request.jwt.claims', true), ''))::json ->> 'session_id')::uuid;
  exception when others then
    sid := null;
  end;

  if sid is not null then
    if not exists (select 1 from auth.sessions where id = sid and user_id = new.user_id) then
      return null;
    end if;
    new.session_id := sid;
  end if;

  lim := public.device_plan_limit(new.user_id);
  if lim is not null then
    select count(*) into active
      from public.user_devices d
     where d.user_id = new.user_id
       and d.device_id <> new.device_id
       and d.last_seen > now() - interval '3 minutes'
       and (d.session_id is null or exists (select 1 from auth.sessions s where s.id = d.session_id))
       and (sid is null or d.session_id is distinct from sid);
    if active >= lim then
      if sid is not null then
        delete from auth.sessions where id = sid;
      end if;
      delete from public.user_devices where user_id = new.user_id and device_id = new.device_id;
      return null;
    end if;
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.user_label(uid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select case
    when lower(u.email) like '%@tel.hesabimmuhasebe.com' then coalesce(u.raw_app_meta_data->>'phone_verified', u.email::text)
    else coalesce(u.email::text, '+' || u.phone::text)
  end
  from auth.users u where u.id = uid;
$function$
;


-- ===== Satır düzeyi güvenlik kuralları =====

create policy "uyeler veriyi ekler" on public.business_data for insert to public with check (is_member(business_id));

create policy "uyeler veriyi gorur" on public.business_data for select to public using (is_member(business_id));

create policy "uyeler veriyi gunceller" on public.business_data for update to public using (is_member(business_id)) with check (is_member(business_id));

create policy "sahip gecmisi gorur" on public.business_data_history for select to public using (is_owner(business_id));

create policy "sahip uye cikarir" on public.business_members for delete to public using (is_owner(business_id));

create policy "sahip uye ekler" on public.business_members for insert to public with check (((role = 'member'::text) AND can_share_with(business_id, user_id)));

create policy "uye kendi uyeligini siler" on public.business_members for delete to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) AND (role = 'member'::text)));

create policy "uyeler uyeleri gorur" on public.business_members for select to public using (is_member(business_id));

create policy "sahip bildirimi okundu isaretler" on public.business_notifications for update to public using (is_owner(business_id)) with check (is_owner(business_id));

create policy "sahip bildirimleri gorur" on public.business_notifications for select to public using (is_owner(business_id));

create policy "uyeler bildirim ekler" on public.business_notifications for insert to public with check (((kind = 'data_change'::text) AND is_member(business_id) AND (( SELECT auth.uid() AS uid) <> ( SELECT b.owner_id
   FROM businesses b
  WHERE (b.id = business_notifications.business_id)))));

create policy "sahip isletme olusturur" on public.businesses for insert to public with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "sahip isletmeyi gunceller" on public.businesses for update to public using (is_owner(id)) with check (is_owner(id));

create policy "sahip isletmeyi siler" on public.businesses for delete to public using (is_owner(id));

create policy "sahip kendi isletmesini gorur" on public.businesses for select to public using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "uyeler isletmeyi gorur" on public.businesses for select to public using (is_member(id));

create policy "kendi planini okur" on public.entitlements for select to public using ((( SELECT auth.uid() AS uid) = user_id));

create policy "istek sahibi kendi istegini gorur" on public.join_requests for select to public using (((requester_id = ( SELECT auth.uid() AS uid)) OR is_owner(business_id)));

create policy "kisi istek gonderir" on public.join_requests for insert to public with check (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (NOT is_member(business_id))));

create policy "sahip istegi onaylar" on public.join_requests for update to public using (is_owner(business_id)) with check ((is_owner(business_id) AND (status = 'rejected'::text)));

create policy "tap insert anon" on public.tap_events for insert to anon with check (true);

create policy "kendi verisini ekle" on public.user_data for insert to public with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "kendi verisini guncelle" on public.user_data for update to public using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "kendi verisini oku" on public.user_data for select to public using ((( SELECT auth.uid() AS uid) = user_id));

create policy "kendi verisini sil" on public.user_data for delete to public using ((( SELECT auth.uid() AS uid) = user_id));

create policy "kendi cihazini ekle" on public.user_devices for insert to public with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "kendi cihazini guncelle" on public.user_devices for update to public using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "kendi cihazlarini oku" on public.user_devices for select to public using ((( SELECT auth.uid() AS uid) = user_id));


-- ===== Tetikleyiciler =====

CREATE TRIGGER business_data_history BEFORE UPDATE ON public.business_data FOR EACH ROW EXECUTE FUNCTION keep_business_data_history();

CREATE TRIGGER businesses_limit BEFORE INSERT ON public.businesses FOR EACH ROW EXECUTE FUNCTION check_business_limit();

CREATE TRIGGER businesses_owner_locked BEFORE UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION lock_business_owner();

CREATE TRIGGER businesses_owner_membership AFTER INSERT ON public.businesses FOR EACH ROW EXECUTE FUNCTION add_owner_membership();

CREATE TRIGGER data_limits BEFORE INSERT OR UPDATE ON public.business_data FOR EACH ROW EXECUTE FUNCTION check_data_limits();

CREATE TRIGGER flag_unverified_email BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION flag_unverified_email();

CREATE TRIGGER join_requests_limit BEFORE INSERT ON public.join_requests FOR EACH ROW EXECUTE FUNCTION limit_join_requests();

CREATE TRIGGER join_requests_notify AFTER INSERT ON public.join_requests FOR EACH ROW EXECUTE FUNCTION notify_join_request();

CREATE TRIGGER keep_stock_keys BEFORE UPDATE ON public.business_data FOR EACH ROW EXECUTE FUNCTION keep_stock_keys();

CREATE TRIGGER keep_stock_keys BEFORE UPDATE ON public.user_data FOR EACH ROW EXECUTE FUNCTION keep_stock_keys();

CREATE TRIGGER phone_unique BEFORE INSERT OR UPDATE OF raw_user_meta_data ON auth.users FOR EACH ROW EXECUTE FUNCTION check_phone_unique();

CREATE TRIGGER team_invites_limit BEFORE INSERT ON public.team_invites FOR EACH ROW EXECUTE FUNCTION limit_invites();

CREATE TRIGGER team_limit BEFORE INSERT ON public.business_members FOR EACH ROW EXECUTE FUNCTION check_team_limit();

CREATE TRIGGER user_devices_guard BEFORE INSERT OR UPDATE ON public.user_devices FOR EACH ROW EXECUTE FUNCTION user_devices_guard();


-- ===== Zamanlanmış işler (pg_cron) =====

select cron.schedule('eski-kayit-temizligi', '17 3 * * *', 'select public.cleanup_old_records()');
