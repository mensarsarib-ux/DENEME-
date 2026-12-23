#!/usr/bin/env python3
"""App Store incelemesi: durum, gönderme, geri çekme.

  python3 scripts/asc_inceleme.py kontrol  -> yalnızca okur: sürümler, bağlı derleme, inceleme gönderimleri
  python3 scripts/asc_inceleme.py geri-cek -> incelemedeki gönderimi geri çeker
  python3 scripts/asc_inceleme.py surum-ac -> gönderilecek sürüm sayfasını hazırlar (YENI_SURUM)
  python3 scripts/asc_inceleme.py gonder   -> derlemeyi bağlar, incelemeye gönderir

Ortam değişkenleri (hepsi isteğe bağlı):
  YENI_SURUM     Gönderilecek sürüm numarası. Düzenlenebilir sürüm yoksa açılır; daha küçük numarayla bekleyen
                 (ör. incelemeden geri çekilmiş) bir sürüm varsa numarası buna çevrilir.
  DERLEME        Bağlanacak derleme numarası. geri-cek modunda YENI_SURUM ile birlikte verilirse, bu derleme
                 Apple'da işlenmiş (VALID) olmadan sıradaki sürüm geri çekilmez.
  INCELEME_NOTU  İnceleme ekibine not; mevcut notun sonuna eklenir.

Kurallar: yalnızca düzenlenebilir sürüm gönderilir; derleme sürümün numarasıyla eşleşmeli ve işlenmiş (VALID)
olmalı. Açık bir inceleme gönderimi varsa yenisi açılmaz."""
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402

# İnceleme gönderimi durumları
OPEN = ("READY_FOR_REVIEW", "WAITING_FOR_REVIEW", "IN_REVIEW", "UNRESOLVED_ISSUES")
IN_REVIEW = ("WAITING_FOR_REVIEW", "IN_REVIEW")
# Sürüm durumları: onaylanmış ve yayın bekleyen sürüm varken yenisi açılamaz; yayındaki ve eski sürümler engel değildir
APPROVED = ("PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE")
SETTLED = {"READY_FOR_DISTRIBUTION", "READY_FOR_SALE", "REPLACED_WITH_NEW_VERSION", "REMOVED_FROM_SALE",
           "DEVELOPER_REMOVED_FROM_SALE", "NOT_APPLICABLE"}


def state(item) -> str:
    return item["attributes"].get("state") or ""


