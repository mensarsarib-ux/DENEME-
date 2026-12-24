---
name: meta-reklam-denetimi
description: Meta (Facebook/Instagram) reklam hesabını denetler - nerede hata yapıldığını ve ne yapılması gerektiğini bulur. Kullanıcı "reklamları denetle", "Meta reklamlarında neyi yanlış yapıyoruz", "reklam analizi", "reklam hesabını kontrol et" dediğinde kullan. Yalnızca okur; hiçbir reklam ayarını değiştirmez.
---

# Meta reklam denetimi

Uygulama yükleme (iOS) hesabı için denetim. Denetim başlıkları açık kaynak `AgriciDaniel/claude-ads`
(MIT) denetim kataloğundan uyarlanmıştır; yalnızca bu hesaba uyan başlıklar alınmıştır.

## Kurallar
- Yalnızca oku. Bütçe, set, reklam ya da kitle üzerinde kullanıcı açıkça onaylamadan hiçbir değişiklik yapma.
- Reklam hesabı kimliği depoda yazılı değildir; oturum notlarından al.
- Kişisel veri (telefon, ad) çıktıya yazma; yalnızca toplam sayılar.
- Bir günün sonucuyla karar verme; en az 7 günlük toplamı kullan.
- Aboneler çoğu zaman üyelikten günler sonra satın alır. Bir setin değerini Meta'nın "abone" sayısından değil,
  veritabanındaki abone ÷ harcama ile ölç.

## 1. Veriyi topla
```
META_REKLAM_HESABI=act_... python3 scripts/meta_denetim.py 7
```
Ek olarak veritabanından son 7 ve önceki 7 gün için: yeni üye, yeni gerçek abone (test alımları hariç),
üyelikten sonraki 3 gün içinde abone olanlar.

## 2. Denetim başlıkları
Her başlık için "iyi / uyarı / sorun" ve dayandığı sayıyı yaz.

| Başlık | Neye bakılır | Uyarı eşiği |
|---|---|---|
| Ölçüm | Yükleme hedefli setlerde Meta'nın saydığı yükleme ile veritabanındaki üye uyumlu mu; SKAN gecikmesi | Meta yükleme göstermiyorsa o set Meta'dan değerlendirilemez |
| Hedef olayı | Optimizasyon olayı haftada en az 50 kez gerçekleşiyor mu | 50'nin altı: öğrenme tamamlanmaz |
| Öğrenme sıfırlanması | Son 7 günde bütçe, hedefleme ya da reklam değişikliği sayısı | Haftada 2'den fazla büyük değişiklik |
| Bütçe artışı | Bir seferde bütçe artışı oranı | %20-30'un üstü öğrenmeyi sıfırlayabilir |
| Yaratıcı çeşitliliği | Açık set başına reklam sayısı ve farklı fikir sayısı | Set başına tek reklam |
| Yaratıcı yorgunluğu | Aynı reklamın haftalık tıklama oranı ve sıklığı | Tıklama oranı 3 hafta üst üste düşüyorsa |
| Kanca oranı | 3 saniye izlenme ÷ gösterim | %25'in altı zayıf, %30 üstü iyi |
| Yerleşim | Harcama payı ile yükleme başı maliyet aynı yönde mi | Ucuz yerleşim harcamanın %5'inden azını alıyorsa |
| Kitle | Yaş, cinsiyet, ilgi alanı; set adı ile gerçek ayar uyumlu mu | Ad ile ayar farklıysa |
| Kitle çakışması | Açık setler aynı kitleyi mi hedefliyor | Aynı hedefleme iki sette |
| Hariç tutma | Mevcut aboneler hariç tutuluyor mu | Abone listesi var ama hariç tutulmamışsa |
| Bitiş tarihi | Açık setlerde yakın bitiş tarihi var mı | 7 günden yakın |
| Verim | Abone başı maliyet (vergili harcama ÷ abone) | Bir abonenin bıraktığı net tutarın üstü |

## 3. Rapor
Türkçe, kısa, tablolu. Sıra: (1) tek cümlelik sonuç, (2) iyi gidenler, (3) hatalar ve kaçan fırsatlar
öncelik sırasıyla, her birinin yanında sayı ve güven düzeyi, (4) önerilen değişiklikler - her biri için
kullanıcıdan ayrı onay iste. Emin olmadığın şeyi "bilmiyorum" diye yaz.
