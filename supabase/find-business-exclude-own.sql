-- Ekibe katılma araması: kullanıcının zaten sahibi ya da üyesi olduğu işletmeler sonuçta gösterilmez
-- (kendi numarasını yazan kişi kendi işletmesine istek gönderip 403 almasın). Saatlik 30 sorgu sınırı korunur.
-- Supabase'e "find_business_exclude_own_memberships" migration'ı olarak uygulandı (29 Kasım 2026).
create or replace function public.find_business_by_owner_email(owner_email text)
returns table(id uuid, name text)
language plpgsql
volatile security definer
set search_path = public
as $$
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
$$;
grant execute on function public.find_business_by_owner_email(text) to authenticated;
