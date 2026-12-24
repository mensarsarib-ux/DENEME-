# -*- coding: utf-8 -*-
"""
Rehber yazıları: esnafın ve küçük işletmelerin Google'da aradığı sorulara yanıt veren uzun içerikler.
Her yazı /rehber/<adres> sayfası olur (scripts/site/sayfalar.py üretir). Metinler düz HTML'dir.

Kurallar: uygulamada olmayan bir özellik yazılmaz; hukukî ve vergisel konularda kesin hüküm verilmez
(mali müşavire yönlendirilir); örnek isimler ve tutarlar uydurmadır.
"""

YAYIN = "2026-12-12"

REHBER = [
    {
        "slug": "veresiye-defteri-nasil-tutulur",
        "baslik": "Veresiye Defteri Nasıl Tutulur? Örnekli Anlatım",
        "h1": "Veresiye defteri nasıl tutulur?",
        "desc": "Veresiye defteri nasıl tutulur, hangi bilgiler yazılır, sık yapılan hatalar nelerdir? Örnek tablo ve kâğıt defterden telefona geçiş adımlarıyla anlatım.",
        "lead": "Veresiye defteri, müşterinin sonradan ödeyeceği alışverişleri yazdığınız kayıttır. Düzgün tutulursa kimin ne kadar borcu olduğunu saniyede söyler; dağınık tutulursa alacağınız parayı unutturur.",
        "kart": "Hangi bilgiler yazılır, örnek tablo, sık yapılan beş hata ve telefona geçiş.",
        "ozellik": "cari",
        "ilgili": ["borc-hatirlatma-mesaji-ornekleri", "cari-hesap-nedir", "cari-hesap-ekstresi-nedir"],
        "govde": """
<h2>Veresiye defteri nedir?</h2>
<p>Veresiye, malın ya da hizmetin bugün verilip parasının sonra alınmasıdır. Veresiye defteri de bu alacakların müşteri müşteri yazıldığı kayıttır. Bakkal, market, nalbur, kasap, manav, oto tamirci, toptancı gibi müşterisini tanıyan işletmelerin çoğu veresiye çalışır.</p>
<p>Veresiye defteri resmî bir defter değildir. Vergi kayıtlarınızın ve mali müşavirinizin tuttuğu defterlerin yerini tutmaz; yalnızca sizin günlük alacak takibiniz içindir.</p>

<h2>Deftere hangi bilgiler yazılır?</h2>
<p>Her müşteri için ayrı bir sayfa açılır ve her alışverişte şu bilgiler yazılır:</p>
<ul>
<li><b>Tarih:</b> alışverişin ya da ödemenin yapıldığı gün.</li>
<li><b>Açıklama:</b> ne satıldığı. “Malzeme” yerine “2 torba çimento, 1 kutu vida” yazmak ileride tartışmayı önler.</li>
<li><b>Borç (satış):</b> müşterinin hesabına yazılan tutar.</li>
<li><b>Ödeme (tahsilat):</b> müşterinin getirdiği para.</li>
<li><b>Kalan (bakiye):</b> o satırdan sonra müşterinin toplam borcu.</li>
</ul>

<h2>Örnek veresiye sayfası</h2>
<div class="tablo"><table>
<thead><tr><th>Tarih</th><th>Açıklama</th><th>Borç</th><th>Ödeme</th><th>Kalan</th></tr></thead>
<tbody>
<tr><td>2 Aralık</td><td>Boya ve fırça</td><td>1.850 ₺</td><td></td><td>1.850 ₺</td></tr>
<tr><td>5 Aralık</td><td>Nakit ödeme</td><td></td><td>1.000 ₺</td><td>850 ₺</td></tr>
<tr><td>9 Aralık</td><td>3 torba alçı</td><td>1.200 ₺</td><td></td><td>2.050 ₺</td></tr>
<tr><td>15 Aralık</td><td>Havale</td><td></td><td>2.050 ₺</td><td>0 ₺</td></tr>
</tbody></table></div>
<p>Kural basittir: satış kalanı artırır, ödeme azaltır. Kalan sütunu her satırda yeniden hesaplanır.</p>

<h2>Adım adım veresiye tutma</h2>
<ol>
<li><b>Her müşteriye ayrı sayfa açın.</b> Adının yanına telefon numarasını yazın; hatırlatma yaparken lazım olur.</li>
<li><b>Satışı o an yazın.</b> “Akşam yazarım” denen satışların bir kısmı hiç yazılmaz.</li>
<li><b>Ödemeyi ayrı satıra yazın.</b> Eski borcun üstünü çizip yenisini yazmak, ne zaman ne ödendiğini kaybettirir.</li>
<li><b>Ödemenin nakit mi, banka mı olduğunu not edin.</b> Gün sonunda kasayı sayarken farkın nereden geldiğini bulursunuz.</li>
<li><b>Haftada bir toplam alacağa bakın.</b> Borcu büyüyen ve uzun süredir ödeme yapmayan müşteriyi erken fark edersiniz.</li>
</ol>

<h2>Sık yapılan beş hata</h2>
<ul>
<li><b>Açıklama yazmamak:</b> üç ay sonra “ben bunu almadım” denildiğinde elinizde kanıt olmaz.</li>
<li><b>Tek deftere güvenmek:</b> defter kaybolur, ıslanır ya da yanarsa alacağınızın kaydı da gider.</li>
<li><b>Toplamı elle hesaplamak:</b> uzun sayfalarda toplama hatası kaçınılmazdır.</li>
<li><b>Müşteriye döküm vermemek:</b> müşteri borcunu sizin kadar net bilmezse ödeme gecikir.</li>
<li><b>Hatırlatmayı ertelemek:</b> borç eskidikçe tahsil etmek zorlaşır.</li>
</ul>

<h2>Kâğıt defter mi, telefon mu?</h2>
<p>Kâğıt defter tanıdıktır ama toplamayı siz yaparsınız, yedeği yoktur ve müşteriye döküm göndermek için sayfanın fotoğrafını çekmeniz gerekir. Telefondaki bir veresiye uygulaması bakiyeyi kendisi hesaplar, kayıtları yedekler ve dökümü tek dokunuşla gönderir.</p>

<h2>Hesabım Muhasebe ile veresiye tutmak</h2>
<p>Hesabım Muhasebe, kâğıt veresiye defterinin telefondaki karşılığıdır:</p>
<ul>
<li>Müşteriyi ekleyin, tutarı yazıp EKLE'ye dokunun; bakiye kendiliğinden hesaplanır.</li>
<li>Tahsilatta paranın nakit mi bankaya mı girdiğini seçin; kasanız da güncellenir.</li>
<li>Müşterinin tüm hareketlerini PDF ekstre olarak WhatsApp'tan gönderin.</li>
<li>Borcu olan müşteriye kibar bir ödeme hatırlatması gönderin.</li>
<li>Kayıtlar bulutta yedeklenir; telefon değişse de defter kaybolmaz.</li>
</ul>
<p>Başlangıç planı süresiz ücretsizdir. Ayrıntılar için <a href="/ozellikler/cari-hesap">veresiye ve cari hesap</a> sayfasına bakın.</p>
""",
        "sss": [
            ("Veresiye defteri resmî defter sayılır mı?", "Hayır. Veresiye defteri işletmenin kendi alacak takibi için tuttuğu bir kayıttır; vergi mevzuatındaki defterlerin yerine geçmez."),
            ("Veresiye defterinde müşterinin imzası gerekir mi?", "Zorunlu değildir, ancak büyük tutarlarda müşteriye döküm gönderip onayını almak ileride anlaşmazlığı azaltır. Hukukî bir alacak takibi düşünüyorsanız bir avukata danışın."),
            ("Excel ile veresiye tutulur mu?", "Tutulur; ancak telefondan satır eklemek zahmetlidir ve müşteriye döküm göndermek için ayrıca hazırlık gerekir. Tezgâh başında hızlı kayıt için telefon uygulaması daha pratiktir."),
        ],
    },
    {
        "slug": "borc-hatirlatma-mesaji-ornekleri",
        "baslik": "Borç Hatırlatma Mesajı Örnekleri: 12 Kibar Metin",
        "h1": "Borç hatırlatma mesajı örnekleri",
        "desc": "Müşteriye borcunu kırmadan hatırlatmak için 12 hazır mesaj örneği: ilk hatırlatma, vadesi geçen borç, esnaf ve toptancı için WhatsApp metinleri.",
        "lead": "Alacağınızı istemek hakkınız, ama müşteriyi kırmak da istemezsiniz. Aşağıdaki mesajları kopyalayıp adı ve tutarı değiştirerek WhatsApp'tan gönderebilirsiniz.",
        "kart": "Kopyalayıp gönderebileceğiniz 12 kibar mesaj ve hatırlatmanın zamanlaması.",
        "ozellik": "pdf",
        "ilgili": ["veresiye-defteri-nasil-tutulur", "cari-hesap-ekstresi-nedir", "cari-hesap-nedir"],
        "govde": """
<h2>İyi bir hatırlatma mesajında ne olur?</h2>
<ul>
<li><b>Selam ve isim:</b> mesaj kişiye yazılmış olmalı, toplu gönderilmiş gibi durmamalı.</li>
<li><b>Net tutar:</b> “bir miktar borcunuz” değil, “2.050 ₺”.</li>
<li><b>Dayanak:</b> hangi alışveriş ya da hangi tarih. Mümkünse hesap dökümünü ekleyin.</li>
<li><b>Kolay ödeme yolu:</b> IBAN ya da “dükkâna uğradığınızda”.</li>
<li><b>Kapı aralığı:</b> “Ödediyseniz kusura bakmayın” cümlesi karşı tarafı rahatlatır.</li>
</ul>

<h2>İlk hatırlatma (vade yaklaşırken ya da yeni geçmişken)</h2>
<blockquote class="msg">Merhaba Ahmet Bey, iyi günler. Hesabınızda 2.050 ₺ bakiye görünüyor. Müsait olduğunuzda ödeyebilirseniz sevinirim. Hesap dökümünü ekte gönderiyorum. Şimdiden teşekkürler.</blockquote>
<blockquote class="msg">Selam Ayşe Hanım, kolay gelsin. Geçen ayki alışverişlerden 1.250 ₺ açık hesabınız kalmış. Uygun olduğunuz bir gün kapatabilir miyiz? Ödediyseniz kusura bakmayın, kayıtlarımı güncellerim.</blockquote>
<blockquote class="msg">Merhaba, 5 Aralık tarihli 3.400 ₺'lik siparişin ödeme günü yarın. Hatırlatmak istedim. IBAN: TR00 0000 0000 0000 0000 0000 00. İyi çalışmalar.</blockquote>

<h2>İkinci hatırlatma (bir iki hafta geçtiyse)</h2>
<blockquote class="msg">Merhaba Mehmet Bey, geçen hafta yazmıştım, gözünüzden kaçmış olabilir. 4.800 ₺ tutarındaki bakiyeniz hâlâ açık görünüyor. Bu hafta içinde ödeme yapabilir misiniz? Dilerseniz iki parça hâlinde de alabilirim.</blockquote>
<blockquote class="msg">Selam Fatma Hanım, hesabınızdaki 960 ₺ için tekrar rahatsız ediyorum. Ne zaman uygun olur, bir gün söylerseniz ona göre not alayım.</blockquote>
<blockquote class="msg">Merhaba, güncel hesap dökümünüzü ekte gönderiyorum; toplam 7.250 ₺. Bir yanlışlık görürseniz lütfen haber verin, yoksa bu hafta ödeme bekliyorum.</blockquote>

<h2>Vadesi epey geçmiş borç için</h2>
<blockquote class="msg">Merhaba Ali Bey, 12.500 ₺ tutarındaki borcunuzun vadesi iki ayı geçti. Tedarikçilerime ödeme yapabilmem için bu tutara ihtiyacım var. En geç cuma gününe kadar ödemenizi rica ediyorum. Bir sıkıntı varsa konuşalım, bir ödeme planı yapalım.</blockquote>
<blockquote class="msg">Merhaba, hesabınız uzun süredir açık (8.300 ₺). Yeni sipariş alabilmem için önce mevcut bakiyenin kapanması gerekiyor. Ne zaman ödeme yapabileceğinizi bildirir misiniz?</blockquote>

<h2>Esnaf ve mahalle müşterisi için kısa mesajlar</h2>
<blockquote class="msg">Komşum selam, defterde 640 ₺ görünüyor. Uğradığında halledelim mi?</blockquote>
<blockquote class="msg">Merhaba abla, bu ayın hesabı 1.180 ₺ olmuş. Maaş gününde kapatırız değil mi? Kolay gelsin.</blockquote>

<h2>Toptancı ve firma müşterisi için</h2>
<blockquote class="msg">Sayın Yetkili, firmanızın cari hesabında 45.600 ₺ borç bakiyesi bulunmaktadır. Güncel cari hesap ekstresi ektedir. Ödemenizi bu hafta içinde yapmanızı rica eder, iyi çalışmalar dileriz.</blockquote>
<blockquote class="msg">Merhaba, Kasım ayı ekstreniz ektedir. Mutabık iseniz onayınızı, değilseniz farkı bildirmenizi rica ederim. Vadesi geçen tutar: 18.900 ₺.</blockquote>

<h2>Ne zaman ve nasıl göndermeli?</h2>
<ul>
<li><b>Mesai saatinde yazın.</b> Gece gelen borç mesajı tepki çeker.</li>
<li><b>Dökümü ekleyin.</b> Tutarın nereden geldiğini gören müşteri itiraz etmez.</li>
<li><b>Kademeli ilerleyin.</b> İlk mesaj hatırlatır, ikincisi tarih ister, üçüncüsü sonucu söyler.</li>
<li><b>Herkesin içinde yazmayın.</b> Borç, grup sohbetinde ya da başkasının yanında konuşulmaz.</li>
<li><b>Söz verilen günü not alın.</b> O gün gelince tekrar yazmak sıradan bir takip olur, ısrar gibi görünmez.</li>
</ul>

<h2>Hesabım Muhasebe ile tek dokunuşla hatırlatma</h2>
<p>Hesabım Muhasebe'de müşterinin sayfasında <b>Ödeme hatırlatması</b>'na dokunduğunuzda, müşterinin güncel borcuyla hazırlanmış kibar bir mesaj kendi WhatsApp'ınızda açılır. Mesajı gönderme­den önce görür, isterseniz değiştirirsiniz. Aynı ekrandan müşterinin hesap dökümünü <a href="/ozellikler/pdf-ekstre-ve-hatirlatma">PDF ekstre</a> olarak da gönderebilirsiniz.</p>
""".replace("­", ""),
        "sss": [
            ("Borç hatırlatma mesajı kaç kez gönderilmeli?", "Genellikle üç adım yeterlidir: nazik bir ilk hatırlatma, tarih isteyen ikinci mesaj ve sonucu açıkça söyleyen üçüncü mesaj. Aradaki süre işinize göre bir iki hafta olabilir."),
            ("Mesaja IBAN yazmak doğru mu?", "Havaleyle ödeme alıyorsanız evet; müşterinin ayrıca sormasına gerek kalmaz. IBAN'ın yanına hesap sahibinin adını da yazın."),
            ("Müşteri mesaja yanıt vermezse ne yapmalıyım?", "Önce telefonla arayın; yazılı mesaj gözden kaçmış olabilir. Sonuç alamazsanız ve tutar büyükse hukukî yollar için bir avukata danışın."),
        ],
    },
    {
        "slug": "cari-hesap-nedir",
        "baslik": "Cari Hesap Nedir, Nasıl Takip Edilir?",
        "h1": "Cari hesap nedir, nasıl takip edilir?",
        "desc": "Cari hesap nedir, borç ve alacak nasıl işler, bakiye nasıl hesaplanır? Müşteri ve tedarikçi cari hesabını defter, Excel ve uygulamayla takip etmenin yolları.",
        "lead": "Cari hesap, bir müşteri ya da tedarikçiyle aranızdaki bütün alışverişin ve ödemelerin tek yerde tutulduğu hesaptır. Kısaca: kim kime ne kadar borçlu.",
        "kart": "Borç, alacak, bakiye; müşteri ve tedarikçi carisi; takip yöntemleri.",
        "ozellik": "cari",
        "ilgili": ["cari-hesap-ekstresi-nedir", "veresiye-defteri-nasil-tutulur", "on-muhasebe-nedir"],
        "govde": """
<h2>Cari hesap ne demek?</h2>
<p>“Cari” sözlükte “süregelen, akan” demektir. Cari hesap da bir kişi ya da firmayla süregelen ticari ilişkinizin hesabıdır. Her satış, alış, tahsilat ve ödeme bu hesaba işlenir; hesabın sonunda bir <b>bakiye</b> kalır.</p>
<p>İşletmelerde iki tür cari hesap vardır:</p>
<ul>
<li><b>Müşteri (alıcı) carisi:</b> size borçlu olanlar. Satış yaptıkça alacağınız artar, tahsilat yaptıkça azalır.</li>
<li><b>Tedarikçi (satıcı) carisi:</b> sizin borçlu olduklarınız. Mal aldıkça borcunuz artar, ödeme yaptıkça azalır.</li>
</ul>

<h2>Borç, alacak ve bakiye</h2>
<p>Cari hesapta her satırın iki yönü vardır. Müşteri carisinde satış müşteriyi <b>borçlandırır</b>, tahsilat müşteriyi <b>alacaklandırır</b>. İkisinin farkı bakiyedir.</p>
<div class="tablo"><table>
<thead><tr><th>Tarih</th><th>İşlem</th><th>Borç</th><th>Alacak</th><th>Bakiye</th></tr></thead>
<tbody>
<tr><td>1 Aralık</td><td>Satış</td><td>10.000 ₺</td><td></td><td>10.000 ₺ borç</td></tr>
<tr><td>8 Aralık</td><td>Tahsilat (havale)</td><td></td><td>6.000 ₺</td><td>4.000 ₺ borç</td></tr>
<tr><td>12 Aralık</td><td>Satış</td><td>3.500 ₺</td><td></td><td>7.500 ₺ borç</td></tr>
<tr><td>20 Aralık</td><td>İade</td><td></td><td>500 ₺</td><td>7.000 ₺ borç</td></tr>
</tbody></table></div>
<p>Bu örnekte müşterinin size 7.000 ₺ borcu vardır. Tedarikçi carisinde mantık aynıdır, yalnızca yön tersine döner: alış sizi borçlandırır, ödeme borcunuzu azaltır.</p>

<h2>Cari hesap takibi neden önemli?</h2>
<ul>
<li><b>Alacağınızı unutmazsınız.</b> Kayıt yoksa tahsilat da olmaz.</li>
<li><b>Nakit akışını görürsünüz.</b> Ne zaman ne kadar para geleceğini, ne kadar ödeme yapacağınızı bilirsiniz.</li>
<li><b>Riskli müşteriyi erken fark edersiniz.</b> Borcu büyüyüp ödemesi seyrekleşen müşteriye vadeli satışı sınırlarsınız.</li>
<li><b>Tedarikçiyle anlaşmazlık yaşamazsınız.</b> Hangi faturayı ne zaman ödediğiniz kayıtlıdır.</li>
</ul>

<h2>Cari hesap nasıl takip edilir?</h2>
<h3>1. Cari hesap defteri</h3>
<p>Her müşteri ve tedarikçi için ayrı sayfa açılır, hareketler elle yazılır. Az sayıda cari için yeterlidir; toplama hatasına ve kayba açıktır.</p>
<h3>2. Excel</h3>
<p>Sütunlara formül yazarak bakiyeyi kendiliğinden hesaplatabilirsiniz. Bilgisayar başında düzenli çalışan biri için iş görür; tezgâh başında telefonla satır eklemek zordur.</p>
<h3>3. Cari hesap uygulaması</h3>
<p>Hareketi girersiniz; bakiye, toplam alacak, toplam borç ve kasa kendiliğinden güncellenir. Ekstre göndermek ve hatırlatma yapmak da aynı yerden olur.</p>

<h2>Düzenli cari takibi için beş alışkanlık</h2>
<ol>
<li>Her hareketi aynı gün kaydedin.</li>
<li>Tahsilat ve ödemede paranın nakit mi banka mı olduğunu yazın.</li>
<li>Ay sonunda müşterilerinize <a href="/rehber/cari-hesap-ekstresi-nedir">cari hesap ekstresi</a> gönderin.</li>
<li>Vadesi geçen alacakları haftada bir gözden geçirin.</li>
<li>Tedarikçi borçlarınızın vadesini takvime ya da uygulamaya yazın.</li>
</ol>

<h2>Hesabım Muhasebe ile cari hesap</h2>
<p>Hesabım Muhasebe'de müşteriler ve tedarikçiler ayrı sekmelerde durur. Satış, tahsilat, alış ve ödemenin yanında devir, iade ve indirim de girebilirsiniz; her carinin bakiyesi ve sekmenin toplamı kendiliğinden hesaplanır. Ayrıntılar için <a href="/ozellikler/cari-hesap">cari hesap takibi</a> sayfasına bakın.</p>
""",
        "sss": [
            ("Cari hesap ile banka hesabı aynı şey mi?", "Hayır. Bankacılıkta “cari hesap” vadesiz mevduat hesabı anlamında da kullanılır. Ticarette cari hesap, bir müşteri ya da tedarikçiyle aranızdaki borç-alacak kaydıdır."),
            ("Cari hesap bakiyesi eksi çıkarsa ne anlama gelir?", "Müşteri carisinde eksi bakiye, müşterinin fazla ödeme yaptığını yani sizin ona borçlu olduğunuzu gösterir. Tedarikçide ise siz fazla ödemişsinizdir."),
            ("Açık hesap ne demek?", "Malın peşin para alınmadan, cari hesaba yazılarak satılmasıdır. Veresiye ile aynı anlama gelir; firmalar arasında daha çok “açık hesap” denir."),
        ],
    },
    {
        "slug": "cari-hesap-ekstresi-nedir",
        "baslik": "Cari Hesap Ekstresi Nedir, Nasıl Hazırlanır?",
        "h1": "Cari hesap ekstresi nedir, nasıl hazırlanır?",
        "desc": "Cari hesap ekstresi nedir, içinde neler olur, müşteriye nasıl gönderilir? Örnek ekstre, mutabakat ve PDF olarak WhatsApp'tan gönderme adımları.",
        "lead": "Cari hesap ekstresi, bir müşteri ya da tedarikçiyle belli bir dönemdeki bütün hareketleri ve dönem sonundaki bakiyeyi gösteren dökümdür.",
        "kart": "Ekstrede neler olur, örnek döküm, mutabakat ve WhatsApp'tan gönderme.",
        "ozellik": "pdf",
        "ilgili": ["cari-hesap-nedir", "borc-hatirlatma-mesaji-ornekleri", "veresiye-defteri-nasil-tutulur"],
        "govde": """
<h2>Cari hesap ekstresi ne işe yarar?</h2>
<ul>
<li><b>Borcu belgeler.</b> Müşteri tutarın nereden geldiğini satır satır görür.</li>
<li><b>Mutabakat sağlar.</b> İki tarafın kayıtları karşılaştırılır; fark varsa erkenden bulunur.</li>
<li><b>Tahsilatı hızlandırır.</b> Dökümle gelen hatırlatma, dökümsüz hatırlatmadan daha kolay sonuç verir.</li>
<li><b>Anlaşmazlığı önler.</b> “Ben onu ödemiştim” tartışması tarih ve tutarla çözülür.</li>
</ul>

<h2>Ekstrede hangi bilgiler bulunur?</h2>
<ul>
<li>Ekstreyi düzenleyen işletmenin adı</li>
<li>Müşterinin ya da tedarikçinin adı</li>
<li>Dönem: başlangıç ve bitiş tarihi</li>
<li>Dönem başı bakiyesi (devir)</li>
<li>Hareketler: tarih, açıklama, borç, alacak</li>
<li>Dönem sonu bakiyesi</li>
</ul>

<h2>Örnek cari hesap ekstresi</h2>
<div class="tablo"><table>
<thead><tr><th>Tarih</th><th>Açıklama</th><th>Borç</th><th>Alacak</th><th>Bakiye</th></tr></thead>
<tbody>
<tr><td>1 Kasım</td><td>Devir</td><td></td><td></td><td>2.400 ₺</td></tr>
<tr><td>4 Kasım</td><td>Satış: 40 m kumaş</td><td>5.600 ₺</td><td></td><td>8.000 ₺</td></tr>
<tr><td>11 Kasım</td><td>Tahsilat (nakit)</td><td></td><td>3.000 ₺</td><td>5.000 ₺</td></tr>
<tr><td>19 Kasım</td><td>Satış: 25 m astar</td><td>1.750 ₺</td><td></td><td>6.750 ₺</td></tr>
<tr><td>28 Kasım</td><td>Tahsilat (havale)</td><td></td><td>4.000 ₺</td><td>2.750 ₺</td></tr>
</tbody></table></div>
<p>Dönem sonunda müşterinin 2.750 ₺ borcu kalmıştır.</p>

<h2>Ekstre nasıl hazırlanır?</h2>
<ol>
<li><b>Dönemi seçin.</b> Genellikle ay başı ile ay sonu; yeni müşteride ilk alışverişten bugüne.</li>
<li><b>Devir bakiyesini yazın.</b> Dönemden önce kalan borç ya da alacak ilk satırdır.</li>
<li><b>Hareketleri tarih sırasıyla listeleyin.</b> Her satırda açıklama olsun.</li>
<li><b>Bakiyeyi satır satır yürütün.</b> Son satırdaki tutar dönem sonu bakiyesidir.</li>
<li><b>PDF olarak kaydedin.</b> Düzenlenemeyen bir dosya, ekran görüntüsünden daha güven verir.</li>
</ol>

<h2>Mutabakat nedir?</h2>
<p>Mutabakat, iki tarafın cari hesap kayıtlarının birbirini tutup tutmadığının karşılıklı onaylanmasıdır. Ekstreyi gönderir, karşı taraftan “mutabıkız” yanıtını ya da gördüğü farkı istersiniz. Düzenli mutabakat, yıl sonunda büyük farklarla karşılaşmanızı önler. Resmî bildirimlerle ilgili yükümlülükleriniz için mali müşavirinize danışın.</p>

<h2>Ekstreyi müşteriye nasıl göndermeli?</h2>
<ul>
<li>Ay sonunda düzenli gönderin; müşteri bunu bir alışkanlık olarak görür, ısrar olarak değil.</li>
<li>Kısa bir not ekleyin: “Kasım ayı ekstreniz ektedir, kalan 2.750 ₺.”</li>
<li>Müşterinin en çok kullandığı kanalı seçin; esnaf için bu çoğunlukla WhatsApp'tır.</li>
</ul>
<p>Hazır metinler için <a href="/rehber/borc-hatirlatma-mesaji-ornekleri">borç hatırlatma mesajı örnekleri</a> yazısına bakın.</p>

<h2>Hesabım Muhasebe ile PDF ekstre</h2>
<p>Hesabım Muhasebe'de müşterinin sayfasında <b>Paylaş</b>'a dokunun; tüm hareketleri ya da seçtiğiniz tarih aralığını PDF ekstre olarak oluşturup WhatsApp, e-posta ya da mesajla gönderin. Devir bakiyesi ve dönem sonu bakiyesi kendiliğinden hesaplanır. Ayrıntılar: <a href="/ozellikler/pdf-ekstre-ve-hatirlatma">PDF ekstre ve hatırlatma</a>.</p>
""",
        "sss": [
            ("Cari hesap ekstresi ne sıklıkla gönderilmeli?", "Düzenli çalıştığınız müşterilere ayda bir göndermek yaygındır. Borcu biriken müşteride iki haftada bir göndermek tahsilatı kolaylaştırır."),
            ("Ekstre ile fatura aynı şey mi?", "Hayır. Fatura tek bir satışın belgesidir. Ekstre, bir dönemdeki bütün satışların ve ödemelerin dökümüdür ve resmî belge niteliği taşımaz."),
            ("Hesap özeti ile cari ekstre farklı mı?", "Günlük kullanımda aynı anlama gelir: müşterinin hesabındaki hareketlerin dökümü."),
        ],
    },
    {
        "slug": "stok-takibi-nasil-yapilir",
        "baslik": "Stok Takibi Nasıl Yapılır? Küçük İşletme Rehberi",
        "h1": "Stok takibi nasıl yapılır?",
        "desc": "Küçük işletmelerde stok takibi nasıl yapılır? Giriş, çıkış, sayım, kritik stok ve ortalama maliyet; defter, Excel ve telefon uygulamasıyla stok tutma.",
        "lead": "Stok takibi, elinizde hangi üründen ne kadar olduğunu her an bilmektir. Doğru yapıldığında ne “bitmiş” dersiniz ne de rafta para bağlarsınız.",
        "kart": "Giriş, çıkış, sayım, kritik stok ve maliyet; adım adım kurulum.",
        "ozellik": "stok",
        "ilgili": ["isletme-giderleri-nasil-takip-edilir", "cari-hesap-nedir", "on-muhasebe-nedir"],
        "govde": """
<h2>Stok takibi neden gerekli?</h2>
<ul>
<li><b>Satış kaçırmazsınız.</b> Ürünün bittiğini müşteri sorunca değil, bitmeden önce öğrenirsiniz.</li>
<li><b>Paranız rafta beklemez.</b> Az satan ürünü fazla almazsınız.</li>
<li><b>Fireyi ve kaybı görürsünüz.</b> Kayıttaki miktar ile raftaki miktar tutmuyorsa bir sorun vardır.</li>
<li><b>Gerçek kârınızı bilirsiniz.</b> Ürünün size kaça mal olduğunu bilmeden kâr hesaplanmaz.</li>
</ul>

<h2>Stok takibinin dört temel hareketi</h2>
<ul>
<li><b>Alış (giriş):</b> tedarikçiden mal gelir, stok artar.</li>
<li><b>Satış (çıkış):</b> müşteriye mal gider, stok azalır.</li>
<li><b>Diğer giriş ve çıkışlar:</b> müşteri iadesi, üretimden gelen mal, fire, numune, hasar.</li>
<li><b>Sayım:</b> raftaki gerçek miktar sayılır ve kayıt buna göre düzeltilir.</li>
</ul>
<p>Formül şudur: <b>eldeki stok = başlangıç + girişler − çıkışlar</b>. Sayım yapıldığında başlangıç noktası sayılan miktar olur.</p>

<h2>Adım adım stok takibi kurulumu</h2>
<ol>
<li><b>Ürün listesini çıkarın.</b> Her ürüne net bir ad verin: “Vida” değil, “4x40 sunta vidası (kutu)”.</li>
<li><b>Birimi belirleyin.</b> Adet, metre, kilogram, koli, top… Aynı ürünü bir gün metreyle bir gün topla yazmayın.</li>
<li><b>Açılış sayımı yapın.</b> Bugün elinizde ne varsa sayın ve başlangıç miktarı olarak yazın.</li>
<li><b>Alış ve satış fiyatını girin.</b> Maliyet ve kâr bu iki rakamdan hesaplanır.</li>
<li><b>Her hareketi o an kaydedin.</b> Mal geldiğinde girişi, satıldığında çıkışı yazın.</li>
<li><b>Kritik seviye belirleyin.</b> “Bu ürün 10 adedin altına düşerse sipariş veririm” gibi bir sınır koyun.</li>
<li><b>Düzenli sayın.</b> Ayda bir ya da sezon başında kaydı rafla karşılaştırın.</li>
</ol>

<h2>Örnek: bir ürünün stok hareketleri</h2>
<div class="tablo"><table>
<thead><tr><th>Tarih</th><th>Hareket</th><th>Miktar</th><th>Birim fiyat</th><th>Eldeki</th></tr></thead>
<tbody>
<tr><td>1 Aralık</td><td>Başlangıç</td><td>+120 m</td><td>85 ₺</td><td>120 m</td></tr>
<tr><td>3 Aralık</td><td>Alış</td><td>+100 m</td><td>85 ₺</td><td>220 m</td></tr>
<tr><td>5 Aralık</td><td>Satış</td><td>−40 m</td><td>140 ₺</td><td>180 m</td></tr>
<tr><td>9 Aralık</td><td>Fire</td><td>−3 m</td><td></td><td>177 m</td></tr>
</tbody></table></div>

<h2>Ortalama maliyet nedir?</h2>
<p>Aynı ürünü farklı zamanlarda farklı fiyatlara alırsınız. Ortalama maliyet, eldeki malın birim başına size kaça geldiğini gösterir: 100 metreyi 80 ₺'den, 100 metreyi 90 ₺'den aldıysanız ortalama maliyet 85 ₺'dir. Satıştan elde ettiğiniz kâr, satış fiyatı ile bu ortalama maliyet arasındaki farktır.</p>

<h2>Stok takibinde sık yapılan hatalar</h2>
<ul>
<li>Fireyi ve numuneyi kaydetmemek; kayıt ile raf arasındaki fark böyle büyür.</li>
<li>Müşteri iadesini stoğa geri almamak.</li>
<li>Sayımı yılda bire bırakmak; fark çıktığında nedenini bulmak imkânsızlaşır.</li>
<li>Stok ile cari hesabı ayrı ayrı tutmak; aynı satışı iki kez yazmak hem zaman alır hem hata doğurur.</li>
</ul>

<h2>Hesabım Muhasebe ile stok takibi</h2>
<p>Hesabım Muhasebe'de ürünlerinizi 20 farklı birimle ekleyebilirsiniz. Alış stoğu artırır ve tutarı tedarikçinin hesabına yazar; satış stoğu düşürür ve tutarı müşterinin hesabına yazar. Yani stok ve cari hesap aynı kayıtla güncellenir. Kritik seviyenin altına düşen ürün kırmızıyla gösterilir; iade, üretim, fire ve numune ayrı ayrı kaydedilir. Ayrıntılar: <a href="/ozellikler/stok-takibi">stok takibi</a>.</p>
""",
        "sss": [
            ("Stok takibi için barkod şart mı?", "Hayır. Ürün sayısı az olan işletmelerde ürünü adından seçmek yeterlidir. Barkod, çok kalemli ve hızlı satış yapılan mağazalarda işi hızlandırır."),
            ("Ne sıklıkla stok sayımı yapmalıyım?", "Ürün çeşidi ve satış hızına göre değişir. Küçük işletmelerde ayda bir kısmi, yılda bir tam sayım yaygındır."),
            ("Stok eksiye düşerse ne olur?", "Kayıtta olmayan bir malı satmışsınız demektir: ya bir alış girilmemiştir ya da sayım eksik yapılmıştır. Eksi stok, kayıtların düzeltilmesi gerektiğinin işaretidir."),
        ],
    },
    {
        "slug": "isletme-giderleri-nasil-takip-edilir",
        "baslik": "İşletme Giderleri Nasıl Takip Edilir?",
        "h1": "İşletme giderleri nasıl takip edilir?",
        "desc": "Kira, fatura, maaş ve diğer işletme giderleri nasıl takip edilir? Sabit ve değişken gider, ödenecek faturalar, vade ve ay sonu kâr hesabı.",
        "lead": "Satışınız iyi olduğu hâlde ay sonunda para kalmıyorsa cevap çoğunlukla giderlerdedir. Gider takibi, paranın nereye gittiğini görmenin tek yoludur.",
        "kart": "Sabit ve değişken gider, ödenecek faturalar, vade ve gerçek kâr.",
        "ozellik": "gider",
        "ilgili": ["stok-takibi-nasil-yapilir", "on-muhasebe-nedir", "cari-hesap-nedir"],
        "govde": """
<h2>İşletme gideri nedir?</h2>
<p>İşletme gideri, işinizi yürütmek için yaptığınız ve satılacak mal almak dışındaki harcamalardır: kira, elektrik, su, doğal gaz, internet, maaş, sigorta, vergi, yakıt, kargo, bakım ve onarım gibi.</p>

<h2>Sabit gider ve değişken gider</h2>
<ul>
<li><b>Sabit gider:</b> satış yapsanız da yapmasanız da her ay gelen giderler. Kira, maaş, abonelikler.</li>
<li><b>Değişken gider:</b> işin yoğunluğuna göre değişen giderler. Elektrik, yakıt, kargo, ambalaj.</li>
</ul>
<p>Sabit giderlerinizin toplamı, kapıyı açtığınız gün karşılamanız gereken tutardır. Bu rakamı bilmek, ayda en az ne kadar satış yapmanız gerektiğini söyler.</p>

<h2>Giderler nasıl kaydedilir?</h2>
<ol>
<li><b>Gider kalemlerini belirleyin.</b> Kira, elektrik, maaş gibi başlıklar açın; “diğer” başlığını küçük tutun.</li>
<li><b>Her gideri tutarı ve tarihiyle yazın.</b> Küçük harcamalar da toplamda büyür.</li>
<li><b>Ödendi mi, ödenecek mi ayırın.</b> Faturası gelmiş ama henüz ödenmemiş gider ayrı görünmelidir.</li>
<li><b>Vadeyi not edin.</b> Geciken fatura gecikme bedeli getirir.</li>
<li><b>Paranın nereden çıktığını yazın.</b> Nakit mi, banka mı; kasanızın doğru kalması buna bağlıdır.</li>
</ol>

<h2>Örnek aylık gider tablosu</h2>
<div class="tablo"><table>
<thead><tr><th>Gider</th><th>Tür</th><th>Tutar</th><th>Durum</th></tr></thead>
<tbody>
<tr><td>Kira</td><td>Sabit</td><td>22.000 ₺</td><td>Ödendi</td></tr>
<tr><td>Personel maaşı</td><td>Sabit</td><td>35.000 ₺</td><td>Ödendi</td></tr>
<tr><td>Elektrik</td><td>Değişken</td><td>3.450 ₺</td><td>Ödenecek (vade 14 Aralık)</td></tr>
<tr><td>İnternet</td><td>Sabit</td><td>650 ₺</td><td>Ödendi</td></tr>
<tr><td><b>Toplam</b></td><td></td><td><b>61.100 ₺</b></td><td></td></tr>
</tbody></table></div>

<h2>Gerçek kâr nasıl hesaplanır?</h2>
<p>Sattığınız malın alış fiyatıyla satış fiyatı arasındaki fark brüt kârdır. Gerçek kazancınızı görmek için bundan giderleri de düşmeniz gerekir:</p>
<p><b>Kazanç = satış − alış − gider</b></p>
<p>Ayda 125.000 ₺ satış, 26.000 ₺ alış ve 61.000 ₺ gider varsa elinizde kalan 38.000 ₺'dir; 99.000 ₺ değil.</p>

<h2>Gider takibini kolaylaştıran alışkanlıklar</h2>
<ul>
<li>Her ay tekrarlayan giderleri bir kez tanımlayın, her ay yeniden yazmayın.</li>
<li>Fatura geldiği gün “ödenecek” olarak kaydedin; ödeyince kapatın.</li>
<li>Ay sonunda en büyük üç gider kalemine bakın; tasarruf çoğunlukla oradadır.</li>
<li>İşletme harcamasıyla kişisel harcamayı ayrı tutun.</li>
</ul>

<h2>Hesabım Muhasebe ile gider takibi</h2>
<p>Hesabım Muhasebe'de giderler ayrı bir sekmede durur. Kira ve maaş gibi kalemleri <b>sabit gider</b> olarak tanımlarsanız günü gelince kendiliğinden yazılır. Henüz ödemediğiniz faturayı vadesiyle “ödenecek” olarak kaydedersiniz; vadesi yaklaşınca ana ekranda görünür; ödediğinizde ÖDE ile kapatırsınız. Raporlarda satış − alış − gider farkını görürsünüz. Ayrıntılar: <a href="/ozellikler/gider-takibi">gider takibi</a>.</p>
<p>Vergi indirimi ve belgelendirme gibi konular için mali müşavirinize danışın; bu yazı günlük takip içindir.</p>
""",
        "sss": [
            ("Sattığım malın alış bedeli gider midir?", "Günlük takipte ayrı tutulur: mal alışı stok ve tedarikçi hesabına, kira ve fatura gibi harcamalar gider hesabına yazılır. Böylece hem ürün kârını hem işletme giderini ayrı ayrı görürsünüz."),
            ("Hangi giderleri kaydetmeliyim?", "İşletme için yapılan her harcamayı. Küçük görünen kargo, çay, temizlik gibi kalemler ay sonunda toplamda dikkate değer bir tutar olur."),
            ("Ödenecek gider ne demek?", "Faturası ya da borcu doğmuş ama henüz ödenmemiş giderdir. Ayrı görünmesi, önünüzdeki ödemeleri planlamanızı sağlar."),
        ],
    },
    {
        "slug": "on-muhasebe-nedir",
        "baslik": "Ön Muhasebe Nedir? Muhasebeden Farkı Ne?",
        "h1": "Ön muhasebe nedir?",
        "desc": "Ön muhasebe nedir, neleri kapsar, genel muhasebeden farkı nedir? Küçük işletmelerde cari, kasa, stok ve gider takibinin günlük düzeni.",
        "lead": "Ön muhasebe, işletmenin günlük para ve mal hareketlerinin kaydıdır: kim ne aldı, kim ne ödedi, kasada ne var, rafta ne kaldı.",
        "kart": "Neleri kapsar, muhasebeden farkı, küçük işletmede günlük düzen.",
        "ozellik": "kasa",
        "ilgili": ["cari-hesap-nedir", "stok-takibi-nasil-yapilir", "isletme-giderleri-nasil-takip-edilir"],
        "govde": """
<h2>Ön muhasebe neleri kapsar?</h2>
<ul>
<li><b>Cari hesap takibi:</b> müşterilerden alacaklar ve tedarikçilere borçlar.</li>
<li><b>Kasa ve banka takibi:</b> giren ve çıkan para, eldeki nakit.</li>
<li><b>Stok takibi:</b> hangi üründen ne kadar var, ne alındı, ne satıldı.</li>
<li><b>Gider takibi:</b> kira, fatura, maaş ve diğer harcamalar.</li>
<li><b>Belgelerin düzeni:</b> fatura, makbuz ve dekontların saklanması.</li>
</ul>

<h2>Ön muhasebe ile genel muhasebenin farkı</h2>
<div class="tablo"><table>
<thead><tr><th>Konu</th><th>Ön muhasebe</th><th>Genel (resmî) muhasebe</th></tr></thead>
<tbody>
<tr><td><b>Amaç</b></td><td>Günlük işi yönetmek</td><td>Yasal yükümlülükleri yerine getirmek</td></tr>
<tr><td><b>Kim yapar</b></td><td>İşletme sahibi ya da çalışanı</td><td>Mali müşavir</td></tr>
<tr><td><b>Ne tutulur</b></td><td>Cari, kasa, stok, gider</td><td>Yasal defterler, beyannameler</td></tr>
<tr><td><b>Ne zaman</b></td><td>Her gün, anında</td><td>Dönemsel</td></tr>
</tbody></table></div>
<p>İkisi birbirinin yerine geçmez; birbirini tamamlar. Düzenli bir ön muhasebe, mali müşavirinizin işini de kolaylaştırır.</p>

<h2>Küçük işletme için ön muhasebe neden önemli?</h2>
<ul>
<li>Kimden ne kadar alacağınız olduğunu bilirsiniz ve tahsil edersiniz.</li>
<li>Kime ne zaman ödeme yapacağınızı bilirsiniz; nakit sıkışıklığına hazırlıksız yakalanmazsınız.</li>
<li>Hangi ürünün ve hangi müşterinin kazandırdığını görürsünüz.</li>
<li>Ay sonunda gerçekten ne kazandığınızı hesaplayabilirsiniz.</li>
</ul>

<h2>Günlük ön muhasebe düzeni</h2>
<ol>
<li><b>Gün içinde:</b> her satışı, tahsilatı, alışı ve ödemeyi o an kaydedin.</li>
<li><b>Gün sonunda:</b> kasadaki parayı sayın, kayıtla karşılaştırın.</li>
<li><b>Hafta sonunda:</b> vadesi geçen alacaklara ve yaklaşan ödemelere bakın.</li>
<li><b>Ay sonunda:</b> müşterilere ekstre gönderin, satış − alış − gider farkına bakın.</li>
</ol>

<h2>Ön muhasebe programı seçerken nelere bakmalı?</h2>
<ul>
<li><b>Kullanım kolaylığı:</b> tezgâh başında birkaç saniyede kayıt girebilmelisiniz.</li>
<li><b>Telefonla çalışma:</b> bilgisayar başına geçmeyi beklerseniz kayıt gecikir.</li>
<li><b>Yedekleme:</b> telefon kaybolsa da veriler geri gelmeli.</li>
<li><b>Paylaşım:</b> müşteriye ekstre gönderebilmeli, ekibinizle birlikte kullanabilmelisiniz.</li>
<li><b>İhtiyaca uygunluk:</b> e-fatura ve resmî defter gerekiyorsa bunları sunan bir program ya da mali müşaviriniz gerekir.</li>
</ul>

<h2>Hesabım Muhasebe nerede durur?</h2>
<p>Hesabım Muhasebe bir ön muhasebe uygulamasıdır: veresiye ve cari hesap, stok, gider, kasa ve raporları telefonda tutar. E-fatura düzenlemez, resmî defter tutmaz ve beyanname vermez; bu işler için mali müşavirinizle çalışmaya devam edersiniz. Günlük alacak-borç ve kasa takibini kolaylaştırır. <a href="/ozellikler/">Tüm özellikleri</a> inceleyin.</p>
""",
        "sss": [
            ("Ön muhasebe için muhasebeci olmak gerekir mi?", "Hayır. Ön muhasebe, günlük hareketlerin düzenli kaydıdır; işletme sahibi ya da bir çalışan yapabilir."),
            ("Ön muhasebe tutmak zorunlu mu?", "Yasal zorunluluklar resmî defterler ve beyannamelerle ilgilidir; bunları mali müşaviriniz yürütür. Ön muhasebe ise işinizi yönetebilmeniz için gereklidir."),
            ("Hesabım Muhasebe e-fatura keser mi?", "Hayır. Hesabım Muhasebe cari hesap, stok, gider ve kasa takibi içindir; e-fatura düzenlemez."),
        ],
    },
]