def versions_of(api, app_id) -> list:
    versions = api.all(f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=50")
    # Yeniden eskiye (Apple çoğunlukla bu sırayla verir; tarih yoksa gelen sıra korunur)
    versions.sort(key=lambda v: v["attributes"].get("createdDate") or "", reverse=True)
    for v in versions[:4]:
        print(f"  sürüm {v['attributes']['versionString']}: {asc.state_of(v['attributes'])}")
    return versions


def submissions_of(api, app_id) -> list:
    return api.all(f"/reviewSubmissions?filter[app]={app_id}&filter[platform]=IOS&limit=20")


def builds_of(api, app_id, vs) -> list:
    return api.all(f"/builds?filter[app]={app_id}&filter[preReleaseVersion.version]={vs}"
                   "&filter[preReleaseVersion.platform]=IOS&sort=-uploadedDate&limit=10")


def version_key(vs: str) -> tuple:
    return tuple(int(p) for p in vs.split("."))


def wait_build(api, app_id, vs, want, limit_s=4800):
    """`vs (want)` derlemesi Apple'da görünüp işlenene (VALID) kadar bekler. Kullanılamıyorsa hiçbir şey değiştirmeden durur."""
    t0 = time.time()
    while True:
        found = [x for x in builds_of(api, app_id, vs) if x["attributes"].get("version") == want]
        a = found[0]["attributes"] if found else {}
        if a.get("processingState") == "VALID" and not a.get("expired"):
            return found[0]
        still_coming = not found or a.get("processingState") == "PROCESSING"
        if not still_coming or time.time() - t0 > limit_s:
            why = "süresi dolmuş" if a.get("expired") else a.get("processingState") or "Apple'da görünmüyor"
            raise SystemExit(f"{vs} ({want}) kullanılabilir değil ({why}); işlem yapılmadı.")
        print(f"  {vs} ({want}) {'işleniyor' if found else 'henüz görünmüyor'}, bekleniyor…", flush=True)
        time.sleep(60)


def rename_version(api, version, new_vs):
    """Düzenlenebilir sürümün numarasını değiştirir (ör. incelemeden geri çekilen 1.24 yerine 1.25 gönderilecekse)."""
    vid, old = version["id"], version["attributes"]["versionString"]
    body = {"data": {"type": "appStoreVersions", "id": vid, "attributes": {"versionString": new_vs}}}
    try:
        api.call("PATCH", f"/appStoreVersions/{vid}", body)
    except asc.ApiError as e:
        # Bağlı derleme eski numaraya aitse Apple değişikliği reddedebilir: derleme ayrılır, yeniden denenir
        print(f"  numara değişmedi ({e}); bağlı derleme ayrılıp yeniden deneniyor")
        api.call("PATCH", f"/appStoreVersions/{vid}", {"data": {"type": "appStoreVersions", "id": vid,
                                                               "relationships": {"build": {"data": None}}}})
        api.call("PATCH", f"/appStoreVersions/{vid}", body)
    fresh = api.call("GET", f"/appStoreVersions/{vid}")["data"]
    got = fresh["attributes"]["versionString"]
    if got != new_vs:
        raise SystemExit(f"Sürüm numarası {new_vs} olmadı (Apple'da {got}); gönderilmedi.")
    print(f"✓ Sürüm numarası değişti: {old} → {got}")
    return fresh


def prepare_version(api, app_id, new_vs, act):
    """Gönderilecek (düzenlenebilir) sürümü döndürür; yoksa None.

    act=False (kontrol): yalnızca okur. act=True (surum-ac, gonder): geri çekilen bir gönderim kapanırken sürüm kısa
    süre düzenlenemez, o süre beklenir; YENI_SURUM verildiyse sürüm yoksa açılır, numarası farklıysa değiştirilir."""
    t0 = time.time()
    while True:
        versions = versions_of(api, app_id)
        editable = [v for v in versions if asc.state_of(v["attributes"]) in asc.EDITABLE]
        # Karar bekleyen sürüm her zaman en yenisidir; eski sürümlerin durumu engel sayılmaz
        busy = [v for v in versions[:1] if asc.state_of(v["attributes"]) not in asc.EDITABLE | SETTLED]
        if editable or not busy:
            break
        if not act:
            return None
        b, st = busy[0]["attributes"]["versionString"], asc.state_of(busy[0]["attributes"])
        subs = submissions_of(api, app_id)
        canceling = any(state(s) == "CANCELING" for s in subs)
        if not canceling and any(state(s) in IN_REVIEW for s in subs):
            raise SystemExit(f"{b} incelemede ({st}); önce geri çekilmeli ya da sonucu beklenmeli. Hiçbir şey değişmedi.")
        if not canceling and st in APPROVED:
            raise SystemExit(f"{b} onaylandı, yayın bekliyor ({st}); yeni sürüm ancak yayından sonra açılır.")
        if time.time() - t0 > 900:
            raise SystemExit(f"{b} 15 dakikadır {st}; düzenlenebilir olmadı. Hiçbir şey gönderilmedi.")
        print(f"  {b} {st}; düzenlenebilir olması bekleniyor…", flush=True)
        time.sleep(20)
    if not editable:
        if not (act and new_vs):
            return None
        # Yayındaki sürümden sonra yeni sürüm sayfası açılır (Apple açıklamaları ve görselleri önceki sürümden kopyalar)
        print(f"Düzenlenebilir sürüm yok: {new_vs} açılıyor")
        api.call("POST", "/appStoreVersions", {"data": {
            "type": "appStoreVersions",
            "attributes": {"platform": "IOS", "versionString": new_vs},
            "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
        }})
        return next((v for v in versions_of(api, app_id) if asc.state_of(v["attributes"]) in asc.EDITABLE), None)
    version = editable[0]
    old = version["attributes"]["versionString"]
    if new_vs and old != new_vs:
        if not act:
            print(f"  not: düzenlenebilir sürüm {old}, istenen {new_vs}")
        elif version_key(new_vs) < version_key(old):
            raise SystemExit(f"Açık sürüm {old}, istenen {new_vs}: numara geriye çekilmez; elle kontrol edin.")
        else:
            version = rename_version(api, version, new_vs)
    return version


def main(mode):
    api = asc.Client()
    app = api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]
    new_vs = os.environ.get("YENI_SURUM", "").strip()
    want = os.environ.get("DERLEME", "").strip()
    if mode == "geri-cek":
        # İncelemedeki sürüm "düzenlenebilir" sayılmaz; doğrudan açık gönderimlere bakılır
        waiting = [s for s in submissions_of(api, app["id"]) if state(s) in OPEN]
        if not waiting:
            print("Geri çekilecek açık inceleme gönderimi yok.")
            return
        for s in waiting:
            print(f"Açık gönderim: {s['id']} · {state(s)}")
        if new_vs and want:
            # Yerine gönderilecek derleme hazır değilse sıradaki sürüm boşuna geri çekilmez
            wait_build(api, app["id"], new_vs, want)
            print(f"✓ Yerine gönderilecek derleme hazır: {new_vs} ({want})")
            # Beklerken inceleme sonuçlanmış olabilir: gönderimler yeniden okunur
            waiting = [s for s in submissions_of(api, app["id"]) if state(s) in OPEN]
            if not waiting:
                print("Bu arada inceleme sonuçlanmış; geri çekilecek gönderim kalmadı.")
        for s in waiting:
            r = api.call("PATCH", f"/reviewSubmissions/{s['id']}", {"data": {"type": "reviewSubmissions", "id": s["id"], "attributes": {"canceled": True}}})
            print(f"✓ Geri çekme istendi: {s['id']} · durum {r['data']['attributes'].get('state')}")
        # Geri çekme birkaç dakika sürebilir. Sonraki adım (sürüm numarası, yeni gönderim) kapanmış gönderimle başlasın
        ids, t0 = {s["id"] for s in waiting}, time.time()
        while ids and time.time() - t0 < 900:
            time.sleep(15)
            left = [s for s in submissions_of(api, app["id"]) if s["id"] in ids and state(s) in OPEN + ("CANCELING",)]
            if not left:
                print("✓ Geri çekme tamamlandı")
                return
            print(f"  geri çekme sürüyor ({state(left[0])}), bekleniyor…", flush=True)
        if ids:
            print("! Geri çekme 15 dakikada kapanmadı; sonraki adım durumu yeniden denetler.")
        return
    version = prepare_version(api, app["id"], new_vs, act=mode in ("surum-ac", "gonder"))
    subs = submissions_of(api, app["id"])
    if not version:
        if mode != "kontrol":
            raise SystemExit("Düzenlenebilir sürüm yok.")
        # Sürüm incelemede ya da yayında: gönderimler ve sıradaki sürümün derlemeleri gösterilir
        print("Düzenlenebilir sürüm yok (incelemede ya da yayında).")
        for s in subs[:5]:
            print(f"  inceleme gönderimi {s['id']}: {state(s)} · {s['attributes'].get('submittedDate')}")
        vs = new_vs or asc.marketing_version()
        for x in builds_of(api, app["id"], vs):
            a = x["attributes"]
            print(f"  TestFlight derlemesi {vs} ({a.get('version')}): {a.get('processingState')} · {a.get('uploadedDate')} · süresi dolmuş={a.get('expired')}")
        return
    if mode == "surum-ac":
        print(f"✓ Düzenlenebilir sürüm hazır: {version['attributes']['versionString']}")
        return
    vs = version["attributes"]["versionString"]
    print(f"Sürüm: {vs} ({asc.state_of(version['attributes'])})")
    build = api.call("GET", f"/appStoreVersions/{version['id']}/build")["data"]
    if build:
        b = build["attributes"]
        print(f"Bağlı derleme: {b.get('version')} · {b.get('processingState')} · süresi dolmuş={b.get('expired')}")
    else:
        print("Bağlı derleme yok")
    builds = builds_of(api, app["id"], vs)
    for x in builds:
        a = x["attributes"]
        print(f"  TestFlight derlemesi {vs} ({a.get('version')}): {a.get('processingState')} · {a.get('uploadedDate')} · süresi dolmuş={a.get('expired')}")
    for s in subs[:5]:
        print(f"  inceleme gönderimi {s['id']}: {state(s)} · {s['attributes'].get('submittedDate')}")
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
    if mode != "gonder":
        return
    # Geri çekilen gönderim kapanmadan yenisi açılmaz (en fazla 10 dk beklenir)
    t0 = time.time()
    while any(state(s) == "CANCELING" for s in subs) and time.time() - t0 < 600:
        print("  geri çekilen gönderim kapanıyor, bekleniyor…", flush=True)
        time.sleep(20)
        subs = submissions_of(api, app["id"])
    open_subs = [s for s in subs if state(s) in OPEN]
    if any(state(s) in IN_REVIEW for s in open_subs):
        raise SystemExit("Zaten incelemede; yeni gönderim yapılmadı.")
    if want:
        # DERLEME verildiyse o numaralı derleme Apple'da görünüp işlenene kadar beklenir
        newest = wait_build(api, app["id"], vs, want)
    else:
        # En yeni derleme kullanılır; Apple henüz işliyorsa (PROCESSING) beklenir
        t0 = time.time()
        while builds and builds[0]["attributes"].get("processingState") == "PROCESSING" and time.time() - t0 < 4800:
            print(f"  {builds[0]['attributes'].get('version')} işleniyor, bekleniyor…", flush=True)
            time.sleep(60)
            builds = builds_of(api, app["id"], vs)
        if not builds or builds[0]["attributes"].get("processingState") != "VALID" or builds[0]["attributes"].get("expired"):
            raise SystemExit("En yeni derleme kullanılabilir değil (" + (builds[0]["attributes"].get("processingState") if builds else "yok") + "); gönderilmedi.")
        newest = builds[0]
    if not build or build["id"] != newest["id"]:
        api.call("PATCH", f"/appStoreVersions/{version['id']}/relationships/build", {"data": {"type": "builds", "id": newest["id"]}})
        print(f"✓ Derleme bağlandı: {newest['attributes'].get('version')}" + (f" (önceki {build['attributes'].get('version')})" if build else ""))
    else:
        print(f"= Bağlı derleme zaten en yenisi: {newest['attributes'].get('version')}")
    sub = next((s for s in open_subs if state(s) in ("READY_FOR_REVIEW", "UNRESOLVED_ISSUES")), None)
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
