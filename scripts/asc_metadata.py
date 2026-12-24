#!/usr/bin/env python3
"""
App Store mağaza metinlerini (ad, alt başlık, anahtar kelimeler, tanıtım metni, açıklama, yenilikler)
store/metadata/*.json dosyalarından App Store Connect'e yükler.

  python3 scripts/asc_metadata.py kontrol   -> yalnızca okur; neyin ekleneceğini / değişeceğini listeler
  python3 scripts/asc_metadata.py yukle     -> değişiklikleri uygular

Kimlik bilgileri Codemagic'in App Store Connect entegrasyonundan gelir:
APP_STORE_CONNECT_ISSUER_ID, APP_STORE_CONNECT_KEY_IDENTIFIER, APP_STORE_CONNECT_PRIVATE_KEY.

Kurallar
- Metinler düzenlenebilir sürüme yazılır (Prepare for Submission vb.). Yoksa, yükleme modunda projedeki
  sürüm numarasıyla (MARKETING_VERSION) yeni sürüm açılır.
- Mevcut bir dilde yalnızca farklı olan alanlar güncellenir; destek ve gizlilik adresi doluysa değiştirilmez.
- Bir dilde hata olursa (ör. ad başka uygulamada kullanılıyor) diğer diller yüklenmeye devam eder;
  sonda hatalar listelenir ve iş akışı başarısız görünür.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
META_DIR = ROOT / "store" / "metadata"
BUNDLE_ID = os.environ.get("APP_BUNDLE_ID", "com.mensar.hesabim")
API = "https://api.appstoreconnect.apple.com/v1"
SITE = "https://hesabimmuhasebe.com"

# Destek ve gizlilik adresleri: Türkçe ve Almanca kendi sayfası, diğer diller İngilizce
SUPPORT_URL = {"tr": f"{SITE}/destek", "de-DE": f"{SITE}/de/hilfe"}
PRIVACY_URL = {"tr": f"{SITE}/gizlilik", "de-DE": f"{SITE}/de/datenschutz"}
DEFAULT_SUPPORT = f"{SITE}/en/support"
DEFAULT_PRIVACY = f"{SITE}/en/privacy"

LIMITS = {"name": 30, "subtitle": 30, "keywords": 100, "promotionalText": 170, "description": 4000, "whatsNew": 4000}
EDITABLE = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY"}


# ---------------------------------------------------------------- dosyalar

def marketing_version() -> str:
    pbx = (ROOT / "ios/App/App.xcodeproj/project.pbxproj").read_text(encoding="utf-8")
    found = sorted(set(re.findall(r"MARKETING_VERSION = ([0-9.]+);", pbx)))
    if len(found) != 1:
        raise SystemExit(f"MARKETING_VERSION tek değil: {found}")
    return found[0]


def load_locales() -> dict:
    out = {}
    for f in sorted(META_DIR.glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        loc = d["locale"]
        out[loc] = {
            "version": {
                "description": d["description"].strip(),
                "keywords": d["keywords"].strip(),
                "promotionalText": d.get("promo", "").strip(),
                "whatsNew": d.get("whats_new", "").strip(),
            },
            "info": {"name": d["name"].strip(), "subtitle": d["subtitle"].strip()},
        }
    problems = []
    for loc, d in out.items():
        for part in ("version", "info"):
            for k, v in d[part].items():
                if len(v) > LIMITS[k]:
                    problems.append(f"{loc} {k}: {len(v)} > {LIMITS[k]}")
        kw = [w.strip().lower() for w in d["version"]["keywords"].split(",")]
        if len(kw) != len(set(kw)):
            problems.append(f"{loc} keywords: tekrar eden sözcük")
    if problems:
        raise SystemExit("Sınır aşımı:\n  " + "\n  ".join(problems))
    return out


# ---------------------------------------------------------------- API

class Client:
    def __init__(self):
        issuer = os.environ.get("APP_STORE_CONNECT_ISSUER_ID")
        key_id = os.environ.get("APP_STORE_CONNECT_KEY_IDENTIFIER")
        key = os.environ.get("APP_STORE_CONNECT_PRIVATE_KEY")
        if not (issuer and key_id and key):
            raise SystemExit(
                "App Store Connect anahtarı bulunamadı (APP_STORE_CONNECT_ISSUER_ID / _KEY_IDENTIFIER / _PRIVATE_KEY). "
                "İş akışında 'integrations: app_store_connect' tanımlı olmalı."
            )
        import jwt  # PyJWT

        self._jwt = jwt
        self.issuer, self.key_id = issuer, key_id
        self.key, form = normalize_key(key)
        print(f"Anahtar okundu ({form})")
        self._token, self._exp = None, 0

    def token(self) -> str:
        now = int(time.time())
        if not self._token or now > self._exp - 60:
            self._exp = now + 15 * 60
            self._token = self._jwt.encode(
                {"iss": self.issuer, "iat": now, "exp": self._exp, "aud": "appstoreconnect-v1"},
                self.key,
                algorithm="ES256",
                headers={"kid": self.key_id, "typ": "JWT"},
            )
        return self._token

    def call(self, method: str, path: str, body=None):
        url = path if path.startswith("http") else API + path
        data = json.dumps(body).encode() if body is not None else None
        for attempt in range(4):
            req = urllib.request.Request(url, data=data, method=method)
            req.add_header("Authorization", "Bearer " + self.token())
            req.add_header("Content-Type", "application/json")
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    raw = r.read()
                    return json.loads(raw) if raw else {}
            except urllib.error.HTTPError as e:
                text = e.read().decode("utf-8", "replace")
                if e.code == 401 and attempt < 3:
                    # Apple bazen geçerli anahtarı bir kez reddeder: yeni anahtar üretip tekrar dene
                    self._token = None
                    time.sleep(3)
                    continue
                if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(3 * (attempt + 1))
                    continue
                try:
                    errs = json.loads(text).get("errors", [])
                    msg = "; ".join(f"{x.get('title')}: {x.get('detail')}" for x in errs) or text[:400]
                except ValueError:
                    msg = text[:400]
                raise ApiError(f"{method} {path.split('?')[0]} -> {e.code} {msg}") from None
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                # ağ kopması / zaman aşımı: bekleyip tekrar dene
                if attempt < 3:
                    time.sleep(5 * (attempt + 1))
                    continue
                raise ApiError(f"{method} {path.split('?')[0]} -> ağ hatası: {e}") from None
        raise ApiError(f"{method} {path} yanıt vermedi")

    def all(self, path: str) -> list:
        items, nxt = [], path
        while nxt:
            r = self.call("GET", nxt)
            items += r.get("data", [])
            nxt = r.get("links", {}).get("next")
        return items


def normalize_key(raw: str):
    """Özel anahtarı PEM'e çevirir. Codemagic anahtarı düz PEM, dosya yolu (@file:), başka değişken (@env:),
    base64 ya da satır sonları bozulmuş tek satır olarak verebilir. Anahtarın kendisi hiçbir zaman yazdırılmaz."""
    import base64

    v, form = raw.strip(), "düz metin"
    if v.startswith("@env:"):
        v, form = os.environ.get(v[5:], "").strip(), "başka değişken"
    if v.startswith("@file:"):
        v, form = Path(os.path.expanduser(v[6:])).read_text().strip(), "dosya"
    elif not v.startswith("-----") and os.path.isfile(os.path.expanduser(v)):
        v, form = Path(os.path.expanduser(v)).read_text().strip(), "dosya"
    v = v.replace("\\n", "\n")
    if "BEGIN" not in v:
        try:
            dec = base64.b64decode(v + "=" * (-len(v) % 4)).decode("utf-8")
            if "BEGIN" in dec:
                v, form = dec.strip(), form + ", base64"
        except Exception:
            pass
    # gövdeyi çıkarıp 64 karakterlik satırlarla yeniden kur (tek satıra dönmüş ya da boşluklu anahtarlar için)
    m = re.search(r"-----BEGIN ([A-Z ]+)-----(.*?)-----END \1-----", v, re.S)
    if m:
        label, body = m.group(1), re.sub(r"\s+", "", m.group(2))
    else:
        label, body, form = "PRIVATE KEY", re.sub(r"\s+", "", v), form + ", başlıksız"
    lines = "\n".join(body[i:i + 64] for i in range(0, len(body), 64))
    return f"-----BEGIN {label}-----\n{lines}\n-----END {label}-----\n", form


class ApiError(Exception):
    pass


def state_of(attrs: dict) -> str:
    return attrs.get("appVersionState") or attrs.get("appStoreState") or attrs.get("state") or ""


# ---------------------------------------------------------------- iş

def short(v, n=70) -> str:
    v = (v or "").replace("\n", " ⏎ ")
    return v if len(v) <= n else v[: n - 1] + "…"


def run(mode: str, api: Client):
    apply = mode == "yukle"
    want = load_locales()
    ver = marketing_version()
    errors, notes = [], []
    print(f"Mod: {'YÜKLE' if apply else 'KONTROL (yalnızca okur, hiçbir şey değişmez)'}")
    print(f"Dosyadaki dil sayısı: {len(want)} · Proje sürümü: {ver}\n")

    apps = api.call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"]
    if not apps:
        raise SystemExit(f"Uygulama bulunamadı: {BUNDLE_ID}")
    app = apps[0]
    app_id, primary = app["id"], app["attributes"].get("primaryLocale")
    print(f"Uygulama: {app['attributes'].get('name')} ({app_id}) · ana dil: {primary}")

    # --- sürüm
    versions = api.all(f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=50")
    for v in versions[:6]:
        print(f"  sürüm {v['attributes']['versionString']}: {state_of(v['attributes'])}")
    editable = [v for v in versions if state_of(v["attributes"]) in EDITABLE]
    version = editable[0] if editable else None
    if version and version["attributes"]["versionString"] != ver:
        notes.append(f"Düzenlenebilir sürüm {version['attributes']['versionString']}, projedeki sürüm {ver}; metinler {version['attributes']['versionString']} sürümüne yazılır.")
    if not version:
        if apply:
            r = api.call("POST", "/appStoreVersions", {"data": {
                "type": "appStoreVersions",
                "attributes": {"platform": "IOS", "versionString": ver},
                "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
            }})
            version = r["data"]
            print(f"  + {ver} sürümü açıldı (Prepare for Submission)")
        else:
            print(f"  ! Düzenlenebilir sürüm yok; yükleme modunda {ver} sürümü açılacak.")
    print()

    # --- sürüm metinleri (açıklama, anahtar kelime, tanıtım, yenilikler)
    # Kontrol modunda düzenlenebilir sürüm yoksa en son sürümle karşılaştırılır (yeni sürüm onun metinlerini devralır)
    read_version = version or (versions[0] if versions else None)
    have_v = {}
    if read_version:
        for x in api.all(f"/appStoreVersions/{read_version['id']}/appStoreVersionLocalizations?limit=50"):
            have_v[x["attributes"]["locale"]] = x
    # --- uygulama bilgisi (ad, alt başlık)
    infos = api.all(f"/apps/{app_id}/appInfos")
    info = next((i for i in infos if state_of(i["attributes"]) in EDITABLE), None)
    read_info = info or (infos[0] if infos and not apply else None)
    have_i = {}
    if read_info:
        for x in api.all(f"/appInfos/{read_info['id']}/appInfoLocalizations?limit=50"):
            have_i[x["attributes"]["locale"]] = x
    if not info:
        notes.append("Düzenlenebilir uygulama bilgisi (ad/alt başlık) yok" + ("; ad ve alt başlık YÜKLENEMEDİ." if apply else "; sürüm açılınca oluşur, karşılaştırma yayındaki bilgiyle yapıldı."))

    counts = {"yeni": 0, "güncel": 0, "değişen": 0}
    for loc, d in want.items():
        tag = []
        # sürüm metinleri
        cur = have_v.get(loc)
        vattrs = dict(d["version"])
        if cur is None:
            vattrs["supportUrl"] = SUPPORT_URL.get(loc, DEFAULT_SUPPORT)
            vattrs["marketingUrl"] = SITE
            diff = {k: (None, v) for k, v in vattrs.items() if v}
        else:
            a = cur["attributes"]
            diff = {k: (a.get(k), v) for k, v in vattrs.items() if v and (a.get(k) or "").strip() != v}
            if not a.get("supportUrl"):
                diff["supportUrl"] = (None, SUPPORT_URL.get(loc, DEFAULT_SUPPORT))
            # Pazarlama (site) adresi boşsa eklenir; doluysa değiştirilmez
            if not a.get("marketingUrl"):
                diff["marketingUrl"] = (None, SITE)
        # ad ve alt başlık
        curi = have_i.get(loc)
        iattrs = dict(d["info"])
        if curi is None:
            iattrs["privacyPolicyUrl"] = PRIVACY_URL.get(loc, DEFAULT_PRIVACY)
            idiff = {k: (None, v) for k, v in iattrs.items() if v}
        else:
            a = curi["attributes"]
            idiff = {k: (a.get(k), v) for k, v in iattrs.items() if v and (a.get(k) or "").strip() != v}
            if not a.get("privacyPolicyUrl"):
                idiff["privacyPolicyUrl"] = (None, PRIVACY_URL.get(loc, DEFAULT_PRIVACY))

        new = cur is None and curi is None
        if not diff and not idiff:
            counts["güncel"] += 1
            print(f"= {loc:8} güncel")
            continue
        counts["yeni" if new else "değişen"] += 1
        print(f"{'+' if new else '~'} {loc:8} {'YENİ DİL' if new else 'değişecek: ' + ', '.join(list(idiff) + list(diff))}")
        for k, (old, nv) in list(idiff.items()) + list(diff.items()):
            if new:
                print(f"      {k:16} {short(nv)}")
            else:
                print(f"      {k:16} {short(old, 40)}  →  {short(nv, 60)}")

        if not apply:
            continue
        # uygulama bilgisi önce: ad başka uygulamada kullanılıyorsa burada hata verir
        try:
            if info and idiff:
                body_attrs = {k: v for k, (_, v) in idiff.items()}
                if curi is None:
                    api.call("POST", "/appInfoLocalizations", {"data": {
                        "type": "appInfoLocalizations",
                        "attributes": {"locale": loc, **body_attrs},
                        "relationships": {"appInfo": {"data": {"type": "appInfos", "id": info["id"]}}},
                    }})
                else:
                    api.call("PATCH", f"/appInfoLocalizations/{curi['id']}", {"data": {
                        "type": "appInfoLocalizations", "id": curi["id"], "attributes": body_attrs}})
                tag.append("ad/alt başlık")
        except ApiError as e:
            errors.append(f"{loc} ad/alt başlık: {e}")
        try:
            if version and diff:
                body_attrs = {k: v for k, (_, v) in diff.items()}
                if cur is None:
                    # Apple, dile ad eklenince sürümde o dilin boş sayfasını kendisi açar; varsa onu güncelle
                    for x in api.all(f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations?limit=50"):
                        if x["attributes"]["locale"] == loc:
                            cur = x
                if cur is None:
                    api.call("POST", "/appStoreVersionLocalizations", {"data": {
                        "type": "appStoreVersionLocalizations",
                        "attributes": {"locale": loc, **body_attrs},
                        "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": version["id"]}}},
                    }})
                else:
                    api.call("PATCH", f"/appStoreVersionLocalizations/{cur['id']}", {"data": {
                        "type": "appStoreVersionLocalizations", "id": cur["id"], "attributes": body_attrs}})
                tag.append("metinler")
        except ApiError as e:
            errors.append(f"{loc} metinler: {e}")
        if tag:
            print(f"      ✓ yüklendi: {', '.join(tag)}")

    extra = sorted(set(have_v) - set(want))
    print(f"\nÖzet: yeni dil {counts['yeni']} · değişen {counts['değişen']} · zaten güncel {counts['güncel']}")
    if extra:
        print(f"Mağazada olup dosyalarda olmayan diller (dokunulmadı): {', '.join(extra)}")
    for n in notes:
        print("Not:", n)
    if errors:
        print("\nHATALAR:")
        for e in errors:
            print("  -", e)
        sys.exit(1)


# ---------------------------------------------------------------- ekran görüntüleri
#
#   python3 scripts/asc_metadata.py gorsel-kontrol  -> yalnızca okur; her dilde ne yükleneceğini / silineceğini listeler
#   python3 scripts/asc_metadata.py gorsel-yukle    -> store/app-store-17/<dil>/*.png dosyalarını yükler
#
# - Klasör adı App Store dil koduyla aynıdır (en-US, de-DE, ar-SA ...). Klasörü olmayan dile dokunulmaz.
# - Türkçe (tr) varsayılan olarak atlanır; GORSEL_DILLER="tr,de-DE" gibi bir liste verilirse yalnızca onlar işlenir.
# - Bir dilde mağazadaki görseller dosyalarla birebir aynıysa (sayı + sıra + MD5) hiçbir şey yapılmaz.
#   Farklıysa o dilin bu ekran türündeki eski görselleri silinir, yenileri sırayla yüklenir.
# - Yüklemeden önce her dosya denetlenir: PNG, tam boyut, saydamlık yok. Bir dil hatalıysa o dil atlanır.

SHOTS_DIR = ROOT / "store" / "app-store-17"
SHOT_SIZE = (1320, 2868)
# 1320×2868 (6.9") görselleri API'de APP_IPHONE_67 türüne yüklenir (API'de ayrı 6.9" türü yok)
SHOT_TYPE = os.environ.get("GORSEL_TURU", "APP_IPHONE_67")
SHOT_SKIP_DEFAULT = {"tr"}


def png_info(path: Path):
    """(genişlik, yükseklik, saydamlık var mı) — PIL gerektirmez."""
    with open(path, "rb") as f:
        head = f.read(33)
    if head[:8] != b"\x89PNG\r\n\x1a\n" or head[12:16] != b"IHDR":
        raise ValueError("PNG değil")
    w, h = int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")
    color_type = head[25]
    alpha = color_type in (4, 6)
    if not alpha:
        # tRNS parçası da saydamlık demektir
        alpha = b"tRNS" in path.read_bytes()[:200000]
    return w, h, alpha


def md5_of(path: Path) -> str:
    import hashlib

    return hashlib.md5(path.read_bytes()).hexdigest()


def local_shots(want_locales) -> tuple:
    """{dil: [Path, ...]} ve sorun listesi."""
    only = [x.strip() for x in os.environ.get("GORSEL_DILLER", "").split(",") if x.strip()]
    out, problems, skipped = {}, [], []
    for loc in sorted(want_locales):
        if only and loc not in only:
            continue
        if not only and loc in SHOT_SKIP_DEFAULT:
            skipped.append(loc)
            continue
        d = SHOTS_DIR / loc
        if not d.is_dir():
            skipped.append(loc + " (klasör yok)")
            continue
        files = sorted(d.glob("*.png"))
        bad = []
        if len(files) != 10:
            bad.append(f"{len(files)} dosya (10 olmalı)")
        for i, p in enumerate(files, 1):
            if not p.name.startswith(f"{i:02d}"):
                bad.append(f"sıra bozuk: {p.name}")
            try:
                w, h, alpha = png_info(p)
                if (w, h) != SHOT_SIZE:
                    bad.append(f"{p.name} {w}×{h}")
                if alpha:
                    bad.append(f"{p.name} saydamlık içeriyor")
            except ValueError as e:
                bad.append(f"{p.name} {e}")
        if bad:
            problems.append(f"{loc}: " + "; ".join(bad))
        else:
            out[loc] = files
    for loc in only:
        if loc not in want_locales:
            problems.append(f"{loc}: store/metadata içinde böyle bir dil yok")
    return out, problems, skipped


def find_version(api, app_id):
    versions = api.all(f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=50")
    for v in versions[:4]:
        print(f"  sürüm {v['attributes']['versionString']}: {state_of(v['attributes'])}")
    editable = [v for v in versions if state_of(v["attributes"]) in EDITABLE]
    return editable[0] if editable else None


def upload_one(api, set_id: str, path: Path) -> str:
    data = path.read_bytes()
    r = api.call("POST", "/appScreenshots", {"data": {
        "type": "appScreenshots",
        "attributes": {"fileName": path.name, "fileSize": len(data)},
        "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}},
    }})["data"]
    sid = r["id"]
    for op in r["attributes"].get("uploadOperations") or []:
        part = data[op["offset"]: op["offset"] + op["length"]]
        req = urllib.request.Request(op["url"], data=part, method=op.get("method", "PUT"))
        for hdr in op.get("requestHeaders") or []:
            req.add_header(hdr["name"], hdr["value"])
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    resp.read()
                break
            except (urllib.error.URLError, TimeoutError):
                if attempt == 3:
                    raise ApiError(f"{path.name}: parça yüklenemedi")
                time.sleep(3 * (attempt + 1))
    api.call("PATCH", f"/appScreenshots/{sid}", {"data": {
        "type": "appScreenshots", "id": sid,
        "attributes": {"uploaded": True, "sourceFileChecksum": md5_of(path)},
    }})
    return sid


def wait_processed(api, ids: list, limit_s: int = 300) -> list:
    """Apple'ın işlemesini bekler; başarısız olanları döndürür."""
    pending, failed, t0 = set(ids), [], time.time()
    while pending and time.time() - t0 < limit_s:
        for sid in list(pending):
            st = (api.call("GET", f"/appScreenshots/{sid}")["data"]["attributes"].get("assetDeliveryState") or {})
            state = st.get("state")
            if state == "COMPLETE":
                pending.discard(sid)
            elif state == "FAILED":
                pending.discard(sid)
                errs = "; ".join(e.get("description") or e.get("code", "") for e in st.get("errors") or [])
                failed.append(f"{sid}: {errs or 'FAILED'}")
        if pending:
            time.sleep(5)
    failed += [f"{sid}: işlem {limit_s} sn içinde bitmedi" for sid in pending]
    return failed


