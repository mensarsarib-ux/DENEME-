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
                if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(3 * (attempt + 1))
                    continue
                try:
                    errs = json.loads(text).get("errors", [])
                    msg = "; ".join(f"{x.get('title')}: {x.get('detail')}" for x in errs) or text[:400]
                except ValueError:
                    msg = text[:400]
                raise ApiError(f"{method} {path.split('?')[0]} -> {e.code} {msg}") from None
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
            diff = {k: (None, v) for k, v in vattrs.items() if v}
        else:
            a = cur["attributes"]
            diff = {k: (a.get(k), v) for k, v in vattrs.items() if v and (a.get(k) or "").strip() != v}
            if not a.get("supportUrl"):
                diff["supportUrl"] = (None, SUPPORT_URL.get(loc, DEFAULT_SUPPORT))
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


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "kontrol"
    if mode not in ("kontrol", "yukle"):
        raise SystemExit("kullanım: asc_metadata.py kontrol|yukle")
    if mode == "kontrol" and os.environ.get("ASC_OFFLINE"):
        # Yerel deneme: yalnızca dosyaları ve sınırları denetler
        w = load_locales()
        print(f"Dosyalar geçerli: {len(w)} dil · sürüm {marketing_version()}")
        sys.exit(0)
    run(mode, Client())
