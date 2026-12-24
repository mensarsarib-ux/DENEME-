# Türkiye mağazası – arama görünürlüğü notları (24 Aralık 2026)

## Ölçüm
`python3 scripts/aso_sira.py` ile Türkiye mağazasında (iPhone, ilk 12 sonuç) ölçüldü.

| Arama | Biz | DEFTER |
|---|---|---|
| muhasebe | 2 | 1 |
| veresiye | 4 | 3 |
| tedarikçi | 1 | - |
| muhasebe programı | 7 | 1 |
| tahsilat | 8 | 5 |
| alacak defteri | 9 | - |
| alacak takip | 12 | - |
| veresiye defteri, borç defteri, kasa defteri, hesap defteri | - | 1–3 |
| cari hesap, cari takip, cari | - | 2–3 |
| borç takip, gider takip, gelir gider, ön muhasebe | - | 1–2 |

## Bulgular
- İki kelimeli terimlerde ilk 10'daki uygulamaların çoğunun puan sayısı bizden az; onları öne çıkaran, aranan
  kelimelerin uygulama adında ya da alt başlığında birebir geçmesi.
- Ad en güçlü alan: adımızdaki "muhasebe" ve "veresiye"de üst sıradayız; yalnızca anahtar kelime alanında duran
  "defteri" ve "borç" ile çıkamıyorduk.
- Apple Türkçe ekleri eşleştirmiyor: "defter / defteri", "takip / takibi", "program / programı" ayrı yazılır.
- Türkiye mağazası Türkçe ve İngilizce (Birleşik Krallık) sayfalarını birlikte dizine alır (Apple: App Store
  localizations). Bu yüzden en-GB anahtar kelime alanı Türkçe terimlerle doldurulur; en-GB adı ve alt başlığı
  İngilizce kalır.

## 1.26 ile yapılan değişiklik (1. adım; ad aynı)
- Alt başlık: `Borç Defteri, Cari Hesap, Stok`
- Türkçe anahtar kelimeler: adda ve alt başlıkta geçen sözcükler tekrar edilmez; eksik kökler eklendi.
- en-GB anahtar kelimeler: Türkçe ikinci küme (kendi içinde birleşim oluşturacak eş sözcüklerle).
- Açıklama: giriş cümlesine "ön muhasebe", "borç alacak takibi", "kasa defteri"; hesap makinesi maddesi.

## 2. adım (ölçüme göre)
Yayından 1–2 hafta sonra aynı ölçüm tekrarlanır. "X defteri" aramalarında hâlâ ilk 12'de değilsek ad değişikliği
değerlendirilir (ör. `Hesabım: Veresiye Defteri Cari`); bedeli "muhasebe"deki sıranın düşme riskidir.
Arama hacmi verisi yoktur; terim seçimi rakip adlarına ve kullanıcı gözlemine dayanır.
