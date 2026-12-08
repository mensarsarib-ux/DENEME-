-- 1.11 stok verisi: eski sürümler (1.10 ve öncesi) eşitlemede yalnızca bildikleri alanları gönderir.
-- Yeni sürümün yazdığı stok alanları gelen veride hiç yoksa (anahtar eksikse) eski değer korunur.
-- Yeni sürüm bu alanları her zaman gönderir (boşsa []), bu yüzden bilinçli silme etkilenmez.
-- Canlıya uygulandı: 8 Aralık 2026 (migration: keep_stock_keys)
create or replace function public.keep_stock_keys()
returns trigger
language plpgsql
set search_path to 'public'
as $$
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
$$;

drop trigger if exists keep_stock_keys on public.business_data;
create trigger keep_stock_keys before update on public.business_data
  for each row execute function public.keep_stock_keys();

drop trigger if exists keep_stock_keys on public.user_data;
create trigger keep_stock_keys before update on public.user_data
  for each row execute function public.keep_stock_keys();
