#!/usr/bin/env python3
"""
hesabimmuhasebe.com tanıtım sitesinin sayfalarını üretir.

Çalıştırma:  python3 scripts/site/sayfalar.py
Üretilenler:
  - public/<sayfa>.html ve public/<bölüm>/... (temiz adresler: /fiyatlar, /ozellikler/stok-takibi)
  - index.html içindeki <!-- SITE:BASLA --> ... <!-- SITE:BITIR --> arası (ana sayfa gövdesi)
  - public/sitemap.xml
Ortak görünüm public/site/site.css, ortak davranış public/site/site.js dosyasındadır.
Cloudflare Pages: /fiyatlar -> fiyatlar.html, /ozellikler/ -> ozellikler/index.html olarak sunulur.

DİKKAT (24 Aralık 2026): yayındaki sayfalarda bu betiğe işlenmemiş elle düzeltmeler var (ana sayfa metinleri,
fiyat sayfası, erişilebilirlik etiketleri, başlık ve açıklama kısaltmaları, Hakkımızda sayfası, llms.txt).
Betiği çalıştırmadan önce `git diff` ile farkı inceleyin; aksi halde bu düzeltmeler geri alınır.
"""
import json
import os
import sys
import re
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rehber import REHBER, YAYIN  # noqa: E402

KOK = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PUB = os.path.join(KOK, "public")
SITE = "https://hesabimmuhasebe.com"
IOS = "https://apps.apple.com/tr/app/id6826814944"
BUGUN = date.today().isoformat()

# ---------------------------------------------------------------- simgeler
I_INDIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>'
I_APPLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.300 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.4-.9-2.4-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.5 2.8-1.3z" /></svg>'
I_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.8v18.4c0 .5.5.8 1 .6l15.6-9.2c.4-.3.4-.9 0-1.1L5 2.3c-.5-.3-1 0-1 .5z" /></svg>'
I_MENU = '<svg class="m" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg><svg class="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>'
IC = {
    "cari": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M16 14a5 5 0 0 1 5 5" /></svg>',
    "stok": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" /></svg>',
    "gider": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3" /></svg>',
    "kasa": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 10v.01M18 14v.01" /></svg>',
    "pdf": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" /></svg>',
    "ekip": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11a3 3 0 1 0 0-6M17 14a6 6 0 0 1 4 6" /></svg>',
    "adim": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>',
    "fiyat": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12l9-9h9v9l-9 9zM16 8v.01" /></svg>',
    "kalkan": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" /></svg>',
    "soru": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17v.01" /></svg>',
    "dukkan": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6" /></svg>',
}
# I_APPLE'daki yazım hatası koruması (1.300 -> 1.3)
I_APPLE = I_APPLE.replace("1.300 0", "1.3 0")

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

def strip_tags(s):
    return re.sub(r"<[^>]+>", "", s)

# ---------------------------------------------------------------- menü yapısı
NAV = [
    ("ozellikler", "/ozellikler/", "Özellikler"),
    ("sektorler", "/sektorler/", "Sektörler"),
    ("nasil", "/nasil-calisir", "Nasıl çalışır"),
    ("rehber", "/rehber/", "Rehber"),
    ("fiyatlar", "/fiyatlar", "Fiyatlar"),
    ("guvenlik", "/guvenlik", "Güvenlik"),
    ("sss", "/sss", "SSS"),
]

FEATURES = [
    # anahtar, adres, kart başlığı, kart metni, simge, renk
    ("cari", "/ozellikler/cari-hesap", "Veresiye ve cari hesap", "Satış, tahsilat, alış ve ödemeyi saniyeler içinde girin. Her müşterinin ve tedarikçinin bakiyesi kendiliğinden hesaplanır.", "cari", "blue"),
    ("stok", "/ozellikler/stok-takibi", "Stok takibi", "Ürünlerinizi ekleyin; alış, satış, giriş ve çıkışla eldeki miktar her an güncel. Satış müşterinin hesabına kendiliğinden işlenir.", "stok", "green"),
    ("gider", "/ozellikler/gider-takibi", "Gider takibi", "Kira, fatura, maaş… Ödenen ve ödenecek giderleri ayrı görün, vadesi gelen faturayı kaçırmayın.", "gider", "red"),
    ("kasa", "/ozellikler/kasa-ve-raporlar", "Kasa ve nakit akışı", "Nakit ve banka bakiyeniz, ay ay giren ve çıkan para, geciken alacaklar grafiklerle önünüzde.", "kasa", "yellow"),
    ("pdf", "/ozellikler/pdf-ekstre-ve-hatirlatma", "PDF ekstre ve hatırlatma", "Cari hesap ekstresini PDF olarak oluşturun, WhatsApp'tan gönderin. Borcu olan müşteriye kibar bir hatırlatma tek dokunuşla gider.", "pdf", "blue"),
    ("ekip", "/ozellikler/ekip", "Ekiple birlikte", "Çalışanınızı ya da ortağınızı ekleyin; herkes aynı defteri kendi telefonundan görsün, değişiklikler anında eşitlensin.", "ekip", "green"),
]
FEAT = {f[0]: f for f in FEATURES}

# ---------------------------------------------------------------- SSS havuzu (tek kaynak)
FAQ = {
    "muhasebe": ("Hesabım bir muhasebe programının yerine geçer mi?", "Hesabım ön muhasebe ve cari hesap takibi içindir: veresiye, tahsilat, stok, gider ve kasa. Resmî defter, e-fatura ve beyanname işleri için mali müşavirinizle çalışmaya devam edersiniz; Hesabım günlük alacak-borç takibini kolaylaştırır."),
    "kayip": ("Telefonum kaybolursa verilerim gider mi?", "Hayır. Hesabınıza girdiğinizde verileriniz bulutta yedeklenir. Yeni telefonda aynı numarayla girdiğinizde her şey geri gelir."),
    "ekip": ("Çalışanım da aynı defteri kullanabilir mi?", "Evet. Ekip özelliğiyle çalışanınızı ya da ortağınızı ekleyin; herkes kendi telefonundan aynı işletmenin hesaplarını görür, kayıtlar anında eşitlenir."),
    "ekstre": ("Müşteriye hesap ekstresi gönderebilir miyim?", "Evet. Müşterinin sayfasında Paylaş'a dokunun; tüm hareketleri ya da seçtiğiniz tarih aralığını PDF olarak oluşturup WhatsApp, e-posta ya da mesajla gönderin."),
    "stokgider": ("Stok ve gider takibi de var mı?", "Evet. Stok sekmesinde ürünlerinizi, gider sekmesinde kira, fatura ve maaş gibi giderlerinizi takip edersiniz. Stoktan yapılan satış müşterinin hesabına, ödenen gider kasaya kendiliğinden işlenir."),
    "internet": ("İnternet olmadan çalışır mı?", "Bağlantı kısa süre kesilse de girdiğiniz kayıtlar telefonunuzda kalır; internet geri gelince bulutla kendiliğinden eşitlenir."),
    "iptal": ("Premium'u nasıl iptal ederim?", "iPhone'da Ayarlar → Apple Hesabı → Abonelikler bölümünden istediğiniz zaman iptal edebilirsiniz. Dönem sonuna kadar Premium devam eder."),
    "bilgisayar": ("Bilgisayardan kullanabilir miyim?", 'Hesabım telefon için tasarlandı ve en iyi deneyim uygulamadadır. Gerektiğinde mevcut hesabınızla web\'den de <a href="/app" rel="nofollow">giriş yapabilirsiniz</a>.'),
    "ucretsiz": ("Ücretsiz plan ne kadar süre geçerli?", "Başlangıç planı süresizdir. 1 işletme, 4 sekme ve her sekmede 10 kayıtla istediğiniz kadar kullanabilirsiniz; daha fazlasına ihtiyaç duyduğunuzda Premium'a geçersiniz."),
    "odeme": ("Premium'un ödemesi nasıl yapılır?", "Premium uygulamanın içinden, Apple hesabınızla alınır. Kart bilgileriniz bize gelmez; abonelik dönem sonunda yenilenir ve istediğiniz zaman iptal edilebilir."),
    "android": ("Android sürümü var mı?", "Android sürümü hazırlanıyor ve çok yakında Google Play'de olacak. Şu an iPhone'da App Store'dan indirebilirsiniz."),
    "hatirlatma": ("Borç hatırlatması müşteriye nasıl gider?", "Müşterinin sayfasında Ödeme hatırlatması'na dokunduğunuzda, güncel borç tutarıyla hazırlanmış kibar bir mesaj kendi WhatsApp'ınızda açılır. Göndermeden önce mesajı görürsünüz."),
    "birim": ("Hangi birimlerle stok tutabilirim?", "Adet, metre, top, kilogram, litre, paket, koli, kutu, metrekare, metreküp, rulo, gram, ton, santimetre, düzine, çift, takım, set, çuval ve bidon olmak üzere 20 birim vardır."),
    "vade": ("Henüz ödemediğim faturayı nasıl takip ederim?", "Gider sekmesinde ÖDENECEK olarak kaydedin ve isterseniz vadesini girin. Ödediğinizde ÖDEME ile kapatırsınız; kalan tutar kendiliğinden önerilir."),
    "kasa": ("Kasa bakiyesi nasıl hesaplanır?", "Nakit ve banka hesaplarınızın açılış bakiyesine tahsilatlar eklenir, ödemeler düşülür. Her tahsilat ve ödemede paranın nakit mi bankaya mı girdiğini seçtiğiniz için kasa her an günceldir."),
}
SSS_SIRA = ["muhasebe", "kayip", "ekip", "ekstre", "stokgider", "internet", "bilgisayar", "ucretsiz", "odeme", "iptal", "android", "hatirlatma", "birim", "vade", "kasa"]

def faq_html(keys):
    return "\n".join(
        f'              <details><summary>{esc(FAQ[k][0])}</summary><p>{FAQ[k][1]}</p></details>' for k in keys
    )

