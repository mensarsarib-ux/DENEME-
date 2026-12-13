# App Store mağaza metinleri (20 dil sayfası)

Her dosya bir App Store Connect yerelleştirmesidir: ad (30), alt başlık (30), anahtar kelimeler (100),
tanıtım metni (170), açıklama, "yenilikler", 10 görsel başlığı, abonelik adları ve görsellerdeki örnek veri.

- `tr.json` Türkçe (yayındaki ad, alt başlık ve anahtar kelimeler; açıklama uygulamanın koddan doğrulanan özelliklerine göre düzeltildi)
- `en-US.json` ABD · `en-GB.json` ABD dışındaki neredeyse bütün mağazalar (Hindistan, Pakistan, Körfez, Afrika, Avrupa'da ikinci dil)
- `de-DE` `nl-NL` `fr-FR` `it` `es-MX` (Latin Amerika + ABD) `es-ES` `pt-BR` `pt-PT` `ru` `uk` `pl` `ar-SA` `hi` `id` `ja` `ko` `zh-Hans`
- `notlar/` her dilin araştırma notu: yerel rakipler, arama kanıtı, kelime seçiminin gerekçesi, emin olunmayan noktalar
- `denetle.py` karakter sınırı ve tekrar denetimi: `python3 store/metadata/denetle.py store/metadata/*.json`

Kurallar: uygulamada olmayan özellik yazılmaz (çoklu para birimi, müşteri borcunda vade, ayrıntılı yetki, fatura yok).
Rakip marka adı hiçbir alanda kullanılmaz. Fiyat ve "ücretsiz" ad, alt başlık, anahtar kelime ve görsel başlığında yer almaz.
