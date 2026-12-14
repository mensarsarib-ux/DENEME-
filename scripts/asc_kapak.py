#!/usr/bin/env python3
"""
App Store ürün sayfası ÜST KAPAK videosu (product page header, 21:9) — Asset Library üzerinden.

  python3 scripts/asc_kapak.py kontrol  -> yalnızca okur: Apple'ın kuralları, kütüphanedeki videolar, dillerdeki kapaklar
  python3 scripts/asc_kapak.py yukle    -> videoyu kütüphaneye yükler ve düzenlenebilir sürümün dillerine kapak olarak yerleştirir

Video: store/kapak-video/kapak-akis-3840x1646.mp4 (aynı klasörde SHA256 dosyası). Yazı içermez; tüm dillerde aynı dosya.
KAPAK_DILLER="tr,de-DE" verilirse yalnızca o diller işlenir.
"""
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402

VIDEO = asc.ROOT / "store" / "kapak-video" / "kapak-akis-3840x1646.mp4"
REF_NAME = "Kapak akis 3840x1646"
PTYPE = "PRODUCT_PAGE_HEADER_ASSET"
BUSY = {"AWAITING_UPLOAD", "UPLOAD_COMPLETE"}
DEAD = {"FAILED", "ARCHIVED", "REJECTED"}


def local_video():
    if not VIDEO.is_file():
        raise SystemExit(f"Video yok: {VIDEO}")
    data = VIDEO.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    sha_file = VIDEO.parent / "SHA256"
    if sha_file.is_file() and digest not in sha_file.read_text():
        raise SystemExit("Video dosyası SHA256 dosyasıyla uyuşmuyor; yüklenmedi.")
    return data, digest


def context(api):
    app = api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]
    version = asc.find_version(api, app["id"])
    if not version:
        raise SystemExit("Düzenlenebilir sürüm yok (Prepare for Submission).")
    lib = api.call("GET", f"/apps/{app['id']}/assetLibrary")["data"]
    locs = {x["attributes"]["locale"]: x for x in
            api.all(f"/appStoreVersions/{version['id']}/appStoreVersionLocalizations?limit=50")}
    only = [x.strip() for x in os.environ.get("KAPAK_DILLER", "").split(",") if x.strip()]
    if only:
        missing = [x for x in only if x not in locs]
        if missing:
            raise SystemExit(f"Sürümde olmayan dil: {missing}")
        locs = {k: v for k, v in locs.items() if k in only}
    print(f"Hedef sürüm: {version['attributes']['versionString']} · kütüphane: {lib['id']} · dil: {len(locs)}\n")
    return app, version, lib, locs


def ref_data(api):
    """PRODUCT_PAGE_HEADER_ASSET için Apple'ın kuralları: {grup: [spec, ...]}, video specleri."""
    r = api.call("GET", f"/appAssetLibraryRefData?filter[placementTypes]={PTYPE}")["data"]
    items = r if isinstance(r, list) else [r]
    groups, vspecs, policies, profiles = {}, {}, [], []
    for it in items:
        a = it.get("attributes", {})
        for pt in a.get("placementTypes") or []:
            if pt.get("placementTypeId") == PTYPE:
                print("  kabul edilen kategori:", pt.get("acceptsAssetCategories"))
                for m in pt.get("specMappings") or []:
                    groups.setdefault(m.get("placementGroupId"), []).extend(m.get("specs") or [])
        for s in a.get("videoSpecs") or []:
            vspecs[s["specId"]] = s
        for f in a.get("features") or []:
            for p in f.get("placementPolicies") or []:
                if p.get("placementType") == PTYPE:
                    policies.append((f.get("featureId"), p.get("groupLimits")))
        profiles += a.get("placementProfileGroups") or []
    return groups, vspecs, policies, profiles


def header_placements(api, loc_id):
    return api.all(f"/appStoreVersionLocalizations/{loc_id}/placements?filter[placementType]={PTYPE}&include=video,image&limit=50")


def describe(api, lib, locs):
    print("Apple'ın kapak kuralları:")
    groups, vspecs, policies, profiles = ref_data(api)
    for g, specs in groups.items():
        prof = next((p for p in profiles if p.get("placementProfileGroupId") == g), {})
        print(f"  grup {g} ({prof.get('platform')}/{prof.get('displayClassId')}): spec {specs}")
    for sid, s in vspecs.items():
        if any(sid in v for v in groups.values()):
            print(f"  video spec {sid} [{s.get('shortName')}]: {json.dumps(s.get('dimensions'))} oran {s.get('aspectRatio')} "
                  f"fps {s.get('frameRates')} süre {s.get('duration')} uzantı {s.get('fileExtensions')} "
                  f"en fazla {s.get('maxFileSize')} bayt ses zorunlu={s.get('audioRequired')}")
    for feat, lim in policies:
        print(f"  sınır [{feat}]: {lim}")
    vids = api.all(f"/appAssetLibraries/{lib['id']}/videos?limit=50")
    print(f"\nKütüphanedeki videolar: {len(vids)}")
    for v in vids:
        a = v["attributes"]
        print(f"  {v['id']} · {a.get('referenceName')} · {a.get('fileName')} · {a.get('fileSize')} bayt · {a.get('state')} · "
              f"spec {a.get('specId')} · {a.get('category')} {a.get('stateDetails') or ''}")
    print("\nDillerdeki kapaklar:")
    for loc, vl in sorted(locs.items()):
        ps = header_placements(api, vl["id"])
        if not ps:
            print(f"  {loc:8} kapak yok")
        for p in ps:
            a = p["attributes"]
            rel = p.get("relationships", {})
            vid = ((rel.get("video") or {}).get("data") or {}).get("id")
            img = ((rel.get("image") or {}).get("data") or {}).get("id")
            print(f"  {loc:8} {a.get('mediaType')} · grup {a.get('placementGroup')} · {a.get('state')} · video {vid} · görsel {img} "
                  f"{a.get('stateDetails') or ''}")
    return groups, vspecs, vids


