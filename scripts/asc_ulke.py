#!/usr/bin/env python3
"""Uygulamanın satışta olduğu ülkeler (App Store Connect).

Kullanım:
  python3 scripts/asc_ulke.py kontrol   -> yalnızca okur: hedef ülkelerin durumu, aboneliklerin o ülkelerde satışı ve fiyatı
  python3 scripts/asc_ulke.py ac        -> hedef ülkeleri uygulama ve abonelikler için satışa açar (başka ülkeye dokunmaz)

Hedef ülkeler ULKELER ortam değişkeninden (ISO 3 harf, virgülle), yoksa Körfez: SAU,ARE,KWT,QAT,BHR,OMN.
Yalnızca açar; hiçbir ülkeyi kapatmaz.
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402

HEDEF = [x.strip().upper() for x in os.environ.get("ULKELER", "SAU,ARE,KWT,QAT,BHR,OMN").split(",") if x.strip()]
# Açılmaması gereken ülkeler (yasal/altyapı nedenleri): ne olursa olsun açılmaz
YASAK = {"CHN", "RUS", "TKM", "IDN"}


def territory_availabilities(api, app_id):
    av = api.call("GET", f"/apps/{app_id}/appAvailabilityV2")["data"]
    rows, nxt = [], f"https://api.appstoreconnect.apple.com/v2/appAvailabilities/{av['id']}/territoryAvailabilities?include=territory&limit=200"
    while nxt:
        r = api.call("GET", nxt)
        rows += r.get("data", [])
        nxt = r.get("links", {}).get("next")
    out = {}
    for x in rows:
        t = x["relationships"]["territory"]["data"]["id"]
        out[t] = x
    return av, out


def subscriptions(api, app_id):
    subs = []
    for g in api.all(f"/apps/{app_id}/subscriptionGroups?limit=50"):
        for s in api.all(f"/subscriptionGroups/{g['id']}/subscriptions?limit=50"):
            subs.append(s)
    return subs


def sub_state(api, s):
    """Aboneliğin satışta olduğu ülkeler ve fiyatı olan ülkeler"""
    try:
        av = api.call("GET", f"/subscriptions/{s['id']}/subscriptionAvailability")["data"]
        terr = {t["id"] for t in api.all(f"/subscriptionAvailabilities/{av['id']}/availableTerritories?limit=200")}
        new_ok = av["attributes"].get("availableInNewTerritories")
    except asc.ApiError:
        av, terr, new_ok = None, set(), None
    priced = set()
    nxt = f"/subscriptions/{s['id']}/prices?include=territory&limit=200"
    while nxt:
        r = api.call("GET", nxt)
        for p in r.get("data", []):
            priced.add(p["relationships"]["territory"]["data"]["id"])
        nxt = r.get("links", {}).get("next")
    return av, terr, new_ok, priced


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "kontrol"
    if mode not in ("kontrol", "ac"):
        sys.exit("mod: kontrol | ac")
    bad = [t for t in HEDEF if t in YASAK]
    if bad:
        sys.exit(f"Bu ülkeler açılmamalı: {bad}")
    api = asc.Client()
    app = api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]
    av, terrs = territory_availabilities(api, app["id"])
    acik = sorted(t for t, x in terrs.items() if x["attributes"].get("available"))
    print(f"Uygulama şu an {len(acik)} ülkede açık: {', '.join(acik)}")
    print(f"Yeni ülkelere otomatik açılma: {av['attributes'].get('availableInNewTerritories')}")
    print("\nHEDEF ÜLKELER (uygulama):")
    for t in HEDEF:
        x = terrs.get(t)
        if not x:
            print(f"  {t}: kayıt yok")
            continue
        a = x["attributes"]
        print(f"  {t}: açık={a.get('available')} çıkış={a.get('releaseDate')} ön-sipariş={a.get('preOrderEnabled')} içerik={a.get('contentStatuses')}")

    subs = subscriptions(api, app["id"])
    print("\nABONELİKLER:")
    states = {}
    for s in subs:
        sa, sterr, new_ok, priced = sub_state(api, s)
        states[s["id"]] = (sa, sterr, new_ok)
        pid = s["attributes"].get("productId")
        print(f"  {pid} ({s['attributes'].get('state')}): {len(sterr)} ülkede satışta, yeni ülkelere açık={new_ok}")
        for t in HEDEF:
            print(f"    {t}: satışta={'evet' if t in sterr else 'HAYIR'} fiyat={'var' if t in priced else 'YOK'}")

    if mode == "kontrol":
        print("\nKontrol bitti, hiçbir şey değiştirilmedi.")
        return

    print("\nAÇILIYOR:")
    hata = 0
    for t in HEDEF:
        x = terrs.get(t)
        if not x:
            print(f"  {t}: kayıt yok, atlandı")
            hata += 1
            continue
        if x["attributes"].get("available"):
            print(f"  {t}: zaten açık")
            continue
        try:
            api.call("PATCH", f"/territoryAvailabilities/{x['id']}", {
                "data": {"type": "territoryAvailabilities", "id": x["id"], "attributes": {"available": True, "releaseDate": None}}})
            print(f"  {t}: uygulama açıldı ✓")
        except asc.ApiError as e:
            print(f"  {t}: AÇILAMADI: {e}")
            hata += 1

    for s in subs:
        sa, sterr, new_ok = states[s["id"]]
        pid = s["attributes"].get("productId")
        eksik = [t for t in HEDEF if t not in sterr]
        if not eksik:
            print(f"  {pid}: hedef ülkelerde zaten satışta")
            continue
        yeni = sorted(sterr | set(eksik))
        try:
            api.call("POST", "/subscriptionAvailabilities", {"data": {
                "type": "subscriptionAvailabilities",
                "attributes": {"availableInNewTerritories": bool(new_ok)},
                "relationships": {
                    "subscription": {"data": {"type": "subscriptions", "id": s["id"]}},
                    "availableTerritories": {"data": [{"type": "territories", "id": t} for t in yeni]},
                }}})
            print(f"  {pid}: aboneliğe eklendi {eksik} ✓")
        except asc.ApiError as e:
            print(f"  {pid}: abonelik açılamadı: {e}")
            hata += 1

    # Son durum
    _, terrs2 = territory_availabilities(api, app["id"])
    print("\nSON DURUM:")
    for t in HEDEF:
        x = terrs2.get(t)
        print(f"  {t}: açık={x['attributes'].get('available') if x else None}")
    for s in subs:
        _, sterr, _, priced = sub_state(api, s)
        print(f"  {s['attributes'].get('productId')}: " + ", ".join(f"{t}={'satışta' if t in sterr else 'HAYIR'}/{'fiyat' if t in priced else 'FİYATSIZ'}" for t in HEDEF))
    if hata:
        sys.exit(f"{hata} hata")


if __name__ == "__main__":
    main()