def run_shots(mode: str, api):
    apply = mode == "gorsel-yukle"
    want = load_locales()
    shots, problems, skipped = local_shots(want)
    print(f"Mod: {'GÖRSEL YÜKLE' if apply else 'GÖRSEL KONTROL (yalnızca okur, hiçbir şey değişmez)'}")
    print(f"Ekran türü: {SHOT_TYPE} · beklenen boyut {SHOT_SIZE[0]}×{SHOT_SIZE[1]}")
    print(f"Yüklenmeye hazır dil: {len(shots)} · atlanan: {', '.join(skipped) or '-'}")
    for p in problems:
        print("  ! dosya sorunu:", p)
    print()

    apps = api.call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"]
    if not apps:
        raise SystemExit(f"Uygulama bulunamadı: {BUNDLE_ID}")
    app_id = apps[0]["id"]
    version = find_version(api, app_id)
    if not version:
        raise SystemExit("Düzenlenebilir sürüm yok (Prepare for Submission). Görseller yalnızca açık sürüme yüklenir.")
    print(f"Hedef sürüm: {version['attributes']['versionString']} ({state_of(version['attributes'])})\n")

    locs = {x["attributes"]["locale"]: x for x in
            api.all(f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations?limit=50")}
    errors = list(problems)
    counts = {"güncel": 0, "yüklenecek": 0, "yüklendi": 0}

    for loc, files in shots.items():
        vl = locs.get(loc)
        if not vl:
            errors.append(f"{loc}: sürümde bu dilin sayfası yok (önce metinleri yükleyin)")
            print(f"! {loc:8} sürümde dil sayfası yok")
            continue
        sets = api.all(f"/appStoreVersionLocalizations/{vl['id']}/appScreenshotSets?limit=50")
        kinds = {s["attributes"]["screenshotDisplayType"]: s for s in sets}
        cur_set = kinds.get(SHOT_TYPE)
        have = api.all(f"/appScreenshotSets/{cur_set['id']}/appScreenshots?limit=50") if cur_set else []
        # Apple'ın işlemeyi bitirmediği / başaramadığı görsel "güncel" sayılmaz
        have_sums = [(h["attributes"].get("sourceFileChecksum") or "")
                     if ((h["attributes"].get("assetDeliveryState") or {}).get("state") in (None, "COMPLETE")) else "!"
                     for h in have]
        want_sums = [md5_of(p) for p in files]
        others = ", ".join(k for k in kinds if k != SHOT_TYPE)
        if have_sums == want_sums:
            counts["güncel"] += 1
            print(f"= {loc:8} güncel ({len(have)} görsel)")
            continue
        counts["yüklenecek"] += 1
        print(f"~ {loc:8} mağazada {len(have)} görsel → {len(files)} yeni görsel"
              + (f" · diğer türler (dokunulmaz): {others}" if others else ""))
        if not apply:
            continue
        try:
            if not cur_set:
                cur_set = api.call("POST", "/appScreenshotSets", {"data": {
                    "type": "appScreenshotSets",
                    "attributes": {"screenshotDisplayType": SHOT_TYPE},
                    "relationships": {"appStoreVersionLocalization": {
                        "data": {"type": "appStoreVersionLocalizations", "id": vl["id"]}}},
                }})["data"]
            for h in have:
                api.call("DELETE", f"/appScreenshots/{h['id']}")
            new_ids = [upload_one(api, cur_set["id"], p) for p in files]
            api.call("PATCH", f"/appScreenshotSets/{cur_set['id']}/relationships/appScreenshots", {
                "data": [{"type": "appScreenshots", "id": i} for i in new_ids]})
            failed = wait_processed(api, new_ids)
            if failed:
                errors.append(f"{loc}: Apple işleyemedi: " + " | ".join(failed))
                print(f"      ✗ {len(failed)} görsel işlenemedi")
            else:
                counts["yüklendi"] += 1
                print(f"      ✓ {len(new_ids)} görsel yüklendi ve işlendi")
        except ApiError as e:
            errors.append(f"{loc}: {e}")
            print(f"      ✗ {e}")

    print(f"\nÖzet: güncel {counts['güncel']} · değişecek {counts['yüklenecek']}"
          + (f" · yüklendi {counts['yüklendi']}" if apply else ""))
    if errors:
        print("\nHATALAR / SORUNLAR:")
        for e in errors:
            print("  -", e)
        sys.exit(1)


def run_old_delete(api):
    """Belirtilen dillerde eski ekran türündeki görsel setini siler (yeni 6.9" set küçültülerek kullanılsın diye).
    ESKI_SIL_DILLER zorunludur (ör. "de-DE,en-US"); yalnızca açıkça yazılan diller işlenir. ESKI_TUR varsayılan APP_IPHONE_61."""
    kind = os.environ.get("ESKI_TUR", "APP_IPHONE_61")
    targets = [x.strip() for x in os.environ.get("ESKI_SIL_DILLER", "").split(",") if x.strip()]
    if not targets:
        raise SystemExit("ESKI_SIL_DILLER verilmedi; hiçbir şey silinmedi.")
    if kind == SHOT_TYPE:
        raise SystemExit(f"{kind} yeni görsellerin türü; silinmez.")
    apps = api.call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"]
    version = find_version(api, apps[0]["id"])
    if not version:
        raise SystemExit("Düzenlenebilir sürüm yok.")
    print(f"Hedef sürüm: {version['attributes']['versionString']} · silinecek tür: {kind}\n")
    locs = {x["attributes"]["locale"]: x for x in
            api.all(f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations?limit=50")}
    errors = []
    for loc in targets:
        vl = locs.get(loc)
        if not vl:
            errors.append(f"{loc}: sürümde dil sayfası yok")
            continue
        sets = {s["attributes"]["screenshotDisplayType"]: s for s in
                api.all(f"/appStoreVersionLocalizations/{vl['id']}/appScreenshotSets?limit=50")}
        big = sets.get(SHOT_TYPE)
        big_n = len(api.all(f"/appScreenshotSets/{big['id']}/appScreenshots?limit=50")) if big else 0
        if big_n < 1:
            errors.append(f"{loc}: {SHOT_TYPE} seti boş; eski set silinmedi")
            continue
        old = sets.get(kind)
        if not old:
            print(f"= {loc:8} {kind} seti zaten yok")
            continue
        n = len(api.all(f"/appScreenshotSets/{old['id']}/appScreenshots?limit=50"))
        try:
            api.call("DELETE", f"/appScreenshotSets/{old['id']}")
            print(f"✓ {loc:8} {kind} seti silindi ({n} görsel) · yerine {big_n} yeni görsel küçültülerek kullanılacak")
        except ApiError as e:
            errors.append(f"{loc}: {e}")
    if errors:
        print("\nHATALAR:")
        for e in errors:
            print("  -", e)
        sys.exit(1)


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "kontrol"
    if mode == "gorsel-eski-sil":
        run_old_delete(Client())
        sys.exit(0)
    modes = ("kontrol", "yukle", "gorsel-kontrol", "gorsel-yukle", "gorsel-eski-sil")
    if mode not in modes:
        raise SystemExit("kullanım: asc_metadata.py " + "|".join(modes))
    if os.environ.get("ASC_OFFLINE") and mode in ("kontrol", "gorsel-kontrol"):
        # Yerel deneme: yalnızca dosyaları ve sınırları denetler
        w = load_locales()
        print(f"Dosyalar geçerli: {len(w)} dil · sürüm {marketing_version()}")
        if mode == "gorsel-kontrol":
            s, probs, skipped = local_shots(w)
            print(f"Görseli hazır dil: {len(s)} ({', '.join(s)}) · atlanan: {', '.join(skipped) or '-'}")
            for p in probs:
                print("  ! ", p)
            sys.exit(1 if probs else 0)
        sys.exit(0)
    if mode.startswith("gorsel"):
        run_shots(mode, Client())
    else:
        run(mode, Client())