def upload_video(api, lib, data):
    r = api.call("POST", "/appAssetLibraryVideos", {"data": {
        "type": "appAssetLibraryVideos",
        "attributes": {"category": "CREATIVE_ASSETS", "fileName": VIDEO.name, "fileSize": len(data), "referenceName": REF_NAME},
        "relationships": {"assetLibrary": {"data": {"type": "appAssetLibraries", "id": lib["id"]}}},
    }})["data"]
    vid = r["id"]
    ops = r["attributes"].get("uploadOperations") or []
    print(f"  kütüphane kaydı açıldı: {vid} · {len(ops)} parça")
    for op in ops:
        part = data[op["offset"]: op["offset"] + op["length"]]
        for attempt in range(4):
            req = urllib.request.Request(op["url"], data=part, method=op.get("method", "PUT"))
            for h in op.get("requestHeaders") or []:
                req.add_header(h["name"], h["value"])
            try:
                with urllib.request.urlopen(req, timeout=300) as resp:
                    resp.read()
                break
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                if attempt == 3:
                    raise asc.ApiError(f"video parçası yüklenemedi: {e}")
                time.sleep(5 * (attempt + 1))
    api.call("PATCH", f"/appAssetLibraryVideos/{vid}", {"data": {
        "type": "appAssetLibraryVideos", "id": vid, "attributes": {"uploaded": True}}})
    return vid


def wait_video(api, vid, limit_s=900):
    t0 = time.time()
    while True:
        a = api.call("GET", f"/appAssetLibraryVideos/{vid}")["data"]["attributes"]
        if a.get("state") not in BUSY:
            return a
        if time.time() - t0 > limit_s:
            return a
        time.sleep(10)


def main(mode):
    api = asc.Client()
    data, digest = local_video()
    print(f"Mod: {'KAPAK YÜKLE' if mode == 'yukle' else 'KAPAK KONTROL (yalnızca okur)'}")
    print(f"Video: {VIDEO.name} · {len(data)} bayt · sha256 {digest[:16]}…")
    app, version, lib, locs = context(api)
    groups, vspecs, vids = describe(api, lib, locs)
    if mode != "yukle":
        return
    print()
    mine = [v for v in vids if v["attributes"].get("referenceName") == REF_NAME
            and v["attributes"].get("fileSize") == len(data) and v["attributes"].get("state") not in DEAD]
    if mine:
        vid = mine[0]["id"]
        print(f"Video kütüphanede zaten var: {vid}")
    else:
        vid = upload_video(api, lib, data)
    a = wait_video(api, vid)
    print(f"Video durumu: {a.get('state')} · spec {a.get('specId')} {a.get('stateDetails') or ''}")
    if a.get("state") in DEAD or a.get("state") in BUSY:
        raise SystemExit("Video işlenemedi; hiçbir dile yerleştirilmedi.")
    spec = a.get("specId")
    fit = [g for g, specs in groups.items() if spec in specs]
    want = [x.strip() for x in os.environ.get("KAPAK_GRUP", "").split(",") if x.strip()] or fit
    if not want:
        raise SystemExit(f"Videonun spec'i ({spec}) hiçbir kapak grubuna uymuyor: {groups}")
    print(f"Yerleştirilecek grup(lar): {want}\n")
    errors, done, same = [], 0, 0
    for loc, vl in sorted(locs.items()):
        ps = header_placements(api, vl["id"])
        for g in want:
            cur = [p for p in ps if p["attributes"].get("placementGroup") == g]
            if any(((p.get("relationships", {}).get("video") or {}).get("data") or {}).get("id") == vid for p in cur):
                same += 1
                print(f"= {loc:8} {g}: zaten bu video")
                continue
            try:
                for p in cur:
                    api.call("DELETE", f"/appAssetLibraryPlacements/{p['id']}")
                api.call("POST", "/appAssetLibraryPlacements", {"data": {
                    "type": "appAssetLibraryPlacements",
                    "attributes": {"placementType": PTYPE, "placementGroup": g},
                    "relationships": {
                        "video": {"data": {"type": "appAssetLibraryVideos", "id": vid}},
                        "appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": vl["id"]}},
                    },
                }})
                done += 1
                print(f"✓ {loc:8} {g}: kapak yerleştirildi" + (f" (eski {len(cur)} kapak kaldırıldı)" if cur else ""))
            except asc.ApiError as e:
                errors.append(f"{loc} {g}: {e}")
                print(f"✗ {loc:8} {g}: {e}")
    print(f"\nÖzet: yerleştirildi {done} · zaten vardı {same} · hata {len(errors)}")
    if errors:
        sys.exit(1)


if __name__ == "__main__":
    m = sys.argv[1] if len(sys.argv) > 1 else "kontrol"
    if m not in ("kontrol", "yukle"):
        raise SystemExit("kullanım: asc_kapak.py kontrol|yukle")
    main(m)
