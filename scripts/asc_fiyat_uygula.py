#!/usr/bin/env python3
"""Bölgesel abonelik fiyatları: store/fiyat/plan.json içindeki ülkelerde fiyatı DÜŞÜRÜR.

  python3 scripts/asc_fiyat_uygula.py kontrol  -> yalnızca okur; ülke ülke eski → yeni fiyatı listeler
  python3 scripts/asc_fiyat_uygula.py uygula   -> listelenen fiyatları uygular

Kurallar: planda olmayan ülkeye dokunulmaz (Türkiye ve A bölgesi planda yok). Yalnızca indirim yapılır; yeni fiyat
Apple'ın o ülkedeki geçerli fiyat noktalarından hedefe en yakın olanıdır. Yıllık/aylık oranı 4,5–10 dışındaysa o ülke atlanır."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402

PLAN = json.loads((asc.ROOT / "store" / "fiyat" / "plan.json").read_text(encoding="utf-8"))
SKIP = {"TUR"}
# Onaylı abonelikte fiyat değişikliği bir başlangıç tarihi ister (tarihsiz istek "ilk fiyat" sayılır ve reddedilir)
import datetime as _dt  # noqa: E402
START = os.environ.get("FIYAT_BASLANGIC") or (_dt.datetime.now(_dt.timezone.utc).date() + _dt.timedelta(days=1)).isoformat()


def targets():
    out = {}
    for name, b in PLAN["bolgeler"].items():
        for t in b["ulkeler"].split():
            if t in out:
                raise SystemExit(f"{t} iki bölgede")
            out[t] = (name, b["carpan"])
    return out


def current_prices(api, sub_id):
    """{ülke: (para, fiyat)} — başlangıç tarihi olmayan (geçerli) kayıt."""
    data, inc, nxt = [], {}, f"/subscriptions/{sub_id}/prices?include=territory,subscriptionPricePoint&limit=200"
    while nxt:
        r = api.call("GET", nxt)
        data += r.get("data", [])
        for x in r.get("included", []):
            inc[(x["type"], x["id"])] = x
        nxt = r.get("links", {}).get("next")
    out = {}
    for p in sorted(data, key=lambda x: x["attributes"].get("startDate") or ""):
        t = p["relationships"]["territory"]["data"]["id"]
        pp = inc.get(("subscriptionPricePoints", p["relationships"]["subscriptionPricePoint"]["data"]["id"]), {})
        cur = inc.get(("territories", t), {}).get("attributes", {}).get("currency")
        out[t] = (cur, float(pp.get("attributes", {}).get("customerPrice") or 0))
    return out


def nice(p: float) -> bool:
    """Vitrin fiyatı mı: 29.99, 4.99, 149.9, 599, 3900, 249000 gibi (sıfırlar atılınca son rakam 9)."""
    digits = f"{p:.2f}".replace(".", "").rstrip("0")
    return digits.endswith("9")


def nearest_point(api, sub_id, terr, target, exact):
    """Hedefe en yakın fiyat noktası. Hedef çarpanla hesaplandıysa ±%15 içindeki '9'lu vitrin fiyatı tercih edilir."""
    pts, nxt = [], f"/subscriptions/{sub_id}/pricePoints?filter[territory]={terr}&limit=200"
    while nxt:
        r = api.call("GET", nxt)
        pts += [(x["id"], float(x["attributes"]["customerPrice"])) for x in r.get("data", [])]
        nxt = r.get("links", {}).get("next")
    pts = [x for x in pts if x[1] > 0]
    if not pts:
        return None
    if not exact:
        good = [x for x in pts if nice(x[1]) and abs(x[1] - target) <= 0.15 * target]
        if good:
            return min(good, key=lambda x: abs(x[1] - target))
    return min(pts, key=lambda x: abs(x[1] - target))


def main(mode):
    apply = mode == "uygula"
    api = asc.Client()
    print(f"Mod: {'FİYAT UYGULA' if apply else 'FİYAT KONTROL (yalnızca okur)'} · yeni fiyatların başlangıcı: {START}")
    app = api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]
    subs = {}
    for g in api.all(f"/apps/{app['id']}/subscriptionGroups?limit=50"):
        for s in api.all(f"/subscriptionGroups/{g['id']}/subscriptions?limit=50"):
            subs[s["attributes"]["productId"]] = s["id"]
    y_id, m_id = subs[PLAN["urunler"]["yillik"]], subs[PLAN["urunler"]["aylik"]]
    cur_y, cur_m = current_prices(api, y_id), current_prices(api, m_id)
    tg = targets()
    counts = {"değişecek": 0, "güncel": 0, "atlandı": 0, "uygulandı": 0}
    errors = []
    print("bölge|ülke|para|yıllık eski→yeni|aylık eski→yeni|oran")
    for terr in sorted(tg, key=lambda t: (tg[t][0], t)):
        name, k = tg[terr]
        if terr in SKIP or terr not in cur_y or terr not in cur_m:
            counts["atlandı"] += 1
            print(f"{name}|{terr}|-|atlandı (fiyat kaydı yok)")
            continue
        (cur, oy), (_, om) = cur_y[terr], cur_m[terr]
        ty, tm = PLAN["ozel"].get(terr) or (oy * k, om * k)
        ex = terr in PLAN["ozel"]
        py, pm = nearest_point(api, y_id, terr, ty, ex), nearest_point(api, m_id, terr, tm, ex)
        if not py or not pm:
            counts["atlandı"] += 1
            print(f"{name}|{terr}|{cur}|atlandı (fiyat noktası bulunamadı)")
            continue
        ny, nm = py[1], pm[1]
        ratio = ny / nm
        note = ""
        if ny > oy or nm > om:
            note = "ATLANDI: zam olurdu"
        elif not 4.5 <= ratio <= 10:
            note = "ATLANDI: yıllık/aylık oranı bozuk"
        elif terr in PLAN["ozel"] and (abs(ny - ty) > 0.15 * ty or abs(nm - tm) > 0.15 * tm):
            note = "ATLANDI: hedefe yakın fiyat noktası yok"
        elif ny == oy and nm == om:
            note = "güncel"
        print(f"{name}|{terr}|{cur}|{oy:g}→{ny:g}|{om:g}→{nm:g}|{ratio:.1f} {note}")
        if note.startswith("ATLANDI"):
            counts["atlandı"] += 1
            continue
        if note == "güncel":
            counts["güncel"] += 1
            continue
        counts["değişecek"] += 1
        if not apply:
            continue
        ok = True
        for sub_id, pp, old, new in ((y_id, py, oy, ny), (m_id, pm, om, nm)):
            if new == old:
                continue
            try:
                api.call("POST", "/subscriptionPrices", {"data": {
                    "type": "subscriptionPrices",
                    "attributes": {"preserveCurrentPrice": False, "startDate": START},
                    "relationships": {
                        "subscription": {"data": {"type": "subscriptions", "id": sub_id}},
                        "territory": {"data": {"type": "territories", "id": terr}},
                        "subscriptionPricePoint": {"data": {"type": "subscriptionPricePoints", "id": pp[0]}},
                    },
                }})
            except asc.ApiError as e:
                ok = False
                errors.append(f"{terr}: {e}")
                print(f"      ✗ {e}")
        if ok:
            counts["uygulandı"] += 1
    print("\nÖzet: " + " · ".join(f"{k} {v}" for k, v in counts.items() if apply or k != "uygulandı"))
    if errors:
        print("HATALAR:")
        for e in errors:
            print("  -", e)
        sys.exit(1)


if __name__ == "__main__":
    m = sys.argv[1] if len(sys.argv) > 1 else "kontrol"
    if m not in ("kontrol", "uygula"):
        raise SystemExit("kullanım: asc_fiyat_uygula.py kontrol|uygula")
    main(m)