# ---------------------------------------------------------------- sektörler
SECTORS = [
    {
        "slug": "tekstil", "ad": "Tekstil", "baslik": "Tekstil ve kumaşçılar için cari hesap ve stok takibi",
        "h1": "Kumaşın metresi de, butiğin borcu da kayıtta.",
        "lead": "Metre, top ve kilogramla stok tutun; butiklere yaptığınız satışlar müşterinin hesabına, toptancıdan aldığınız kumaş tedarikçinin hesabına kendiliğinden işlensin.",
        "kart": "Metre, top ve kilo ile stok; butik ve atölye hesapları.",
        "sorun": [("Metre ve top hesabı karışır", "Hangi kumaştan ne kadar kaldığını depoya inmeden bilmek zordur."),
                  ("Vadeli satış birikir", "Butiklere ve atölyelere yapılan satışlar ay sonuna kadar unutulur."),
                  ("Tedarikçi borcu", "Toptancıya ne kadar borcunuz olduğu ayrı bir defterde kalır.")],
        "cozum": ["Metre, top, kilogram ve adet birimleriyle ürün ekleyin", "Müşteriyi seçerek yaptığınız satış hem stoktan düşer hem müşterinin hesabına yazılır",
                  "Tedarikçiden alış stoğu artırır, borcu tedarikçiye yazar", "Ay sonunda her butiğe PDF ekstreyi WhatsApp'tan gönderin", "Azalan kumaş kritik seviyede kırmızıyla uyarır"],
        "ornek": "Bir butiğe 40 metre keten satıp müşteriyi seçtiğinizde stoktan 40 metre düşer, tutar butiğin hesabına borç olarak yazılır. Butik ödeme yaptığında tahsilatı nakit ya da banka olarak girersiniz; kasa ve bakiye birlikte güncellenir.",
        "ozellik": ["stok", "cari", "pdf"],
    },
    {
        "slug": "toptanci", "ad": "Toptancı", "baslik": "Toptancılar için cari hesap ve tahsilat takibi",
        "h1": "Onlarca müşterinin borcu tek ekranda.",
        "lead": "Bayilerinize ve perakendecilere yaptığınız vadeli satışları, tahsilatları ve tedarikçi borçlarınızı tek uygulamada izleyin; kimden ne kadar alacağınız her an önünüzde.",
        "kart": "Çok müşterili vadeli satış, tahsilat ve ekip.",
        "sorun": [("Çok sayıda müşteri", "Her müşterinin bakiyesini ayrı ayrı hesaplamak zaman alır."),
                  ("Geciken tahsilat", "Hangi alacağın ne kadar süredir beklediği gözden kaçar."),
                  ("Sahada çalışan ekip", "Satış elemanının aldığı tahsilat merkeze geç ulaşır.")],
        "cozum": ["Müşteri ve tedarikçi sekmelerinde her hesabın güncel bakiyesi", "Grafiklerde geciken alacakları ve alacakların dağılımını görün",
                  "Ekip üyelerinin girdiği kayıtlar tüm telefonlarda anında eşitlenir", "Raporlarda en çok satış yaptığınız müşteriler ve en çok alış yaptığınız tedarikçiler", "Borcu olan müşteriye tek dokunuşla WhatsApp hatırlatması"],
        "ornek": "Satış elemanınız bir bakkaldan tahsilat aldığında kaydı kendi telefonundan girer; siz aynı anda kendi ekranınızda müşterinin bakiyesinin düştüğünü ve kasanın arttığını görürsünüz.",
        "ozellik": ["cari", "ekip", "kasa"],
    },
    {
        "slug": "bakkal-market", "ad": "Bakkal & market", "baslik": "Bakkal ve marketler için veresiye defteri uygulaması",
        "h1": "Mahallenin veresiye defteri artık telefonda.",
        "lead": "Kâğıt defterdeki veresiyeleri telefona taşıyın. Tutarı yazıp EKLE'ye dokunun; kimin ne kadar borcu olduğunu saniyede görün, hatırlatmayı WhatsApp'tan kibarca gönderin.",
        "kart": "Hızlı veresiye kaydı ve WhatsApp hatırlatma.",
        "sorun": [("Defter kaybolur ya da yıpranır", "Yıllardır tutulan veresiye defteri tek bir kazayla gidebilir."),
                  ("Küçük tutarlar birikir", "Günlük küçük alışverişler toplandığında ciddi bir alacağa dönüşür."),
                  ("Hatırlatmak zordur", "Komşuya borcunu yüz yüze hatırlatmak çoğu zaman mahcup eder.")],
        "cozum": ["Tutarı yazıp tek dokunuşla satış ya da tahsilat girin", "Her müşterinin toplam borcu kendiliğinden hesaplanır",
                  "Hatırlatma mesajı güncel borç tutarıyla hazırlanır, kendi WhatsApp'ınızdan gider", "Kira, elektrik ve maaş gibi giderleri de aynı uygulamada tutun", "Uygulama kilidiyle defterinizi yalnızca siz açın"],
        "ornek": "Müşteriniz 350 ₺'lik alışverişi veresiye yazdırdığında adını seçip tutarı girersiniz. Ay sonunda borcu biriken müşterilere tek dokunuşla hatırlatma gönderirsiniz.",
        "ozellik": ["cari", "pdf", "gider"],
    },
    {
        "slug": "nalbur", "ad": "Nalbur", "baslik": "Nalbur ve hırdavatçılar için stok ve cari takibi",
        "h1": "Usta hesabı da, malzeme stoğu da düzenli.",
        "lead": "Ustalara ve müteahhitlere yaptığınız veresiye satışları, binlerce kalem malzemenin stoğunu ve tedarikçi borçlarınızı tek uygulamada tutun.",
        "kart": "Usta ve müteahhit hesapları, çok kalemli stok.",
        "sorun": [("Ustaya veresiye", "İş bitince ödenecek malzemeler ay boyunca birikir."),
                  ("Çok çeşit ürün", "Adetle, kiloyla, metreyle satılan ürünlerin stoğu karışır."),
                  ("Biten malzeme", "Bir ürünün bittiği ancak müşteri istediğinde fark edilir.")],
        "cozum": ["Adet, kilogram, metre, paket, koli ve çuval gibi birimlerle stok", "Satışa müşteriyi seçince tutar ustanın hesabına yazılır",
                  "Kritik seviyeye düşen ürün kırmızıyla uyarır", "Ustaya dönemlik ekstreyi PDF olarak gönderin", "Tedarikçiden alışlar stoğa ve tedarikçi hesabına birlikte işlenir"],
        "ornek": "Bir ustaya 3 çuval çimento ve 20 metre kablo verdiğinizde iki satırı girersiniz; stok düşer, ustanın borcu artar. İş bittiğinde ustaya ekstreyi gönderir, ödemeyi tahsilat olarak kaydedersiniz.",
        "ozellik": ["stok", "cari", "pdf"],
    },
    {
        "slug": "oto-tamir", "ad": "Oto tamir", "baslik": "Oto tamir ve servisler için cari hesap takibi",
        "h1": "Servis alacakları ve parça borçları kontrol altında.",
        "lead": "Yaptığınız işin tutarını müşterinin hesabına yazın, parçacıya olan borcunuzu tedarikçi olarak izleyin; nakit ve kartla gelen tahsilatlar kasanıza doğru işlensin.",
        "kart": "Servis alacakları, parçacı borçları, kasa.",
        "sorun": [("İş bitti, ödeme sonra", "Aracı teslim ettikten sonra kalan tutar kolayca unutulur."),
                  ("Parçacıya borç", "Farklı parçacılardan alınan malzemelerin borcu dağınık kalır."),
                  ("Nakit ve kart karışır", "Gün sonunda kasada ne olması gerektiği belli olmaz.")],
        "cozum": ["Satışın açıklamasına plakayı ve yapılan işi yazın", "Parçacıları tedarikçi olarak ekleyin, alış ve ödemeleri izleyin",
                  "Tahsilatın nakit mi bankaya mı girdiğini seçin; kasa ayrı ayrı güncellenir", "Kira, elektrik ve maaşı gider sekmesinde tutun", "Müşteriye kalan borcunu WhatsApp'tan hatırlatın"],
        "ornek": "Bir aracın bakımı için 6.500 ₺'lik işi müşterinin hesabına yazarsınız; müşteri 4.000 ₺'yi kartla öder. Kalan 2.500 ₺ müşterinin bakiyesinde görünür, ödenen tutar banka hesabınıza işlenir.",
        "ozellik": ["cari", "kasa", "gider"],
    },
    {
        "slug": "kafe-restoran", "ad": "Kafe & restoran", "baslik": "Kafe ve restoranlar için tedarikçi ve gider takibi",
        "h1": "Tedarikçi faturası, kira, maaş: hepsi tek yerde.",
        "lead": "Toptancılardan yaptığınız alışları ve ödemeleri, ödenecek faturaları vadesiyle, kurumsal müşterilerinizin hesabını tek uygulamada izleyin.",
        "kart": "Tedarikçi borçları, ödenecek faturalar, giderler.",
        "sorun": [("Çok sayıda tedarikçi", "Sebzeci, kasap, içecek bayisi… Her birine ne kadar borcunuz olduğu karışır."),
                  ("Sabit giderler", "Kira, elektrik, doğalgaz ve maaşların hangisinin ödendiği takip edilmez."),
                  ("Kurumsal hesaplar", "Ay sonu ödeyen firmaların ve düzenli müşterilerin hesabı dağınıktır.")],
        "cozum": ["Tedarikçilere yapılan alış ve ödemeler, her birinin güncel bakiyesiyle", "Ödenecek faturaları vadesiyle kaydedin, ödediğinizde kapatın",
                  "Raporlarda dönemin satış, alış ve gider farkı", "Ekip üyeleriniz kayıtları kendi telefonundan girer", "Kurumsal müşterilerinize ay sonu ekstresi gönderin"],
        "ornek": "Elektrik faturası geldiğinde ÖDENECEK olarak vadesiyle kaydedersiniz; ana ekranda bu ay ödenecek tutar kırmızıyla görünür. Ödediğinizde ÖDEME ile kapatırsınız, kasa güncellenir.",
        "ozellik": ["gider", "cari", "ekip"],
    },
    {
        "slug": "mobilya", "ad": "Mobilya", "baslik": "Mobilyacılar için kaporalı satış ve cari hesap takibi",
        "h1": "Kaporalı ve parça parça ödenen satışlar kayıtta.",
        "lead": "Satışın tamamını müşterinin hesabına yazın, kaporayı ve sonraki ödemeleri tahsilat olarak girin; kalan tutar her an görünsün.",
        "kart": "Kapora, kalan bakiye ve atölye borçları.",
        "sorun": [("Kapora alınır, kalan sonra", "Teslimattan sonra kalan tutarın takibi zorlaşır."),
                  ("Parça parça ödeme", "Birden fazla ödemenin toplamı kâğıtta kolayca karışır."),
                  ("Atölye ve tedarikçi", "Ürettirdiğiniz ya da aldığınız ürünlerin borcu ayrı bir yerde kalır.")],
        "cozum": ["Satışı müşterinin hesabına yazın, kapora ve ödemeleri tahsilat olarak ekleyin", "Kalan bakiye her ödemeden sonra kendiliğinden güncellenir",
                  "Satış açıklamasına ürünü ve teslim tarihini not edin", "Müşteriye ödemelerini gösteren PDF ekstre gönderin", "Atölye ve tedarikçilere olan borcunuzu ayrı sekmede izleyin"],
        "ornek": "45.000 ₺'lik bir koltuk takımı için 10.000 ₺ kapora alırsınız. Satışı ve kaporayı girdiğinizde müşterinin bakiyesinde 35.000 ₺ görünür; teslimatta yapılan her ödeme bakiyeyi düşürür.",
        "ozellik": ["cari", "pdf", "kasa"],
    },
    {
        "slug": "kirtasiye", "ad": "Kırtasiye", "baslik": "Kırtasiyeler için stok ve kurum hesabı takibi",
        "h1": "Okul, kurum ve veli hesapları tek yerde.",
        "lead": "Okullara ve kurumlara yaptığınız toplu satışları, sezon öncesi yaptığınız stok alımlarını ve tedarikçi borçlarınızı tek uygulamada tutun.",
        "kart": "Kurum hesapları ve sezonluk stok.",
        "sorun": [("Kurumlar sonra öder", "Okul ve şirketlerin toplu alımları dönem sonunda ödenir."),
                  ("Sezon yoğunluğu", "Okul açılışında hangi üründen ne kadar kaldığı belirsizleşir."),
                  ("Çok kalem ürün", "Paket, koli, düzine ile alınıp adetle satılan ürünler karışır.")],
        "cozum": ["Kurumları müşteri olarak ekleyin, toplu satışları hesaplarına yazın", "Adet, paket, koli, kutu ve düzine birimleriyle stok",
                  "Kritik seviyeye düşen ürün kırmızıyla uyarır", "Kuruma dönemlik ekstreyi PDF olarak gönderin", "Tedarikçi alışları ve ödemeleri ayrı sekmede"],
        "ornek": "Bir okula 120 adet defter ve 60 kutu kalem satıp okulu müşteri olarak seçtiğinizde stok düşer, tutar okulun hesabına yazılır. Dönem sonunda ekstreyi gönderip ödemeyi tahsil edersiniz.",
        "ozellik": ["stok", "cari", "pdf"],
    },
]

