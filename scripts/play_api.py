#!/usr/bin/env python3
"""Google Play Developer API yardımcısı (Codemagic'te çalışır).

Kullanım:
  python3 scripts/play_api.py oku          -> abonelikler, temel planlar, bölge fiyatları ve sürüm kanalları (HİÇBİR ŞEY DEĞİŞTİRMEZ)
  python3 scripts/play_api.py fiyat-uygula -> PREMIUM_PLAN'daki fiyatları uygular: premium.yearly aboneliğinde
                                              "yearly" temel planının fiyatı güncellenir, yoksa "monthly" temel planı eklenip etkinleştirilir
  python3 scripts/play_api.py yukle <aab> [kanal] -> AAB'yi yükler ve kanala (varsayılan alpha = kapalı test) tam sürüm olarak koyar

Kimlik: GCLOUD_SERVICE_ACCOUNT_CREDENTIALS ortam değişkeni (Codemagic 'google_play' grubu, gizli).
Anahtarın içeriği hiçbir zaman yazdırılmaz.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import jwt  # pyjwt

PACKAGE = os.environ.get("PLAY_PACKAGE", "com.hesabimmuhasebe")
API = "https://androidpublisher.googleapis.com/androidpublisher/v3"
# Fiyatı raporlanacak bölgeler (iOS'ta açık ana pazarlar)
REGIONS = ["TR", "DE", "AT", "CH", "NL", "BE", "FR", "GB", "US", "CA", "AU", "SA", "AE"]


def token() -> str:
    raw = os.environ.get("GCLOUD_SERVICE_ACCOUNT_CREDENTIALS", "")
    if not raw.strip():
        sys.exit("HATA: GCLOUD_SERVICE_ACCOUNT_CREDENTIALS boş (Codemagic 'google_play' grubu eklenmemiş)")
    try:
        # Telefondan yapıştırırken başa/sona fazladan metin eklenebiliyor: client_email içeren JSON nesnesi aranır.
        # Yalnızca alan ADLARI yazdırılır, değerler asla.
        text = raw.strip()
        # iPhone'da yapıştırırken düz tırnaklar "akıllı tırnağa" dönüşebiliyor: geri çevrilir
        smart = sum(text.count(c) for c in "\u201c\u201d\u201e\u2018\u2019")
        if smart:
            print(f"Not: {smart} akıllı tırnak düz tırnağa çevrildi")
            text = (text.replace("\u201c", '"').replace("\u201d", '"').replace("\u201e", '"')
                    .replace("\u2018", "'").replace("\u2019", "'"))
        nonascii = sorted({hex(ord(c)) for c in text if ord(c) > 126})
        if nonascii:
            print(f"Not: ASCII dışı karakterler: {nonascii[:10]}")
        dec, pos, sa = json.JSONDecoder(), 0, None
        while pos < len(text):
            i = text.find("{", pos)
            if i < 0:
                break
            try:
                obj, end = dec.raw_decode(text, i)
            except json.JSONDecodeError:
                pos = i + 1
                continue
            keys = sorted(obj.keys()) if isinstance(obj, dict) else type(obj).__name__
            print(f"JSON nesnesi bulundu (karakter {i}-{end}), alanlar: {keys}")
            if isinstance(obj, dict) and "client_email" in obj:
                sa = obj
                break
            pos = end
        print(f"Toplam uzunluk: {len(text)} karakter, ilk karakter: {text[:1]!r}, son karakter: {text[-1:]!r}")
        if sa is None and not text.startswith("{"):
            # Kopyalarken baştaki "{" ya da sondaki "}" kaçmış olabilir: süslü parantezle tamamlanıp tekrar denenir
            fixed = "{" + text.strip().strip(",") + ("" if text.endswith("}") else "}")
            try:
                obj = json.loads(fixed)
                if isinstance(obj, dict) and "client_email" in obj:
                    print("Not: baştaki/sondaki süslü parantez eksikti, tamamlandı")
                    sa = obj
            except json.JSONDecodeError as e:
                print(f"Tamamlama denemesi başarısız: {e.msg} (karakter {e.pos})")
        if sa is None:
            sys.exit("HATA: client_email içeren anahtar bulunamadı")
    except json.JSONDecodeError as e:
        sys.exit(f"HATA: anahtar JSON olarak okunamadı (eksik ya da bozuk yapıştırılmış olabilir): {e.msg}")
    for k in ("client_email", "private_key", "token_uri"):
        if k not in sa:
            sys.exit(f"HATA: anahtarda '{k}' alanı yok; dosyanın tamamı yapıştırılmamış olabilir")
    print(f"Anahtar okundu: {sa['client_email'].split('@')[0]}@… (proje {sa.get('project_id', '?')})")
    now = int(time.time())
    assertion = jwt.encode(
        {
            "iss": sa["client_email"],
            "scope": "https://www.googleapis.com/auth/androidpublisher",
            "aud": sa["token_uri"],
            "iat": now,
            "exp": now + 3600,
        },
        sa["private_key"],
        algorithm="RS256",
    )
    body = urllib.parse.urlencode(
        {"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion}
    ).encode()
    req = urllib.request.Request(sa["token_uri"], data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req) as r:
        return json.load(r)["access_token"]


class Play:
    def __init__(self):
        self.t = token()

    def call(self, method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            API + path,
            data=data,
            method=method,
            headers={"Authorization": f"Bearer {self.t}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req) as r:
                txt = r.read().decode()
                return json.loads(txt) if txt else {}
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:400]
            raise RuntimeError(f"{method} {path} -> {e.code}: {msg}") from None


def money(m):
    if not m:
        return "-"
    units = int(m.get("units", "0") or 0)
    nanos = int(m.get("nanos", 0) or 0)
    return f"{units + nanos / 1e9:.2f} {m.get('currencyCode', '')}"


def oku(p: Play):
    print(f"\n=== ABONELİKLER ({PACKAGE}) ===")
    res = p.call("GET", f"/applications/{PACKAGE}/subscriptions?showArchived=true")
    subs = res.get("subscriptions", [])
    if not subs:
        print("Abonelik yok")
    for s in subs:
        title = (s.get("listings") or [{}])[0].get("title", "")
        print(f"\nABONELİK {s['productId']}  ({title})  arşiv={s.get('archived', False)}")
        for bp in s.get("basePlans", []):
            kind = "aylık" if "P1M" in json.dumps(bp) else ("yıllık" if "P1Y" in json.dumps(bp) else "?")
            print(f"  TEMEL PLAN {bp['basePlanId']}  durum={bp.get('state')}  süre={kind}")
            prices = {r["regionCode"]: r.get("price") for r in bp.get("regionalConfigs", [])}
            print(f"    bölge sayısı: {len(prices)}")
            for rc in REGIONS:
                if rc in prices:
                    print(f"    {rc}: {money(prices[rc])}")
            other = bp.get("otherRegionsConfig")
            if other:
                print(f"    diğer bölgeler: USD {money(other.get('usdPrice'))} / EUR {money(other.get('eurPrice'))}")
        try:
            offers = p.call(
                "GET", f"/applications/{PACKAGE}/subscriptions/{s['productId']}/basePlans/-/offers"
            ).get("subscriptionOffers", [])
            for o in offers:
                print(f"  TEKLİF {o['basePlanId']}/{o['offerId']} durum={o.get('state')}")
        except RuntimeError as e:
            print(f"  teklifler okunamadı: {e}")

    print("\n=== SÜRÜM KANALLARI ===")
    edit = p.call("POST", f"/applications/{PACKAGE}/edits", {})
    eid = edit["id"]
    try:
        tracks = p.call("GET", f"/applications/{PACKAGE}/edits/{eid}/tracks").get("tracks", [])
        for t in tracks:
            for r in t.get("releases", []):
                print(
                    f"  {t['track']}: {r.get('name', '')} durum={r.get('status')} "
                    f"sürüm kodları={r.get('versionCodes', [])} oran={r.get('userFraction', '')}"
                )
            if not t.get("releases"):
                print(f"  {t['track']}: (boş)")
        det = p.call("GET", f"/applications/{PACKAGE}/edits/{eid}/details")
        print(f"\nVarsayılan dil: {det.get('defaultLanguage')}")
    finally:
        # Düzenleme onaylanmadan silinir: Play'de hiçbir şey değişmez
        p.call("DELETE", f"/applications/{PACKAGE}/edits/{eid}")
        print("(okuma için açılan düzenleme kaydedilmeden silindi)")


# iOS ile aynı fiyatlar (App Store: premium.yearly.a 1.999,99 TL, premium.monthly.a 299,99 TL)
PREMIUM_SUB = "premium.yearly"
PREMIUM_PLAN = {
    "yearly": {"period": "P1Y", "prices": {"TR": ("TRY", "1999.99")}},
    "monthly": {"period": "P1M", "prices": {"TR": ("TRY", "299.99")}},
}


def price_obj(cur, amount):
    units, _, frac = amount.partition(".")
    return {"currencyCode": cur, "units": units, "nanos": int((frac + "000000000")[:9])}


def fiyat_uygula(p: Play):
    path = f"/applications/{PACKAGE}/subscriptions/{PREMIUM_SUB}"
    sub = p.call("GET", path)
    plans = {bp["basePlanId"]: bp for bp in sub.get("basePlans", [])}
    template = plans.get("yearly")
    if not template:
        sys.exit("HATA: premium.yearly aboneliğinde 'yearly' temel planı yok")
    new_plans = []
    for bp_id, want in PREMIUM_PLAN.items():
        bp = json.loads(json.dumps(plans.get(bp_id) or template))
        if bp_id not in plans:
            # Yeni temel plan: yıllık plandaki ayarlar kopyalanır, süre değişir; geriye dönük uyumlu plan yalnızca biri olabilir
            bp = {k: v for k, v in bp.items() if k in ("autoRenewingBasePlanType", "regionalConfigs", "otherRegionsConfig")}
            bp["basePlanId"] = bp_id
            ar = bp.setdefault("autoRenewingBasePlanType", {})
            ar["billingPeriodDuration"] = want["period"]
            ar["legacyCompatible"] = False
            ar.pop("legacyCompatibleSubscriptionOfferId", None)
            bp.pop("otherRegionsConfig", None)
        regional = {r["regionCode"]: r for r in bp.get("regionalConfigs", [])}
        for region, (cur, amount) in want["prices"].items():
            old = regional.get(region, {}).get("price")
            regional[region] = {"regionCode": region, "newSubscriberAvailability": True, "price": price_obj(cur, amount)}
            print(f"{bp_id} {region}: {money(old)} -> {amount} {cur}")
        bp["regionalConfigs"] = list(regional.values())
        new_plans.append(bp)
    # Listede olmayan başka temel planlar varsa korunur
    for bp_id, bp in plans.items():
        if bp_id not in PREMIUM_PLAN:
            new_plans.append(bp)
    sub["basePlans"] = new_plans
    q = "updateMask=basePlans&regionsVersion.version=2022/02"
    res = p.call("PATCH", f"{path}?{q}", sub)
    for bp in res.get("basePlans", []):
        print(f"kaydedildi: {bp['basePlanId']} durum={bp.get('state')}")
        if bp.get("state") == "DRAFT":
            p.call("POST", f"{path}/basePlans/{bp['basePlanId']}:activate", {})
            print(f"etkinleştirildi: {bp['basePlanId']}")


def yukle(p: Play, aab: str, track: str):
    if track == "production":
        sys.exit("HATA: üretime yükleme bu betikle yapılmaz (ayrı onay gerekir)")
    edit = p.call("POST", f"/applications/{PACKAGE}/edits", {})
    eid = edit["id"]
    ok = False
    try:
        with open(aab, "rb") as f:
            data = f.read()
        print(f"AAB yükleniyor: {os.path.basename(aab)} ({len(data) // 1024} KB)")
        req = urllib.request.Request(
            f"https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/{PACKAGE}/edits/{eid}/bundles?uploadType=media",
            data=data,
            method="POST",
            headers={"Authorization": f"Bearer {p.t}", "Content-Type": "application/octet-stream"},
        )
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                bundle = json.load(r)
        except urllib.error.HTTPError as e:
            sys.exit(f"HATA: AAB yüklenemedi {e.code}: {e.read().decode()[:400]}")
        code = str(bundle["versionCode"])
        print(f"Yüklendi: sürüm kodu {code}")
        name = os.environ.get("SURUM_ADI", code)
        notes = os.environ.get("SURUM_NOTU", "Performans iyileştirmeleri ve hata düzeltmeleri.")
        p.call(
            "PUT",
            f"/applications/{PACKAGE}/edits/{eid}/tracks/{track}",
            {
                "track": track,
                "releases": [
                    {
                        "name": name,
                        "versionCodes": [code],
                        "status": "completed",
                        "releaseNotes": [{"language": "tr-TR", "text": notes}],
                    }
                ],
            },
        )
        res = p.call("POST", f"/applications/{PACKAGE}/edits/{eid}:commit", {})
        ok = True
        print(f"Kaydedildi: {track} kanalı -> {name} ({code}), düzenleme {res.get('id')}")
    finally:
        if not ok:
            try:
                p.call("DELETE", f"/applications/{PACKAGE}/edits/{eid}")
                print("(hata: düzenleme kaydedilmeden silindi, Play'de bir şey değişmedi)")
            except RuntimeError:
                pass


def grup_ekle(p: Play, group: str, track: str):
    """Kapalı test kanalının test kullanıcılarına Google Grubu ekler (mevcut gruplar korunur)."""
    edit = p.call("POST", f"/applications/{PACKAGE}/edits", {})
    eid = edit["id"]
    ok = False
    try:
        cur = p.call("GET", f"/applications/{PACKAGE}/edits/{eid}/testers/{track}")
        groups = list(cur.get("googleGroups", []))
        print(f"{track} kanalındaki mevcut Google grupları: {groups or 'yok'}")
        if group in groups:
            print("Grup zaten ekli, değişiklik yok")
            return
        groups.append(group)
        p.call("PUT", f"/applications/{PACKAGE}/edits/{eid}/testers/{track}", {"googleGroups": groups})
        p.call("POST", f"/applications/{PACKAGE}/edits/{eid}:commit", {})
        ok = True
        after = p.call("POST", f"/applications/{PACKAGE}/edits", {})
        res = p.call("GET", f"/applications/{PACKAGE}/edits/{after['id']}/testers/{track}")
        p.call("DELETE", f"/applications/{PACKAGE}/edits/{after['id']}")
        print(f"Kaydedildi. {track} kanalındaki Google grupları: {res.get('googleGroups', [])}")
    finally:
        if not ok:
            try:
                p.call("DELETE", f"/applications/{PACKAGE}/edits/{eid}")
            except RuntimeError:
                pass


def ulke_ac(p: Play, track: str):
    """Test kanalını tüm ülkelere açar: kanaldaki sürüm(ler)in ülke hedeflemesi 'dünyanın geri kalanı dahil' yapılır."""
    edit = p.call("POST", f"/applications/{PACKAGE}/edits", {})
    eid = edit["id"]
    ok = False
    try:
        try:
            ca = p.call("GET", f"/applications/{PACKAGE}/edits/{eid}/countryAvailability/{track}")
            print(f"Önce: {len(ca.get('countries', []))} ülke, dünyanın geri kalanı={ca.get('restOfWorld')}")
        except RuntimeError as e:
            print(f"Önceki ülke durumu okunamadı: {e}")
        t = p.call("GET", f"/applications/{PACKAGE}/edits/{eid}/tracks/{track}")
        releases = t.get("releases", [])
        if not releases:
            sys.exit(f"HATA: {track} kanalında sürüm yok")
        for r in releases:
            prev = r.get("countryTargeting", {}).get("countries", [])
            r["countryTargeting"] = {"countries": prev or ["TR"], "includeRestOfWorld": True}
        p.call("PUT", f"/applications/{PACKAGE}/edits/{eid}/tracks/{track}", {"track": track, "releases": releases})
        p.call("POST", f"/applications/{PACKAGE}/edits/{eid}:commit", {})
        ok = True
        after = p.call("POST", f"/applications/{PACKAGE}/edits", {})
        try:
            ca = p.call("GET", f"/applications/{PACKAGE}/edits/{after['id']}/countryAvailability/{track}")
            print(f"Sonra: {len(ca.get('countries', []))} ülke, dünyanın geri kalanı={ca.get('restOfWorld')}")
        finally:
            p.call("DELETE", f"/applications/{PACKAGE}/edits/{after['id']}")
    finally:
        if not ok:
            try:
                p.call("DELETE", f"/applications/{PACKAGE}/edits/{eid}")
            except RuntimeError:
                pass


# Apple ile aynı kapalı tutulan ülkeler (ICP, WhatsApp yasağı, PSE kaydı)
KAPALI = {"CN", "RU", "TM", "ID"}


def fiyat_dunya(p: Play, path_json: str, apply: bool):
    """store/fiyat/play_premium.json'daki (App Store'dan alınan) fiyatları Premium'un yearly ve monthly planlarına uygular.
    Play'in o bölgedeki para birimi Apple'dakiyle aynıysa fiyat aynen, değilse Google'ın çevirisiyle yazılır."""
    want = json.load(open(path_json))
    base = f"/applications/{PACKAGE}/pricing:convertRegionPrices"
    probe = p.call("POST", base, {"price": price_obj("USD", "39.99")})
    version = probe.get("regionVersion", {}).get("version", "2022/02")
    play_cur = {rc: v["price"]["currencyCode"] for rc, v in probe.get("convertedRegionPrices", {}).items()}
    print(f"Play bölge sürümü {version}, Play'in desteklediği bölge sayısı: {len(play_cur)}")
    cache = {}

    def converted(cur, amount, region):
        k = (cur, amount)
        if k not in cache:
            cache[k] = p.call("POST", base, {"price": price_obj(cur, amount)}).get("convertedRegionPrices", {})
        r = cache[k].get(region)
        return r["price"] if r else None

    path = f"/applications/{PACKAGE}/subscriptions/{PREMIUM_SUB}"
    sub = p.call("GET", path)
    summary = []
    for bp in sub.get("basePlans", []):
        plan = want.get(bp["basePlanId"])
        if not plan:
            continue
        regional = {r["regionCode"]: r for r in bp.get("regionalConfigs", [])}
        same = conv = skip = 0
        for region, (cur, amount) in sorted(plan.items()):
            if region in KAPALI:
                continue
            if region not in play_cur:
                skip += 1
                continue
            if play_cur[region] == cur:
                price = price_obj(cur, amount)
                same += 1
            else:
                price = converted(cur, amount, region)
                if not price:
                    skip += 1
                    continue
                conv += 1
            regional[region] = {"regionCode": region, "newSubscriberAvailability": True, "price": price}
        for region in KAPALI:
            if region in regional:
                regional[region]["newSubscriberAvailability"] = False
        bp["regionalConfigs"] = list(regional.values())
        summary.append(f"{bp['basePlanId']}: {len(regional)} bölge (aynı para birimi {same}, çevrilen {conv}, Play'de olmayan/atlanan {skip})")
        for rc in ("TR", "US", "DE", "GB", "IN", "BR", "SA"):
            if rc in regional:
                print(f"  {bp['basePlanId']} {rc}: {money(regional[rc]['price'])}")
    print("\n".join(summary))
    if not apply:
        print("KONTROL: hiçbir şey değiştirilmedi")
        return
    p.call("PATCH", f"{path}?updateMask=basePlans&regionsVersion.version={version}", sub)
    print("Kaydedildi")


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "oku"
    p = Play()
    if mode == "oku":
        oku(p)
    elif mode == "yukle":
        if len(sys.argv) < 3:
            sys.exit("kullanım: play_api.py yukle <aab> [kanal]")
        yukle(p, sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "alpha")
    elif mode == "grup-ekle":
        if len(sys.argv) < 3:
            sys.exit("kullanım: play_api.py grup-ekle <grup@googlegroups.com> [kanal]")
        grup_ekle(p, sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "alpha")
    elif mode == "ulke-ac":
        ulke_ac(p, sys.argv[2] if len(sys.argv) > 2 else "alpha")
    elif mode in ("fiyat-dunya-kontrol", "fiyat-dunya-uygula"):
        fiyat_dunya(p, "store/fiyat/play_premium.json", mode.endswith("uygula"))
    elif mode == "fiyat-uygula":
        fiyat_uygula(p)
        oku(p)
    else:
        sys.exit(f"bilinmeyen komut: {mode}")


if __name__ == "__main__":
    main()
