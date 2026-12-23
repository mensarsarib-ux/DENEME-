#!/usr/bin/env python3
"""1.16'yı App Store incelemesine gönderme.

  python3 scripts/asc_inceleme.py kontrol  -> yalnızca okur: derleme bağlı mı, sürüm durumu, açık inceleme gönderimi
  python3 scripts/asc_inceleme.py geri-cek -> incelemedeki gönderimi geri çeker
  python3 scripts/asc_inceleme.py gonder   -> derleme bağlı değilse uygun TestFlight derlemesini bağlar, incelemeye gönderir

Kurallar: yalnızca düzenlenebilir sürüm (Prepare for Submission) gönderilir; derleme sürümün numarasıyla eşleşmeli
ve işlenmiş (VALID) olmalı. Açık bir inceleme gönderimi varsa yenisi açılmaz."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402


def main(mode):
    api = asc.Client()
    app = api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]
    if mode == "geri-cek":
        # İncelemedeki sürüm "düzenlenebilir" sayılmaz; doğrudan açık gönderimlere bakılır
        subs = api.all(f"/reviewSubmissions?filter[app]={app['id']}&filter[platform]=IOS&limit=20")
        waiting = [s for s in subs if s["attributes"].get("state") in ("WAITING_FOR_REVIEW", "IN_REVIEW", "READY_FOR_REVIEW", "UNRESOLVED_ISSUES")]
        if not waiting:
            print("Geri çekilecek açık inceleme gönderimi yok.")
            return
        for s in waiting:
            print(f"Açık gönderim: {s['id']} · {s['attributes'].get('state')}")
            r = api.call("PATCH", f"/reviewSubmissions/{s['id']}", {"data": {"type": "reviewSubmissions", "id": s["id"], "attributes": {"canceled": True}}})
            print(f"✓ Geri çekme istendi: {s['id']} · durum {r['data']['attributes'].get('state')}")
        return
    version = asc.find_version(api, app["id"])
    new_vs = os.environ.get("YENI_SURUM", "").strip()
    if not version and new_vs and mode in ("gonder", "surum-ac"):
        # Yayındaki sürümden sonra yeni sürüm sayfası açılır (Apple açıklamaları ve görselleri önceki sürümden kopyalar)
        print(f"Düzenlenebilir sürüm yok: {new_vs} açılıyor")
        api.call("POST", "/appStoreVersions", {"data": {
            "type": "appStoreVersions",
            "attributes": {"platform": "IOS", "versionString": new_vs},
            "relationships": {"app": {"data": {"type": "apps", "id": app["id"]}}},
        }})
        version = asc.find_version(api, app["id"])
    if not version:
        raise SystemExit("Düzenlenebilir sürüm yok.")
    if new_vs and version["attributes"]["versionString"] != new_vs:
        raise SystemExit(f"Açık sürüm {version['attributes']['versionString']}, istenen {new_vs}: elle kontrol edin.")
    if mode == "surum-ac":
        print(f"✓ Düzenlenebilir sürüm hazır: {version['attributes']['versionString']}")
        return
    vs = version["attributes"]["versionString"]
    print(f"Sürüm: {vs} ({asc.state_of(version['attributes'])}) · sürüm notu: ", end="")
    build = api.call("GET", f"/appStoreVersions/{version['id']}/build")["data"]
    if build:
        b = build["attributes"]
        print(f"\nBağlı derleme: {b.get('version')} · {b.get('processingState')} · süresi dolmuş={b.get('expired')}")
    else:
        print("\nBağlı derleme yok")
    builds = api.all(f"/builds?filter[app]={app['id']}&filter[preReleaseVersion.version]={vs}&filter[preReleaseVersion.platform]=IOS&sort=-uploadedDate&limit=10")
    for x in builds:
        a = x["attributes"]
        print(f"  TestFlight derlemesi {vs} ({a.get('version')}): {a.get('processingState')} · {a.get('uploadedDate')} · süresi dolmuş={a.get('expired')}")
    subs = api.all(f"/reviewSubmissions?filter[app]={app['id']}&filter[platform]=IOS&limit=20")
    open_subs = [s for s in subs if s["attributes"].get("state") in ("READY_FOR_REVIEW", "WAITING_FOR_REVIEW", "IN_REVIEW", "UNRESOLVED_ISSUES")]
    for s in subs[:5]:
        print(f"  inceleme gönderimi {s['id']}: {s['attributes'].get('state')} · {s['attributes'].get('submittedDate')}")
    detail = api.call("GET", f"/appStoreVersions/{version['id']}/appStoreReviewDetail").get("data")
    if detail:
        d = detail["attributes"]
        print(f"İnceleme bilgisi: iletişim {'var' if d.get('contactEmail') else 'YOK'} · demo hesap gerekli={d.get('demoAccountRequired')} · "
              f"demo kullanıcı {'var' if d.get('demoAccountName') else 'yok'} · not {'var' if d.get('notes') else 'yok'}")
        # INCELEME_NOTU verildiyse inceleme ekibine not olarak eklenir (mevcut notun sonuna; zaten varsa yazılmaz)
        extra = os.environ.get("INCELEME_NOTU", "").strip()
        if mode == "gonder" and extra and extra not in (d.get("notes") or ""):
            notes = ((d.get("notes") or "").rstrip() + "\n\n" + extra).strip()
            if len(notes) > 4000:
                raise SystemExit("İnceleme notu 4000 karakteri aşıyor; gönderilmedi.")
            api.call("PATCH", f"/appStoreReviewDetails/{detail['id']}", {"data": {"type": "appStoreReviewDetails", "id": detail["id"], "attributes": {"notes": notes}}})
            print("✓ İnceleme notu eklendi")
    else:
        print("İnceleme bilgisi: YOK")
    if mode == "geri-cek":
        waiting = [s for s in open_subs if s["attributes"].get("state") in ("WAITING_FOR_REVIEW", "IN_REVIEW", "READY_FOR_REVIEW", "UNRESOLVED_ISSUES")]
        if not waiting:
            print("Geri çekilecek açık inceleme gönderimi yok.")
            return
        for s in waiting:
            r = api.call("PATCH", f"/reviewSubmissions/{s['id']}", {"data": {"type": "reviewSubmissions", "id": s["id"], "attributes": {"canceled": True}}})
            print(f"✓ Geri çekildi: {s['id']} · durum {r['data']['attributes'].get('state')}")
        return
    if mode != "gonder":
        return
    if any(s["attributes"].get("state") in ("WAITING_FOR_REVIEW", "IN_REVIEW") for s in open_subs):
        raise SystemExit("Zaten incelemede; yeni gönderim yapılmadı.")
    # En yeni derleme kullanılır; Apple henüz işliyorsa (PROCESSING) en fazla 40 dk beklenir
    import time
    t0 = time.time()
    want = os.environ.get("DERLEME", "").strip()
    # DERLEME verildiyse o numaralı derleme Apple'da görünüp işlenene kadar beklenir (en fazla 60 dk)
    while want and not any(x["attributes"].get("version") == want for x in builds) and time.time() - t0 < 3600:
        print(f"  {want} henüz görünmüyor, bekleniyor…")
        time.sleep(60)
        builds = api.all(f"/builds?filter[app]={app['id']}&filter[preReleaseVersion.version]={vs}&filter[preReleaseVersion.platform]=IOS&sort=-uploadedDate&limit=10")
    if want:
        builds = [x for x in builds if x["attributes"].get("version") == want]
        if not builds:
            raise SystemExit(f"{want} numaralı derleme bulunamadı; gönderilmedi.")
    while builds and builds[0]["attributes"].get("processingState") == "PROCESSING" and time.time() - t0 < 4800:
        print(f"  {builds[0]['attributes'].get('version')} işleniyor, bekleniyor…")
        time.sleep(60)
        builds = api.all(f"/builds?filter[app]={app['id']}&filter[preReleaseVersion.version]={vs}&filter[preReleaseVersion.platform]=IOS&sort=-uploadedDate&limit=10")
    if not builds or builds[0]["attributes"].get("processingState") != "VALID" or builds[0]["attributes"].get("expired"):
        raise SystemExit("En yeni derleme kullanılabilir değil (" + (builds[0]["attributes"].get("processingState") if builds else "yok") + "); gönderilmedi.")
    newest = builds[0]
    if not build or build["id"] != newest["id"]:
        api.call("PATCH", f"/appStoreVersions/{version['id']}/relationships/build", {"data": {"type": "builds", "id": newest["id"]}})
        print(f"✓ Derleme bağlandı: {newest['attributes'].get('version')}" + (f" (önceki {build['attributes'].get('version')})" if build else ""))
    else:
        print(f"= Bağlı derleme zaten en yenisi: {newest['attributes'].get('version')}")
    sub = next((s for s in open_subs if s["attributes"].get("state") in ("READY_FOR_REVIEW", "UNRESOLVED_ISSUES")), None)
    if not sub:
        sub = api.call("POST", "/reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
                       "relationships": {"app": {"data": {"type": "apps", "id": app["id"]}}}}})["data"]
        print(f"✓ İnceleme gönderimi açıldı: {sub['id']}")
    items = api.all(f"/reviewSubmissions/{sub['id']}/items?limit=20")
    if not any(((i.get("relationships", {}).get("appStoreVersion") or {}).get("data") or {}).get("id") == version["id"] for i in items):
        api.call("POST", "/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub["id"]}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version["id"]}}}}})
        print(f"✓ {vs} gönderime eklendi")
    r = api.call("PATCH", f"/reviewSubmissions/{sub['id']}", {"data": {"type": "reviewSubmissions", "id": sub["id"], "attributes": {"submitted": True}}})
    print(f"✓ İncelemeye gönderildi: durum {r['data']['attributes'].get('state')}")


if __name__ == "__main__":
    m = sys.argv[1] if len(sys.argv) > 1 else "kontrol"
    if m not in ("kontrol", "gonder", "geri-cek", "surum-ac"):
        raise SystemExit("kullanım: asc_inceleme.py kontrol|surum-ac|gonder|geri-cek")
    main(m)