# ---------------------------------------------------------------- özellik ayrıntıları
DETAIL = {
    "cari": {
        "baslik": "Veresiye defteri ve cari hesap takip programı",
        "desc": "Müşteri ve tedarikçi cari hesaplarını telefonda tutun: satış, tahsilat, alış, ödeme, devir, iade ve indirim. Bakiye kendiliğinden hesaplanır.",
        "h1": "Kimin ne kadar borcu var, bir bakışta.",
        "lead": "Müşteri ve tedarikçilerinizin hesabını tek dokunuşla tutun. Satış, tahsilat, alış ve ödeme girildikçe bakiye kendiliğinden hesaplanır.",
        "img": ("cari", "iPhone'da müşteri hesabı: satışlar, tahsilat ve toplam bakiye"),
        "h2": "Veresiye defterinin yaptığı her şey, daha düzenli.",
        "ticks": ["Satış, tahsilat, alış ve ödeme; ayrıca devir, iade ve indirim kayıtları", "Müşteriler ve tedarikçiler ayrı sekmelerde, her birinin güncel bakiyesiyle",
                  "Tahsilat ve ödemede paranın nakit mi bankaya mı girdiğini seçin; kasa kendiliğinden güncellenir", "Her harekete tarih ve açıklama ekleyin, sonradan düzenleyin",
                  "Yanlışlıkla silinen kaydı tek dokunuşla geri alın", "Arama ile müşteriyi saniyeler içinde bulun"],
        "adim": [("Müşterinizi ekleyin", "Adını ve isterseniz telefon numarasını yazın; müşteri ya da tedarikçi sekmesine eklenir."),
                 ("Tutarı girin", "Hareket türünü seçin, tutarı yazın ve EKLE'ye dokunun."),
                 ("Bakiyeyi görün", "Müşterinin borcu, sekmenin toplamı ve kasa anında güncellenir.")],
        "sss": ["ekstre", "ekip", "kasa"], "ilgili": ["pdf", "kasa", "stok"],
    },
    "stok": {
        "baslik": "Stok takip programı ve uygulaması",
        "desc": "Ürünlerinizi 20 farklı birimle ekleyin; alış, satış, giriş ve çıkışla stok her an güncel. Satış müşterinin, alış tedarikçinin hesabına işlenir.",
        "h1": "Mal girer, mal çıkar; stok kendini tutar.",
        "lead": "Ürünlerinizi birimiyle ekleyin; alış, satış, giriş ve çıkışla eldeki miktar her an güncel kalsın. Satışlar müşterinin, alışlar tedarikçinin hesabına kendiliğinden işlensin.",
        "img": ("stok", "iPhone'da ürün sayfası: başlangıç, alış, satış ve iade hareketleri, eldeki stok"),
        "h2": "Depoya inmeden ne kaldığını bilin.",
        "ticks": ["Metre, adet, kilogram, top, koli… 20 farklı birim", "Başlangıç, alış, satış, giriş ve çıkış hareketleri; müşteri iadesi, fire ve hasar gibi nedenlerle",
                  "Müşteri seçerek yaptığınız satış o müşterinin hesabına yazılır", "Tedarikçiden alış stoğu artırır, borcu tedarikçiye yazar",
                  "Maliyet alışların ortalama fiyatıyla hesaplanır; raporlarda eldeki stok değerini görün", "Kritik seviyeye düşen ürün kırmızıyla uyarır"],
        "adim": [("Ürünü ekleyin", "Adını, birimini, alış ve satış fiyatını ve isterseniz kritik seviyesini girin."),
                 ("Hareketi girin", "Miktarı yazın, türünü seçin; satışta müşteriyi, alışta tedarikçiyi seçebilirsiniz."),
                 ("Stoğu izleyin", "Eldeki miktar, müşteri bakiyesi ve kasa birlikte güncellenir.")],
        "sss": ["birim", "stokgider"], "ilgili": ["cari", "kasa", "gider"],
    },
    "gider": {
        "baslik": "Gider takip programı: işletme giderleri",
        "desc": "Kira, fatura ve maaş gibi işletme giderlerini ayrı sekmede tutun. Ödenen ve ödenecek giderleri vadesiyle görün, raporlarda satış − alış − gider farkını izleyin.",
        "h1": "Kira, fatura, maaş: hepsi kayıt altında.",
        "lead": "İşletmenizin giderlerini ayrı bir sekmede tutun; ödenenleri ve ödenecekleri ayrı görün, vadesi gelen faturayı kaçırmayın.",
        "img": ("gider", "iPhone'da giderler sekmesi: kira, elektrik ve maaş kalemleri"),
        "h2": "Para nereye gidiyor, net görün.",
        "ticks": ["Kira, elektrik, su, maaş gibi hazır kalemlerle saniyeler içinde kurulum", "Ödenen gideri nakitten ya da bankadan düştüğünüz anda kasa güncellenir",
                  "Henüz ödemediğiniz faturayı vadesiyle ödenecek olarak kaydedin", "Ödeme yaparken kalan tutar kendiliğinden önerilir",
                  "Bu ayki toplam gider ve ödenecek tutar ana ekranda", "Raporlarda dönemin satış − alış − gider farkı"],
        "adim": [("Gider sekmesini açın", "Yeni sekme eklerken Gider sekmesi'ni seçin, hazır kalemlerden istediklerinizi ekleyin."),
                 ("Gideri girin", "Ödediyseniz GİDER, ödemediyseniz ÖDENECEK; ödemeyi sonra ÖDEME ile kapatın."),
                 ("Raporu görün", "Aylık gider toplamı ve ödenecekler ana ekranda ve raporlarda.")],
        "sss": ["vade", "kasa"], "ilgili": ["kasa", "cari", "stok"],
    },
    "kasa": {
        "baslik": "Kasa takibi, nakit akışı ve raporlar",
        "desc": "Nakit ve banka bakiyeniz, aylık giren ve çıkan para, geciken alacaklar ve dönem raporları tek uygulamada.",
        "h1": "Kasada ne var, bu ay ne girdi ne çıktı?",
        "lead": "Nakit ve banka bakiyeniz, ay ay giren ve çıkan para, geciken alacaklar ve dönem raporları tek yerde.",
        "img": ("ana", "iPhone'da ana ekran: aylık nakit akışı, kasa ve müşteri bakiyeleri"),
        "h2": "İşletmenizin durumu tek ekranda.",
        "ticks": ["Nakit ve banka hesapları ayrı; toplam kasa ana ekranda", "Aylık nakit akışı: giren (tahsilat) ve çıkan (ödeme) para karşılaştırmalı",
                  "Grafiklerle aylık satış ve alış, alacakların dağılımı ve geciken alacaklar", "Seçtiğiniz döneme ait rapor: satış, alış, gider, kasaya giren ve çıkan",
                  "En çok satış yapılan müşteriler, en çok alış yapılan tedarikçiler ve kritik stoklar", "Raporu tek dokunuşla kopyalayıp paylaşın"],
        "adim": [("Açılış bakiyesini girin", "Nakit ve banka hesaplarınızda bugün ne olduğunu bir kez yazın."),
                 ("Hareketleri girin", "Tahsilat ve ödemede paranın nakit mi banka mı olduğunu seçin."),
                 ("Raporu açın", "Dönem seçin; satış, alış, gider ve kasa hareketleri önünüzde.")],
        "sss": ["kasa", "internet"], "ilgili": ["cari", "gider", "pdf"],
    },
    "pdf": {
        "baslik": "Cari hesap ekstresi (PDF) ve borç hatırlatma",
        "desc": "Cari hesap ekstresini PDF olarak oluşturup WhatsApp, e-posta ya da mesajla gönderin. Borcu olan müşteriye kibar hatırlatma tek dokunuşla.",
        "h1": "Ekstreyi gönderin, borcu kibarca hatırlatın.",
        "lead": "Cari hesap ekstresini PDF olarak oluşturun, WhatsApp'tan ya da e-postayla gönderin. Borcu olan müşteriye hazır bir hatırlatma mesajı tek dokunuşla gider.",
        "img": ("cari", "iPhone'da müşteri hesabı ve paylaş düğmesi"),
        "h2": "Tahsilatı hızlandıran iki dokunuş.",
        "ticks": ["Tüm hareketler ya da seçtiğiniz tarih aralığı, saatiyle birlikte", "Hareketler, tarihler ve güncel bakiyeyle okunaklı bir ekstre",
                  "WhatsApp, e-posta ya da mesajla gönderin veya dosyalara kaydedin", "Hatırlatma mesajı güncel borç tutarıyla hazırlanır",
                  "Mesaj kendi WhatsApp'ınızdan gider; göndermeden önce görürsünüz", "Müşteriniz neye ne kadar borçlu olduğunu açıkça görür"],
        "adim": [("Müşteriyi açın", "Ekstre göndermek istediğiniz müşterinin sayfasına girin."),
                 ("Paylaş'a dokunun", "Tüm hareketleri ya da bir tarih aralığını seçip PDF'i oluşturun."),
                 ("Gönderin", "WhatsApp'ı ya da başka bir uygulamayı seçin; ekstre müşterinize gider.")],
        "sss": ["ekstre", "hatirlatma"], "ilgili": ["cari", "kasa", "ekip"],
    },
    "ekip": {
        "baslik": "Ekiple birlikte kullanım: ortak defter",
        "desc": "Çalışanınızı ya da ortağınızı ekibe davet edin; herkes kendi telefonundan aynı işletmenin hesaplarını görsün, kayıtlar anında eşitlensin.",
        "h1": "Aynı defter, herkesin telefonunda.",
        "lead": "Çalışanınızı ya da ortağınızı ekibe davet edin; herkes kendi telefonundan aynı işletmenin hesaplarını görsün, kayıtlar anında eşitlensin.",
        "img": ("ana", "iPhone'da işletmenin ana ekranı"),
        "h2": "Dükkânda, depoda, sahada aynı kayıtlar.",
        "ticks": ["Davet mesajıyla ekip üyesi ekleyin", "Her üyenin hangi işletmeleri göreceğini siz seçin",
                  "Bir üyenin girdiği kayıt tüm telefonlarda anında görünür", "Üyeyi istediğiniz zaman ekipten çıkarın",
                  "Birden fazla işletmeyi ayrı ayrı yönetin", "Herkes kendi telefon numarasıyla girer; şifre paylaşmanız gerekmez"],
        "adim": [("Ekip üyesi ekleyin", "Ekip sayfasında davet mesajını oluşturup çalışanınıza gönderin."),
                 ("Erişimi seçin", "Üyenin hangi işletmeleri görebileceğini belirleyin."),
                 ("Birlikte çalışın", "Kayıtlar herkesin telefonunda anında eşitlenir.")],
        "not": 'Ekip özelliği Premium plandadır. <a href="/fiyatlar">Fiyatları inceleyin</a>.',
        "sss": ["ekip", "kayip"], "ilgili": ["cari", "kasa", "stok"],
    },
}

