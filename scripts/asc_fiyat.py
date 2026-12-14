#!/usr/bin/env python3
"""Abonelik fiyatlarını App Store Connect'ten OKUR (hiçbir şeyi değiştirmez).
Her abonelik için: ülke ülke geçerli fiyat ve Apple'ın Türkiye fiyatına denk saydığı fiyatlar."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402


def idx(included):
    return {(x["type"], x["id"]): x for x in included or []}


def paged(api, path):
    data, inc, nxt = [], [], path
    while nxt:
        r = api.call("GET", nxt)
        data += r.get("data", [])
        inc += r.get("included", [])
        nxt = r.get("links", {}).get("next")
    return data, idx(inc)


def main():
    api = asc.Client()
    app = api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]
    for g in api.all(f"/apps/{app['id']}/subscriptionGroups?limit=50"):
        print(f"GRUP {g['attributes'].get('referenceName')}")
        for s in api.all(f"/subscriptionGroups/{g['id']}/subscriptions?limit=50"):
            a = s["attributes"]
            print(f"\nABONELIK {a.get('productId')} | {a.get('name')} | {a.get('subscriptionPeriod')} | {a.get('state')}")
            try:
                av = api.call("GET", f"/subscriptions/{s['id']}/subscriptionAvailability")["data"]
                terr = api.all(f"/subscriptionAvailabilities/{av['id']}/availableTerritories?limit=200")
                print(f"  satışta olduğu ülke sayısı: {len(terr)} · yeni ülkelere açık: {av['attributes'].get('availableInNewTerritories')}")
            except asc.ApiError as e:
                print("  availability okunamadı:", e)
            prices, inc = paged(api, f"/subscriptions/{s['id']}/prices?include=territory,subscriptionPricePoint&limit=200")
            tur_pp = None
            rows = []
            for p in prices:
                rel = p["relationships"]
                t = rel["territory"]["data"]["id"]
                ppid = rel["subscriptionPricePoint"]["data"]["id"]
                pp = inc.get(("subscriptionPricePoints", ppid), {}).get("attributes", {})
                cur = inc.get(("territories", t), {}).get("attributes", {}).get("currency")
                rows.append((t, cur, pp.get("customerPrice"), pp.get("proceeds"), p["attributes"].get("startDate"), p["attributes"].get("preserved")))
                if t == "TUR" and not p["attributes"].get("startDate"):
                    tur_pp = ppid
                if t == "TUR" and tur_pp is None:
                    tur_pp = ppid
            print(f"  GECERLI FIYATLAR ({len(rows)}): ulke|para|fiyat|gelir|baslangic|korunan")
            for r in sorted(rows, key=lambda x: (x[0], x[4] or "")):
                print("  P|" + "|".join(str(x) for x in r))
            if tur_pp:
                eq, einc = paged(api, f"/subscriptionPricePoints/{tur_pp}/equalizations?include=territory&limit=200")
                print(f"  APPLE DENKLIKLERI (Turkiye fiyatina gore, {len(eq)}): ulke|para|fiyat|gelir")
                for e in sorted(eq, key=lambda x: x["relationships"]["territory"]["data"]["id"]):
                    t = e["relationships"]["territory"]["data"]["id"]
                    cur = einc.get(("territories", t), {}).get("attributes", {}).get("currency")
                    print(f"  E|{t}|{cur}|{e['attributes'].get('customerPrice')}|{e['attributes'].get('proceeds')}")


if __name__ == "__main__":
    main()