# ---------------------------------------------------------------- parçalar
def stores(center=False):
    c = " center" if center else ""
    return f'''<div class="stores{c}">
                <a class="store store-ios" href="{IOS}" aria-label="App Store'dan indirin">
                  {I_APPLE}
                  <span><small>İndirin</small>App Store</span>
                </a>
                <span class="store store-and is-soon" role="img" aria-label="Google Play: Android sürümü yakında">
                  {I_PLAY}
                  <span><small>Android</small>Google Play</span>
                  <em class="soon">Yakında</em>
                </span>
              </div>'''

def _nav_attr(k, active):
    if k == active[0] and active[1]:
        return ' aria-current="page"'
    if k == active[0]:
        return ' class="on"'
    return ""

def header(active):
    links = "\n".join(f'            <a href="{u}"{_nav_attr(k, active)}>{t}</a>' for k, u, t in NAV)
    mlinks = "\n".join(f'          <a href="{u}"{_nav_attr(k, active)}>{t}</a>' for k, u, t in NAV)
    return f'''      <a class="skip" href="#icerik">İçeriğe geç</a>
      <header class="hdr" id="ust">
        <div class="wrap hdr-in">
          <a class="brand" href="/" aria-label="Hesabım Muhasebe ana sayfa">
            <img src="/logo.svg" width="36" height="36" alt="" />
            <span>Hesabım <b>Muhasebe</b></span>
          </a>
          <nav class="nav" aria-label="Ana menü">
{links}
          </nav>
          <div class="hdr-act">
            <a class="lnk" href="/app" rel="nofollow">Giriş yap</a>
            <a class="btn btn-pri js-store" href="{IOS}" data-store="auto">
              {I_INDIR}
              <span>Uygulamayı indir</span>
            </a>
            <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="Menüyü aç">{I_MENU}</button>
          </div>
        </div>
        <nav class="wrap mnav" id="menu" aria-label="Menü" hidden>
{mlinks}
          <a href="/app" rel="nofollow">Giriş yap</a>
        </nav>
      </header>'''

def footer():
    urun = "".join(f'<a href="{u}">{t}</a>' for k, u, t in NAV)
    return f'''      <footer class="ftr">
        <div class="wrap ftr-in">
          <div class="ftr-brand">
            <a class="brand" href="/"><img src="/logo.svg" width="32" height="32" alt="" /><span>Hesabım <b>Muhasebe</b></span></a>
            <p>Esnaf ve küçük işletmeler için veresiye defteri, cari hesap, stok, gider ve kasa takibi.</p>
            <!--email_off--><a class="mail" href="mailto:destek@hesabimmuhasebe.com">destek@hesabimmuhasebe.com</a><!--/email_off-->
          </div>
          <nav aria-label="Ürün"><h3>Ürün</h3>{urun}<a class="js-store" data-store="auto" href="{IOS}">Uygulamayı indir</a><a href="/app" rel="nofollow">Giriş yap</a></nav>
          <nav aria-label="Destek"><h3>Destek</h3><a href="/destek">Yardım ve destek</a><a href="/hesap-sil">Hesap silme</a><a href="/en/support" hreflang="en">English</a><a href="/de/hilfe" hreflang="de">Deutsch</a></nav>
          <nav aria-label="Yasal"><h3>Yasal</h3><a href="/gizlilik">Gizlilik politikası</a><a href="/kvkk">KVKK aydınlatma metni</a><a href="/kullanim-kosullari">Kullanım koşulları</a><a href="/cerez-politikasi">Çerez politikası</a><button type="button" class="lnk js-cookie-prefs">Çerez tercihleri</button></nav>
        </div>
        <div class="wrap ftr-bot"><span>© 2026 Hesabım Muhasebe</span><span>Apple, App Store; Google Play ilgili şirketlerin ticari markalarıdır.</span></div>
      </footer>

      <!-- Bilgisayarda ve Android'de "Uygulamayı indir": mağaza seçimi -->
      <div class="sheet" id="indir" role="dialog" aria-modal="true" aria-labelledby="indir-baslik" hidden>
        <div class="sheet-card">
          <button class="sheet-x" type="button" aria-label="Kapat" data-close>×</button>
          <img src="/logo.svg" width="56" height="56" alt="" />
          <h2 id="indir-baslik">Uygulamayı indirin</h2>
          <p>Hesabım en iyi telefonda çalışır. iPhone'unuzda App Store'u açıp <b>“Hesabım Muhasebe”</b> diye aratın ya da aşağıdan indirin. Android sürümü çok yakında.</p>
          {stores(True)}
          <a class="web-alt" href="/app" rel="nofollow">Bilgisayardan devam etmek istiyorum</a>
        </div>
      </div>

      <!-- Çerez tercihleri: yalnızca isteğe bağlı bir ölçüm/reklam aracı eklendiğinde kendiliğinden açılır -->
      <div class="cookie" id="cerez" role="dialog" aria-labelledby="cerez-baslik" hidden>
        <h2 id="cerez-baslik">Çerez tercihleri</h2>
        <p>Sitenin çalışması için gereken zorunlu çerezler her zaman açıktır. Analiz ve pazarlama çerezleri yalnızca onay verirseniz çalışır. <a href="/cerez-politikasi">Çerez politikası</a></p>
        <div class="cookie-opts" hidden>
          <label><input type="checkbox" checked disabled /> Zorunlu çerezler</label>
          <label><input type="checkbox" id="cerez-analiz" /> Analiz çerezleri</label>
          <label><input type="checkbox" id="cerez-pazarlama" /> Pazarlama çerezleri</label>
        </div>
        <div class="cookie-btns">
          <button type="button" class="btn btn-ghost" data-cookie="reject">Tümünü reddet</button>
          <button type="button" class="btn btn-ghost" data-cookie="prefs">Tercihler</button>
          <button type="button" class="btn btn-ghost" data-cookie="save" hidden>Seçimi kaydet</button>
          <button type="button" class="btn btn-ghost" data-cookie="accept">Tümünü kabul et</button>
        </div>
      </div>'''

def cta(h="Defterinizi bugün telefona taşıyın.", p="Kurulum bir dakika sürer. Kâğıt defterdeki ilk müşterinizi ekleyin, farkı hemen görün."):
    return f'''        <section class="cta">
          <div class="wrap cta-in">
            <h2>{h}</h2>
            <p>{p}</p>
            {stores(True)}
          </div>
        </section>'''

def crumbs(items):
    """items: [(ad, adres)], son öğe bulunulan sayfa"""
    lis = ['<li><a href="/">Ana sayfa</a></li>']
    for i, (ad, u) in enumerate(items):
        if i == len(items) - 1:
            lis.append(f'<li><span aria-current="page">{ad}</span></li>')
        else:
            lis.append(f'<li><a href="{u}">{ad}</a></li>')
    return f'<nav class="crumbs" aria-label="Konum"><ol>{"".join(lis)}</ol></nav>'

def breadcrumb_ld(items):
    el = [{"@type": "ListItem", "position": 1, "name": "Ana sayfa", "item": SITE + "/"}]
    for i, (ad, u) in enumerate(items):
        el.append({"@type": "ListItem", "position": i + 2, "name": strip_tags(ad), "item": SITE + u})
    return {"@type": "BreadcrumbList", "itemListElement": el}

def phero(items, h1, lead, img=None, show_stores=True):
    st = ("\n              " + stores()) if show_stores else ""
    if img:
        key, alt = img
        return f'''        <section class="phero has-device">
          <div class="wrap phero-in has-art">
            <div class="phero-copy">
              {crumbs(items)}
              <h1>{h1}</h1>
              <p class="lead">{lead}</p>{st}
            </div>
            <div class="phero-art"><img class="device" src="/site/telefon-{key}.webp" width="640" height="1311" alt="{esc(alt)}" fetchpriority="high" /></div>
          </div>
        </section>'''
    return f'''        <section class="phero">
          <div class="wrap phero-in">
            {crumbs(items)}
            <h1>{h1}</h1>
            <p class="lead">{lead}</p>{st}
          </div>
        </section>'''

def ticks(items, two=False):
    c = ' class="ticks two"' if two else ' class="ticks"'
    return f"<ul{c}>" + "".join(f"<li>{t}</li>" for t in items) + "</ul>"

def feature_card(k, tag="article"):
    _, u, t, p, ic, col = FEAT[k]
    return f'''              <a class="card" href="{u}">
                <span class="ic ic-{col}">{IC[ic]}</span>
                <h3>{t}</h3>
                <p>{p}</p>
                <span class="more">Ayrıntılar</span>
              </a>'''

def steps(items):
    lis = "\n".join(f"              <li><b>{i+1}</b><h3>{h}</h3><p>{p}</p></li>" for i, (h, p) in enumerate(items))
    return f'            <ol class="steps">\n{lis}\n            </ol>'

# ---------------------------------------------------------------- sayfa iskeleti
def kisa_baslik(title):
    """Arama sonucunda kesilmesin diye uzun başlıklarda marka eki kısaltılır (en çok ~65 karakter)"""
    ek = " – Hesabım Muhasebe"
    if title.endswith(ek) and len(title) > 65:
        return title[: -len(ek)] + " – Hesabım"
    return title

def page(path, title, desc, body, active, ld=None, og_title=None, robots="index, follow, max-image-preview:large", og_type="website"):
    url = SITE + path
    og_title = og_title or title
    title = kisa_baslik(title)
    graph = [x for x in (ld or []) if x]
    ld_html = ""
    if graph:
        ld_html = '\n    <script type="application/ld+json">\n' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=2) + "\n    </script>"
    return f'''<!doctype html>
<html lang="tr" class="is-site">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#1e3a5f" />
    <title>{esc(title)}</title>
    <meta name="description" content="{esc(desc)}" />
    <link rel="canonical" href="{url}" />
    <meta name="robots" content="{robots}" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" />
    <link rel="icon" type="image/svg+xml" href="/logo.svg" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <meta name="apple-itunes-app" content="app-id=6826814944" />
    <meta property="og:type" content="{og_type}" />
    <meta property="og:locale" content="tr_TR" />
    <meta property="og:site_name" content="Hesabım Muhasebe" />
    <meta property="og:title" content="{esc(og_title)}" />
    <meta property="og:description" content="{esc(desc)}" />
    <meta property="og:url" content="{url}" />
    <meta property="og:image" content="{SITE}/site/paylasim.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="/site/site.css" />{ld_html}
    <script src="/site/site.js" defer></script>
  </head>
  <body>
    <div id="site" class="site">
{header(active)}

      <main id="icerik">
{body}
      </main>

{footer()}
    </div>
  </body>
</html>
'''

PAGES = []  # (adres, dosya, öncelik)

def write(path, rel, html, prio="0.7"):
    full = os.path.join(PUB, rel)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(html)
    PAGES.append((path, prio))

# ---------------------------------------------------------------- Özellikler
def build_features():
    cards = "\n".join(feature_card(k) for k, *_ in FEATURES)
    duo = []
    for i, (k, kicker, h2, items) in enumerate([
        ("cari", "Cari hesap", "Kimin ne kadar borcu var, bir bakışta.", ["Satış, tahsilat, alış, ödeme; ayrıca devir, iade ve indirim", "Tahsilatın nakit mi bankaya mı girdiği kasaya işlenir", "Tarih aralığı seçerek PDF ekstre, tek dokunuşla paylaşım"]),
        ("stok", "Stok", "Mal girer, mal çıkar; stok kendini tutar.", ["Metre, adet, kilogram, top… 20 birim", "Tedarikçiden alış stoğu artırır, borcu tedarikçiye yazar", "Kritik seviyeye düşen ürün kırmızıyla uyarır"]),
        ("gider", "Gider", "Kira, fatura, maaş: hepsi kayıt altında.", ["Hazır kalemlerle saniyeler içinde kurulum", "Ödendi mi, ödenecek mi; vadesiyle birlikte", "Raporlarda satış − alış − gider farkı"]),
    ]):
        u = FEAT[k][1]
        img = DETAIL[k]["img"]
        rev = " rev" if i == 1 else ""
        duo.append(f'''          <div class="wrap duo{rev}">
            <div class="duo-copy">
              <p class="kicker">{kicker}</p>
              <h2 class="h2">{h2}</h2>
              {ticks(items)}
              <a class="more" href="{u}">{FEAT[k][2]} ayrıntıları</a>
            </div>
            <div class="duo-art"><img class="device sm" src="/site/telefon-{img[0]}.webp" width="640" height="1311" loading="lazy" alt="{esc(img[1])}" /></div>
          </div>''')
    extra = [("Notlar", "İşletmenizle ilgili notları uygulamada tutun, arayıp bulun."),
             ("Arşiv", "Artık çalışmadığınız müşteriyi silmeden arşive kaldırın."),
             ("Uygulama kilidi", "Face ID, Touch ID ya da cihaz şifresiyle defterinizi kilitleyin."),
             ("17 dil, açık ve koyu tema", "Uygulamayı dilediğiniz dilde ve görünümde kullanın.")]
    minis = "\n".join(f'              <div class="mini"><h3>{h}</h3><p>{p}</p></div>' for h, p in extra)
    body = f'''{phero([("Özellikler", "/ozellikler/")], "İşletmenizin hesabı tek uygulamada.", "Veresiye ve cari hesap, stok, gider, kasa, PDF ekstre ve ekip. Bir özelliğe dokunun, ayrıntılarını görün.")}

        <section class="sec sec-alt">
          <div class="wrap">
            <h2 class="h2">Altı temel özellik</h2>
            <p class="sub">Her biri günlük işinizi kısaltmak için tasarlandı.</p>
            <div class="grid">
{cards}
            </div>
          </div>
        </section>

        <section class="sec">
{chr(10).join(duo)}
        </section>

        <section class="sec sec-alt">
          <div class="wrap">
            <h2 class="h2">Ayrıca</h2>
            <div class="grid g4">
{minis}
            </div>
          </div>
        </section>

{cta()}'''
    items = [("Özellikler", "/ozellikler/")]
    write("/ozellikler/", "ozellikler/index.html",
          page("/ozellikler/", "Özellikler: cari, stok, gider ve kasa takibi – Hesabım Muhasebe", "Hesabım Muhasebe'nin özellikleri: veresiye ve cari hesap, stok takibi, gider takibi, kasa ve raporlar, PDF ekstre ve WhatsApp hatırlatma, ekiple kullanım.",
               body, ("ozellikler", True), [breadcrumb_ld(items)]), "0.9")

    for k, u, t, *_ in FEATURES:
        d = DETAIL[k]
        items = [("Özellikler", "/ozellikler/"), (t, u)]
        ilgili = "\n".join(feature_card(x) for x in d["ilgili"])
        note = f'\n            <div class="note" style="margin-top:24px"><p>{d["not"]}</p></div>' if d.get("not") else ""
        body = f'''{phero(items, d["h1"], d["lead"], d["img"])}

        <section class="sec">
          <div class="wrap">
            <p class="kicker">Neler yapabilirsiniz</p>
            <h2 class="h2">{d["h2"]}</h2>
            {ticks(d["ticks"], two=True)}{note}
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap">
            <p class="kicker">Nasıl kullanılır</p>
            <h2 class="h2">Üç adımda.</h2>
{steps(d["adim"])}
          </div>
        </section>

        <section class="sec">
          <div class="wrap narrow">
            <p class="kicker">Sık sorulan sorular</p>
            <h2 class="h2">{t} hakkında</h2>
            <div class="faq">
{faq_html(d["sss"])}
            </div>
            <p class="faq-more"><a class="more" href="/sss">Tüm sorular</a></p>
          </div>
        </section>
{rehber_linkleri(k)}
        <section class="sec sec-alt">
          <div class="wrap">
            <div class="sec-head"><h2 class="h2">Diğer özellikler</h2><a class="more" href="/ozellikler/">Tüm özellikler</a></div>
            <div class="grid">
{ilgili}
            </div>
          </div>
        </section>

{cta()}'''
        write(u, u.lstrip("/") + ".html",
              page(u, f"{d['baslik']} – Hesabım Muhasebe", d["desc"], body, ("ozellikler", False), [breadcrumb_ld(items)]), "0.8")

# ---------------------------------------------------------------- Sektörler
def sector_chips(current=None):
    a = []
    for s in SECTORS:
        cur = ' aria-current="page"' if s["slug"] == current else ""
        a.append(f'<a href="/sektorler/{s["slug"]}"{cur}>{s["ad"]}</a>')
    return "".join(a)

def build_sectors():
    cards = "\n".join(f'''              <a class="card" href="/sektorler/{s["slug"]}">
                <span class="ic ic-{["blue","green","red","yellow"][i % 4]}">{IC["dukkan"]}</span>
                <h3>{s["ad"]}</h3>
                <p>{s["kart"]}</p>
                <span class="more">İncele</span>
              </a>''' for i, s in enumerate(SECTORS))
    items = [("Sektörler", "/sektorler/")]
    body = f'''{phero(items, "Her işletmeye uyan bir defter.", "Tekstilden nalbura, bakkaldan oto tamire kadar esnaf ve küçük işletmeler Hesabım'ı kendi işine göre kullanıyor. Sektörünüzü seçin, nasıl kullanabileceğinizi görün.")}

        <section class="sec sec-alt">
          <div class="wrap">
            <h2 class="h2">Sektörünüzü seçin</h2>
            <div class="grid g4">
{cards}
            </div>
            <p class="fine">Sektörünüz listede yok mu? Hesabım alacak, borç, stok ve gider tutan her işletmeye uyar. <a href="/ozellikler/">Tüm özellikleri inceleyin</a>.</p>
          </div>
        </section>

{cta()}'''
    write("/sektorler/", "sektorler/index.html",
          page("/sektorler/", "Sektörlere göre veresiye, cari ve stok takibi – Hesabım Muhasebe", "Tekstil, toptancı, bakkal ve market, nalbur, oto tamir, kafe ve restoran, mobilya ve kırtasiye için veresiye, cari hesap, stok ve gider takibi.",
               body, ("sektorler", True), [breadcrumb_ld(items)]), "0.8")

    for s in SECTORS:
        u = f'/sektorler/{s["slug"]}'
        items = [("Sektörler", "/sektorler/"), (s["ad"], u)]
        sorun = "\n".join(f'              <div class="mini"><h3>{h}</h3><p>{p}</p></div>' for h, p in s["sorun"])
        ozel = "\n".join(feature_card(k) for k in s["ozellik"])
        body = f'''{phero(items, s["h1"], s["lead"])}

        <section class="sec">
          <div class="wrap">
            <p class="kicker">Sık yaşanan sorunlar</p>
            <h2 class="h2">{s["ad"]} işinde hesap neden karışır?</h2>
            <div class="grid">
{sorun}
            </div>
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap split">
            <div>
              <p class="kicker">Hesabım ile</p>
              <h2 class="h2">Her şey kendiliğinden hesaplanır.</h2>
              {ticks(s["cozum"])}
            </div>
            <div class="note">
              <h3>Örnek kullanım</h3>
              <p>{s["ornek"]}</p>
              <small>Tutarlar örnektir.</small>
            </div>
          </div>
        </section>

        <section class="sec">
          <div class="wrap">
            <div class="sec-head"><h2 class="h2">İşinize yarayacak özellikler</h2><a class="more" href="/ozellikler/">Tüm özellikler</a></div>
            <div class="grid">
{ozel}
            </div>
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap">
            <h2 class="h2">Diğer sektörler</h2>
            <div class="sectors sectors-light">{sector_chips(s["slug"])}</div>
          </div>
        </section>

{cta()}'''
        write(u, u.lstrip("/") + ".html",
              page(u, f'{s["baslik"]} – Hesabım Muhasebe', s["lead"], body, ("sektorler", False), [breadcrumb_ld(items)]), "0.7")

# ---------------------------------------------------------------- Nasıl çalışır
def build_how():
    items = [("Nasıl çalışır", "/nasil-calisir")]
    ilk = ["Kasanızdaki nakit ve bankadaki parayı açılış bakiyesi olarak girin", "Kâğıt defterdeki müşterilerinizi devir bakiyeleriyle ekleyin",
           "Tedarikçilerinizi ayrı sekmede ekleyin", "İsterseniz stok ve gider sekmesi açın", "Çalışanınızı ekibe davet edin"]
    body = f'''{phero(items, "Üç adımda başlayın.", "Şifre yok, kurulum yok. Telefon numaranızla girin, ilk müşterinizi ekleyin; gerisini Hesabım hesaplar.")}

        <section class="sec sec-alt">
          <div class="wrap">
{steps([("Uygulamayı indirin", "iPhone'da App Store'dan indirin. Android sürümü çok yakında Google Play'de."),
        ("Telefon numaranızla girin", "Şifre yok: WhatsApp'a ya da SMS'e gelen kodla saniyeler içinde hesabınız açılır."),
        ("İlk müşterinizi ekleyin", "Tutarı yazın, EKLE'ye dokunun. Bakiye, kasa ve grafikler kendiliğinden güncellenir.")])}
          </div>
        </section>

        <section class="sec">
          <div class="wrap duo">
            <div class="duo-copy">
              <p class="kicker">İlk gün</p>
              <h2 class="h2">Kâğıt defterden telefona geçiş.</h2>
              {ticks(ilk)}
              <a class="more" href="/ozellikler/">Tüm özellikleri inceleyin</a>
            </div>
            <div class="duo-art"><img class="device sm" src="/site/telefon-ana.webp" width="640" height="1311" loading="lazy" alt="iPhone'da Hesabım ana ekranı: nakit akışı, kasa ve müşteri bakiyeleri" /></div>
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap narrow">
            <p class="kicker">Sık sorulan sorular</p>
            <h2 class="h2">Başlarken</h2>
            <div class="faq">
{faq_html(["bilgisayar", "ucretsiz", "android", "internet"])}
            </div>
            <p class="faq-more"><a class="more" href="/sss">Tüm sorular</a></p>
          </div>
        </section>

{cta()}'''
    write("/nasil-calisir", "nasil-calisir.html",
          page("/nasil-calisir", "Nasıl çalışır? Üç adımda başlayın – Hesabım Muhasebe", "Hesabım Muhasebe'ye üç adımda başlayın: uygulamayı indirin, telefon numaranızla girin, ilk müşterinizi ekleyin.",
               body, ("nasil", True), [breadcrumb_ld(items)]), "0.8")

# ---------------------------------------------------------------- Güvenlik
def build_security():
    items = [("Güvenlik", "/guvenlik")]
    minis = [("Bulutta yedek", "Telefonunuz kaybolsa da hesabınıza girdiğiniz an verileriniz geri gelir."),
             ("Face ID ve parmak izi", "Uygulama kilidiyle defterinizi yalnızca siz açarsınız."),
             ("Güvenli ödeme", "Abonelikler App Store üzerinden; kart bilgileriniz bize gelmez."),
             ("KVKK uyumlu", 'Defterinize girdiğiniz kayıtlar satılmaz ve reklam için kullanılmaz. <a href="/kvkk">KVKK aydınlatma metni</a>')]
    mh = "\n".join(f'              <div class="mini"><h3>{h}</h3><p>{p}</p></div>' for h, p in minis)
    body = f'''{phero(items, "Verileriniz sizde ve güvende.", "Defterinizdeki kayıtlar işletmenizin en değerli bilgisidir. Hesabım onları yedekler, kilitler ve kimseyle paylaşmaz.")}

        <section class="sec">
          <div class="wrap">
            <div class="grid g4">
{mh}
            </div>
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap split">
            <div class="prose">
              <p class="kicker">Kontrol sizde</p>
              <h2 class="h2">Hesabınız, kurallarınız.</h2>
              <p>Hesabınıza telefon numaranızla, size gelen tek kullanımlık kodla girersiniz; hatırlamanız ya da paylaşmanız gereken bir şifre yoktur.</p>
              <p>Ekip üyelerinin hangi işletmeleri göreceğini siz seçersiniz ve bir üyeyi istediğiniz zaman çıkarabilirsiniz.</p>
              <p>Hesabınızı ve tüm verilerinizi dilediğiniz zaman uygulamanın içinden kalıcı olarak silebilirsiniz.</p>
            </div>
            <div class="note">
              <h3>Belgeler</h3>
              <p><a href="/kvkk">KVKK aydınlatma metni</a></p>
              <p><a href="/gizlilik">Gizlilik politikası</a></p>
              <p><a href="/kullanim-kosullari">Kullanım koşulları</a></p>
              <p><a href="/hesap-sil">Hesap ve veri silme</a></p>
            </div>
          </div>
        </section>

        <section class="sec">
          <div class="wrap narrow">
            <p class="kicker">Sık sorulan sorular</p>
            <h2 class="h2">Güvenlik hakkında</h2>
            <div class="faq">
{faq_html(["kayip", "internet", "odeme"])}
            </div>
            <p class="faq-more"><a class="more" href="/sss">Tüm sorular</a></p>
          </div>
        </section>

{cta()}'''
    write("/guvenlik", "guvenlik.html",
          page("/guvenlik", "Güvenlik ve gizlilik – Hesabım Muhasebe", "Bulutta yedek, Face ID ve parmak iziyle uygulama kilidi, App Store üzerinden güvenli ödeme ve KVKK uyumu. Verileriniz satılmaz.",
               body, ("guvenlik", True), [breadcrumb_ld(items)]), "0.7")

# ---------------------------------------------------------------- Fiyatlar
def build_pricing():
    items = [("Fiyatlar", "/fiyatlar")]
    rows = [("İşletme", "1", "Sınırsız"), ("Sekme (müşteri, tedarikçi, stok, gider…)", "4", "Sınırsız"), ("Sekme başına kayıt", "10", "Sınırsız"),
            ("Ekip üyesi", "Yok", "Sınırsız"), ("PDF ekstre ve WhatsApp hatırlatma", "Var", "Var"), ("Stok, gider ve kasa takibi", "Var", "Var")]
    def td(v):
        c = "yes" if v in ("Sınırsız", "Var") else ("no" if v == "Yok" else "mid")
        return f'<td class="{c}">{v}</td>'
    tr = "\n".join(f'                  <tr><th scope="row">{a}</th>{td(b)}{td(c)}</tr>' for a, b, c in rows)
    body = f'''{phero(items, "Küçük başlayın, büyüdükçe Premium'a geçin.", "Başlangıç planı süresiz ve ücretsizdir. İşiniz büyüdüğünde sınırsız işletme, kayıt ve ekip için Premium'a geçersiniz.", show_stores=False)}

        <section class="sec sec-alt">
          <div class="wrap">
            <div class="plans">
              <article class="plan">
                <h3>Başlangıç</h3>
                <p class="price">0 ₺ <small>süresiz</small></p>
                <ul class="ticks">
                  <li>1 işletme</li>
                  <li>4 sekme (müşteriler, tedarikçiler, stok, gider…)</li>
                  <li>Her sekmede 10 kayıt</li>
                  <li>PDF ekstre ve WhatsApp hatırlatma</li>
                </ul>
                <a class="btn btn-ghost js-store" data-store="auto" href="{IOS}">Hemen başlayın</a>
              </article>
              <article class="plan plan-pro">
                <span class="badge">En avantajlı</span>
                <h3>Premium</h3>
                <p class="price">1.999,99 ₺ <small>yıllık</small></p>
                <p class="price-note">Ayda yalnızca 166,67 ₺ · aylık ödemek isterseniz 299,99 ₺/ay</p>
                <ul class="ticks">
                  <li>Sınırsız işletme</li>
                  <li>Sınırsız sekme ve kayıt</li>
                  <li>Sınırsız ekip üyesi</li>
                  <li>Tüm özellikler</li>
                </ul>
                <a class="btn btn-pri js-store" data-store="auto" href="{IOS}">Uygulamada Premium'a geçin</a>
              </article>
            </div>
            <p class="fine">Abonelik uygulama içinden Apple hesabınızla alınır ve dönem sonunda yenilenir; mağaza ayarlarından istediğiniz zaman iptal edebilirsiniz. Fiyatlara vergiler dahildir.</p>
          </div>
        </section>

        <section class="sec">
          <div class="wrap narrow">
            <h2 class="h2">Planları karşılaştırın</h2>
            <div class="table-scroll">
              <table class="cmp">
                <thead><tr><th scope="col"></th><th scope="col">Başlangıç</th><th scope="col" class="us">Premium</th></tr></thead>
                <tbody>
{tr}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap narrow">
            <p class="kicker">Sık sorulan sorular</p>
            <h2 class="h2">Ödeme ve abonelik</h2>
            <div class="faq">
{faq_html(["ucretsiz", "odeme", "iptal"])}
            </div>
            <p class="faq-more"><a class="more" href="/sss">Tüm sorular</a></p>
          </div>
        </section>

{cta()}'''
    offers = {"@type": "MobileApplication", "name": "Hesabım Muhasebe", "operatingSystem": "iOS", "applicationCategory": "FinanceApplication",
              "url": SITE + "/", "downloadUrl": IOS,
              "offers": [{"@type": "Offer", "name": "Başlangıç", "price": "0", "priceCurrency": "TRY"},
                         {"@type": "Offer", "name": "Premium yıllık", "price": "1999.99", "priceCurrency": "TRY"},
                         {"@type": "Offer", "name": "Premium aylık", "price": "299.99", "priceCurrency": "TRY"}]}
    write("/fiyatlar", "fiyatlar.html",
          page("/fiyatlar", "Fiyatlar: ücretsiz başlangıç ve Premium – Hesabım Muhasebe", "Başlangıç planı süresiz ücretsiz. Premium yıllık 1.999,99 ₺ (ayda 166,67 ₺) ya da aylık 299,99 ₺: sınırsız işletme, kayıt ve ekip üyesi.",
               body, ("fiyatlar", True), [breadcrumb_ld(items), offers]), "0.9")

# ---------------------------------------------------------------- SSS
def build_faq():
    items = [("Sık sorulan sorular", "/sss")]
    lead = 'Hesabım hakkında en çok sorulan soruların yanıtları. Aradığınızı bulamazsanız <!--email_off--><a href="mailto:destek@hesabimmuhasebe.com">destek@hesabimmuhasebe.com</a><!--/email_off--> adresine yazın.'
    body = f'''{phero(items, "Merak ettikleriniz", lead, show_stores=False)}

        <section class="sec">
          <div class="wrap narrow">
            <div class="faq">
{faq_html(SSS_SIRA)}
            </div>
            <p class="faq-more">Daha fazla yardım için <a href="/destek">yardım ve destek</a> sayfasına bakın.</p>
          </div>
        </section>

{cta()}'''
    faqld = {"@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": FAQ[k][0], "acceptedAnswer": {"@type": "Answer", "text": strip_tags(FAQ[k][1])}} for k in SSS_SIRA]}
    write("/sss", "sss.html",
          page("/sss", "Sık sorulan sorular – Hesabım Muhasebe", "Hesabım Muhasebe hakkında sık sorulan sorular: veri yedeği, ekip, PDF ekstre, stok ve gider, internet olmadan kullanım, Premium ve iptal.",
               body, ("sss", True), [breadcrumb_ld(items), faqld]), "0.8")

# ---------------------------------------------------------------- Ana sayfa (index.html içindeki site bölümü)
def build_home():
    cards = "\n".join(feature_card(k) for k, *_ in FEATURES)
    kesfet = [("/nasil-calisir", "adim", "blue", "Nasıl çalışır", "Üç adımda başlayın: indirin, numaranızla girin, ilk müşterinizi ekleyin.", "Adımları görün"),
              ("/fiyatlar", "fiyat", "green", "Fiyatlar", "Başlangıç planı süresiz ücretsiz. Premium ayda 166,67 ₺'den başlar.", "Planları karşılaştırın"),
              ("/guvenlik", "kalkan", "yellow", "Güvenlik", "Bulutta yedek, uygulama kilidi ve KVKK uyumu. Verileriniz satılmaz.", "Nasıl korunduğunu görün"),
              ("/sss", "soru", "red", "Sık sorulan sorular", "Telefon kaybolursa, internet yoksa, Premium nasıl iptal edilir…", "Yanıtları okuyun")]
    kh = "\n".join(f'''              <a class="card" href="{u}">
                <span class="ic ic-{c}">{IC[ic]}</span>
                <h3>{t}</h3>
                <p>{p}</p>
                <span class="more">{m}</span>
              </a>''' for u, ic, c, t, p, m in kesfet)
    sec = sector_chips() + '<a class="all" href="/sektorler/">Tüm sektörler</a>'
    rehber_one = "\n".join(rehber_kart(x) for x in ["veresiye-defteri-nasil-tutulur", "borc-hatirlatma-mesaji-ornekleri", "cari-hesap-nedir"])
    return f'''    <div id="site" class="site">
{header(("", False))}

      <main id="icerik">
        <!-- Giriş -->
        <section class="hero">
          <div class="wrap hero-in">
            <div class="hero-copy">
              <p class="eyebrow">Esnaf ve küçük işletmeler için</p>
              <h1>Veresiye defterin artık <span>cebinde.</span></h1>
              <p class="lead">Müşteri ve tedarikçi hesapları, stok, gider ve kasa tek uygulamada. Kim ne kadar borçlu, kasada ne kadar var; saniyeler içinde görün, ekstresini WhatsApp'tan gönderin.</p>
              {stores()}
              <ul class="proof">
                <li><b>2.000+</b> kullanıcı</li>
                <li><b>17</b> dilde</li>
                <li>Bulutta yedekli</li>
              </ul>
            </div>
            <div class="hero-art">
              <img class="device" src="/site/telefon-ana.webp" width="640" height="1311" alt="iPhone'da Hesabım uygulaması ana ekranı: nakit akışı, kasa ve müşteri bakiyeleri" fetchpriority="high" />
              <div class="float float-a" aria-hidden="true"><i class="dot g"></i>Tahsilat <b>+39.620 ₺</b></div>
              <div class="float float-b" aria-hidden="true"><i class="dot r"></i>Ödenecek fatura <b>3.450 ₺</b></div>
            </div>
          </div>
          <nav class="sectors wrap" aria-label="Sektörler">{sec}</nav>
        </section>

        <!-- Özellikler: her kart kendi sayfasına gider -->
        <section class="sec sec-alt">
          <div class="wrap">
            <div class="sec-head"><div><p class="kicker">Özellikler</p><h2 class="h2">İşletmenizin hesabı tek ekranda.</h2></div><a class="more" href="/ozellikler/">Tüm özellikler</a></div>
            <div class="grid">
{cards}
            </div>
          </div>
        </section>

        <!-- Sorun ve karşılaştırma -->
        <section class="sec">
          <div class="wrap">
            <h2 class="h2">Kâğıt defter kaybolur, Excel telefonda açılmaz.</h2>
            <p class="sub">Hesabım, veresiye defterinin kolaylığını muhasebe programının düzeniyle birleştirir.</p>
            <div class="table-scroll">
              <table class="cmp">
                <thead><tr><th scope="col"></th><th scope="col">Kâğıt defter</th><th scope="col">Excel</th><th scope="col" class="us">Hesabım</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Bakiye kendiliğinden hesaplanır</th><td class="no">Hayır</td><td class="mid">Formülle</td><td class="yes">Evet</td></tr>
                  <tr><th scope="row">Telefon kaybolsa da veri kalır</th><td class="no">Hayır</td><td class="mid">Yedeğe bağlı</td><td class="yes">Bulutta yedek</td></tr>
                  <tr><th scope="row">Müşteriye ekstre (PDF) gönderme</th><td class="no">Hayır</td><td class="mid">Elle</td><td class="yes">Tek dokunuş</td></tr>
                  <tr><th scope="row">WhatsApp'tan borç hatırlatma</th><td class="no">Hayır</td><td class="no">Hayır</td><td class="yes">Evet</td></tr>
                  <tr><th scope="row">Stok ve gider takibi</th><td class="no">Hayır</td><td class="mid">Ayrı dosya</td><td class="yes">Aynı yerde</td></tr>
                  <tr><th scope="row">Çalışanla birlikte kullanma</th><td class="no">Hayır</td><td class="mid">Zor</td><td class="yes">Ekip özelliği</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- Keşfet: diğer sayfalar -->
        <section class="sec sec-alt">
          <div class="wrap">
            <h2 class="h2">Başlamadan önce</h2>
            <div class="grid g4">
{kh}
            </div>
          </div>
        </section>

        <!-- Rehber: uzun yazılar -->
        <section class="sec">
          <div class="wrap">
            <div class="sec-head"><div><p class="kicker">Rehber</p><h2 class="h2">Veresiye, cari ve stok üzerine sade anlatımlar.</h2></div><a class="more" href="/rehber/">Tüm yazılar</a></div>
            <div class="grid">
{rehber_one}
            </div>
          </div>
        </section>

{cta()}
      </main>

{footer()}
    </div>
'''

# ---------------------------------------------------------------- Rehber (uzun yazılar)
REHBER_AD = {r["slug"]: r for r in REHBER}
# Özellik sayfalarında gösterilecek ilgili rehber yazıları
OZELLIK_REHBER = {
    "cari": ["veresiye-defteri-nasil-tutulur", "cari-hesap-nedir"],
    "pdf": ["cari-hesap-ekstresi-nedir", "borc-hatirlatma-mesaji-ornekleri"],
    "stok": ["stok-takibi-nasil-yapilir"],
    "gider": ["isletme-giderleri-nasil-takip-edilir"],
    "kasa": ["on-muhasebe-nedir"],
}
AYLAR = ["", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]

def tarih_tr(iso):
    y, m, d = iso.split("-")
    return f"{int(d)} {AYLAR[int(m)]} {y}"

def rehber_kart(slug):
    r = REHBER_AD[slug]
    return f"""              <a class="card" href="/rehber/{slug}">
                <h3>{r["h1"]}</h3>
                <p>{r["kart"]}</p>
                <span class="more">Yazıyı okuyun</span>
              </a>"""

def rehber_linkleri(ozellik):
    """Özellik sayfasının altında ilgili rehber yazılarına bağlantı (yoksa boş)"""
    slugs = OZELLIK_REHBER.get(ozellik, [])
    if not slugs:
        return ""
    kartlar = "\n".join(rehber_kart(x) for x in slugs)
    return f"""
        <section class="sec">
          <div class="wrap">
            <div class="sec-head"><h2 class="h2">Rehberden</h2><a class="more" href="/rehber/">Tüm yazılar</a></div>
            <div class="grid">
{kartlar}
            </div>
          </div>
        </section>
"""

def build_guides():
    kartlar = "\n".join(rehber_kart(r["slug"]) for r in REHBER)
    items = [("Rehber", "/rehber/")]
    body = f"""{phero(items, "Esnaf ve küçük işletme rehberi", "Veresiye, cari hesap, stok ve gider takibi üzerine sade anlatımlar, örnek tablolar ve hazır mesajlar.", show_stores=False)}

        <section class="sec sec-alt">
          <div class="wrap">
            <h2 class="h2">Tüm yazılar</h2>
            <div class="grid">
{kartlar}
            </div>
          </div>
        </section>

{cta()}"""
    liste_ld = {"@type": "ItemList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "url": f"{SITE}/rehber/{r['slug']}", "name": r["h1"]} for i, r in enumerate(REHBER)]}
    write("/rehber/", "rehber/index.html",
          page("/rehber/", "Rehber: veresiye, cari hesap, stok ve gider takibi – Hesabım Muhasebe",
               "Esnaf ve küçük işletmeler için rehber: veresiye defteri nasıl tutulur, cari hesap nedir, borç hatırlatma mesajı örnekleri, stok ve gider takibi.",
               body, ("rehber", True), [breadcrumb_ld(items), liste_ld]), "0.8")

    for r in REHBER:
        u = f"/rehber/{r['slug']}"
        items = [("Rehber", "/rehber/"), (r["h1"], u)]
        sss = "\n".join(f"              <details><summary>{esc(q)}</summary><p>{a}</p></details>" for q, a in r["sss"])
        ilgili = "\n".join(rehber_kart(x) for x in r["ilgili"])
        f = FEAT[r["ozellik"]]
        body = f"""{phero(items, r["h1"], r["lead"], show_stores=False)}

        <section class="sec">
          <div class="wrap narrow">
            <p class="yazi-bilgi">Hesabım Muhasebe ekibi · Güncelleme: <time datetime="{YAYIN}">{tarih_tr(YAYIN)}</time></p>
            <article class="yazi">
{r["govde"].strip()}
            </article>
            <a class="yazi-cta" href="{f[1]}">
              <span><b>{f[2]}</b>{f[3]}</span>
              <span class="more">Özelliği inceleyin</span>
            </a>
          </div>
        </section>

        <section class="sec sec-alt">
          <div class="wrap narrow">
            <p class="kicker">Sık sorulan sorular</p>
            <h2 class="h2">Kısa yanıtlar</h2>
            <div class="faq">
{sss}
            </div>
          </div>
        </section>

        <section class="sec">
          <div class="wrap">
            <div class="sec-head"><h2 class="h2">İlgili yazılar</h2><a class="more" href="/rehber/">Tüm yazılar</a></div>
            <div class="grid">
{ilgili}
            </div>
          </div>
        </section>

{cta()}"""
        makale = {"@type": "Article", "headline": r["h1"], "description": r["desc"], "inLanguage": "tr",
                  "datePublished": YAYIN, "dateModified": YAYIN, "mainEntityOfPage": SITE + u,
                  "image": SITE + "/site/paylasim.png",
                  "author": {"@type": "Organization", "name": "Hesabım Muhasebe", "url": SITE + "/"},
                  "publisher": {"@type": "Organization", "name": "Hesabım Muhasebe", "logo": {"@type": "ImageObject", "url": SITE + "/mail-logo.png"}}}
        write(u, f"rehber/{r['slug']}.html",
              page(u, f"{r['baslik']} – Hesabım Muhasebe", r["desc"], body, ("rehber", False), [breadcrumb_ld(items), makale], og_type="article"), "0.7")

# ---------------------------------------------------------------- 404 sayfası
def build_404():
    """Bulunmayan adresler için gerçek 404 sayfası (bu dosya varken Cloudflare Pages bilinmeyen adreslere 404 döner)"""
    baglantilar = "".join(f'<a class="btn btn-ghost" href="{u}">{t}</a>' for _, u, t in NAV)
    body = f"""        <section class="phero">
          <div class="wrap phero-in">
            <h1>Aradığınız sayfa bulunamadı.</h1>
            <p class="lead">Adres değişmiş ya da yanlış yazılmış olabilir. Aşağıdaki sayfalardan devam edebilirsiniz.</p>
            <p class="bulunamadi"><a class="btn btn-pri" href="/">Ana sayfa</a>{baglantilar}</p>
          </div>
        </section>"""
    html = page("/404", "Sayfa bulunamadı – Hesabım Muhasebe", "Aradığınız sayfa bulunamadı.", body, ("", False), robots="noindex, follow")
    html = html.replace(f'    <link rel="canonical" href="{SITE}/404" />\n', "")
    with open(os.path.join(PUB, "404.html"), "w", encoding="utf-8") as f:
        f.write(html)

# ---------------------------------------------------------------- elle yazılmış sayfaların düzeltmeleri
# Destek üçlüsü birbirinin dil karşılığıdır
DESTEK_DIL = [("tr", "/destek"), ("en", "/en/support"), ("de", "/de/hilfe")]

def fix_static():
    """
    public/ altındaki elle yazılmış sayfalar (destek, yasal metinler, Android kopyaları) için:
    asıl adres etiketi (canonical), .html uzantısız iç bağlantılar, e-posta gizlemesinin kapatılması.
    Android kopyaları asıl sayfayı gösterir; indir sayfası dizine alınmaz. Tekrar çalıştırmak güvenlidir.
    """
    uretilen = {os.path.normpath(os.path.join(PUB, "404.html")), os.path.normpath(os.path.join(PUB, "sss.html")),
                os.path.normpath(os.path.join(PUB, "fiyatlar.html")), os.path.normpath(os.path.join(PUB, "guvenlik.html")),
                os.path.normpath(os.path.join(PUB, "nasil-calisir.html"))}
    n = 0
    for kok, _, dosyalar in os.walk(PUB):
        rel_kok = os.path.relpath(kok, PUB).replace(os.sep, "/")
        if rel_kok.split("/")[0] in ("ozellikler", "sektorler", "rehber", "site", "tanitim"):
            continue
        for ad in dosyalar:
            if not ad.endswith(".html"):
                continue
            tam = os.path.normpath(os.path.join(kok, ad))
            if tam in uretilen:
                continue
            rel = ("" if rel_kok == "." else rel_kok + "/") + ad[:-5]
            adres = "/" + rel
            asil = adres[len("/android"):] if adres.startswith("/android/") else adres
            h = open(tam, encoding="utf-8").read()
            eski = h
            # iç bağlantılarda .html yok (sunucu zaten uzantısız adrese yönlendiriyor)
            h = re.sub(r'href="(/[^"#?]*?)\.html(["#?])', r'href="\1\2', h)
            # e-posta bağlantıları Cloudflare tarafından gizlenmesin (botlar için bozuk bağlantı üretiyor)
            h = re.sub(r'(?<!<!--email_off-->)(<a\b[^>]*href="mailto:[^"]+"[^>]*>.*?</a>)', r"<!--email_off-->\1<!--/email_off-->", h, flags=re.S)
            ekler = []
            if 'rel="canonical"' not in h:
                ekler.append(f'<link rel="canonical" href="{SITE}{asil}" />')
            if adres == "/indir" and 'name="robots"' not in h:
                ekler.append('<meta name="robots" content="noindex, follow" />')
            if any(adres == u for _, u in DESTEK_DIL) and "hreflang=" not in h.split("</head>")[0]:
                ekler += [f'<link rel="alternate" hreflang="{d}" href="{SITE}{u}" />' for d, u in DESTEK_DIL]
            if ekler:
                h = re.sub(r"(</title>)", lambda m: m.group(1) + "".join("\n  " + e for e in ekler), h, count=1)
            if h != eski:
                open(tam, "w", encoding="utf-8").write(h)
                n += 1
    return n

def robots():
    open(os.path.join(PUB, "robots.txt"), "w").write(
        "User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /cdn-cgi/\n\nSitemap: https://hesabimmuhasebe.com/sitemap.xml\n")

def update_index(block):
    p = os.path.join(KOK, "index.html")
    s = open(p, encoding="utf-8").read()
    a, b = "<!-- SITE:BASLA -->", "<!-- SITE:BITIR -->"
    i, j = s.index(a) + len(a), s.index(b)
    s = s[:i] + "\n" + block + "    " + s[j:]
    open(p, "w", encoding="utf-8").write(s)

def sitemap():
    # Sunucu .html uzantılı adresleri uzantısıza yönlendirir; haritada yalnızca son adresler yer alır
    extra = [("/destek", "0.5"), ("/gizlilik", "0.3"), ("/kvkk", "0.3"), ("/kullanim-kosullari", "0.3"),
             ("/cerez-politikasi", "0.2"), ("/en/support", "0.3"), ("/de/hilfe", "0.3")]
    urls = [("/", "1.0")] + PAGES + extra
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, pr in urls:
        lines.append(f"  <url><loc>{SITE}{u}</loc><lastmod>{BUGUN}</lastmod><priority>{pr}</priority></url>")
    lines.append("</urlset>")
    open(os.path.join(PUB, "sitemap.xml"), "w").write("\n".join(lines) + "\n")

if __name__ == "__main__":
    build_features()
    build_sectors()
    build_how()
    build_security()
    build_pricing()
    build_faq()
    build_guides()
    build_404()
    update_index(build_home())
    sitemap()
    robots()
    duzeltilen = fix_static()
    print(f"{duzeltilen} elle yazılmış sayfa düzeltildi")
    print(f"{len(PAGES)} alt sayfa + ana sayfa üretildi")
