#!/usr/bin/env python3
"""App Store Connect "Analitik" verileri (Analytics Reports API).

  python3 scripts/asc_analitik.py durum  -> rapor isteklerini, raporları ve hazır günleri listeler (yalnızca okur)
  python3 scripts/asc_analitik.py indir  -> rapor isteği yoksa açar (geçmiş için ONE_TIME_SNAPSHOT, sonrası için ONGOING),
                                            hazır raporları analitik/ klasörüne indirir ve özet.json çıkarır

Rapor isteği açmak uygulamayı ya da mağaza sayfasını değiştirmez. Apple raporları ilk istekte 1–2 gün içinde hazırlar;
hazır değilse betik bunu yazar ve çıkar. İndirilen dosyalar yalnızca Codemagic çıktısıdır, depoya yazılmaz."""
import csv
import gzip
import io
import json
import os
import re
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import asc_metadata as asc  # noqa: E402

OUT = Path(os.environ.get("ANALITIK_DIR", "analitik"))
# Ayrıntılı (Detailed) raporlar çok büyük olabilir; varsayılan olarak yalnızca "Standard" raporlar indirilir
ALL_REPORTS = os.environ.get("TUM_RAPORLAR", "") == "1"
MAX_INSTANCES = int(os.environ.get("EN_FAZLA_GUN", "120"))


def app_id(api) -> str:
    return api.call("GET", f"/apps?filter[bundleId]={asc.BUNDLE_ID}")["data"][0]["id"]


def report_requests(api, app):
    return api.all(f"/apps/{app}/analyticsReportRequests?limit=200")


def ensure_requests(api, app):
    reqs = report_requests(api, app)
    active = {r["attributes"].get("accessType") for r in reqs if not r["attributes"].get("stoppedDueToInactivity")}
    for kind in ("ONE_TIME_SNAPSHOT", "ONGOING"):
        if kind in active:
            continue
        try:
            api.call("POST", "/analyticsReportRequests", {"data": {
                "type": "analyticsReportRequests",
                "attributes": {"accessType": kind},
                "relationships": {"app": {"data": {"type": "apps", "id": app}}},
            }})
            print(f"✓ {kind} rapor isteği açıldı (Apple ilk raporları 1–2 gün içinde hazırlar)")
        except asc.ApiError as e:
            print(f"! {kind} rapor isteği açılamadı: {e}")
    return report_requests(api, app)


def reports_of(api, req_id):
    return api.all(f"/analyticsReportRequests/{req_id}/reports?limit=200")


def instances_of(api, report_id):
    items = []
    for gran in ("DAILY", "WEEKLY", "MONTHLY"):
        items += api.all(f"/analyticsReports/{report_id}/instances?filter[granularity]={gran}&limit=200")
    return items


def segments_of(api, instance_id):
    return api.all(f"/analyticsReportInstances/{instance_id}/segments?limit=200")


def fetch_segment(url: str) -> list:
    """Segment adresi Apple'ın imzalı geçici adresidir: yetki başlığı eklenmeden indirilir (gzip'li sekmeyle ayrılmış metin)."""
    with urllib.request.urlopen(urllib.request.Request(url), timeout=120) as r:
        raw = r.read()
    try:
        raw = gzip.decompress(raw)
    except OSError:
        pass
    text = raw.decode("utf-8", "replace")
    return list(csv.DictReader(io.StringIO(text), delimiter="\t"))


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def num(v):
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return None


def summarize(name: str, rows: list) -> dict:
    """Her rapor için: tarih aralığı, gün gün sayısal sütun toplamları ve kategorik sütunlara göre toplamlar."""
    if not rows:
        return {"satir": 0}
    cols = list(rows[0].keys())
    date_col = next((c for c in cols if c.lower() == "date"), None)
    numeric = [c for c in cols if c != date_col and sum(1 for r in rows[:200] if num(r.get(c)) is not None) > len(rows[:200]) * 0.8
               and not re.search(r"identifier|id$", c, re.I)]
    categorical = [c for c in cols if c not in numeric and c != date_col and not re.search(r"identifier|app name", c, re.I)]
    per_day = defaultdict(lambda: defaultdict(float))
    totals = defaultdict(float)
    by_cat = {c: defaultdict(lambda: defaultdict(float)) for c in categorical}
    for r in rows:
        d = r.get(date_col, "") if date_col else ""
        for c in numeric:
            v = num(r.get(c))
            if v is None:
                continue
            per_day[d][c] += v
            totals[c] += v
            for k in categorical:
                by_cat[k][r.get(k, "")][c] += v
    out = {
        "satir": len(rows),
        "tarih": [min(per_day), max(per_day)] if date_col and per_day else None,
        "sayisal": numeric,
        "toplam": {k: round(v, 2) for k, v in totals.items()},
        "gunluk": {d: {k: round(v, 2) for k, v in vals.items()} for d, vals in sorted(per_day.items())},
        "kirilim": {},
    }
    for k, groups in by_cat.items():
        if 1 < len(groups) <= 300:
            ranked = sorted(groups.items(), key=lambda kv: -sum(kv[1].values()))[:40]
            out["kirilim"][k] = {g: {c: round(v, 2) for c, v in vals.items()} for g, vals in ranked}
    return out


def main(mode: str):
    api = asc.Client()
    app = app_id(api)
    reqs = ensure_requests(api, app) if mode == "indir" else report_requests(api, app)
    if not reqs:
        print("Rapor isteği yok. 'indir' ile açılır; Apple raporları 1–2 gün içinde hazırlar.")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    collected = defaultdict(list)   # rapor adı -> satırlar
    seen = defaultdict(set)         # yinelenen satırları ayıklamak için
    status = []
    for req in reqs:
        a = req["attributes"]
        print(f"\nİstek {req['id']} · {a.get('accessType')} · durdu={a.get('stoppedDueToInactivity')}")
        for rep in reports_of(api, req["id"]):
            name = rep["attributes"].get("name", "?")
            cat = rep["attributes"].get("category", "?")
            insts = instances_of(api, rep["id"])
            dates = sorted(i["attributes"].get("processingDate", "") for i in insts)
            status.append({"istek": a.get("accessType"), "rapor": name, "kategori": cat, "hazir": len(insts),
                           "ilk": dates[0] if dates else None, "son": dates[-1] if dates else None})
            print(f"  [{cat}] {name}: {len(insts)} hazır rapor" + (f" ({dates[0]} … {dates[-1]})" if dates else ""))
            if mode != "indir" or not insts:
                continue
            if not ALL_REPORTS and "standard" not in name.lower():
                continue
            insts = sorted(insts, key=lambda i: i["attributes"].get("processingDate", ""))[-MAX_INSTANCES:]
            for inst in insts:
                for seg in segments_of(api, inst["id"]):
                    url = seg["attributes"].get("url")
                    if not url:
                        continue
                    try:
                        rows = fetch_segment(url)
                    except Exception as e:  # tek segment hatası tüm indirmeyi durdurmasın
                        print(f"    ! segment indirilemedi: {e}")
                        continue
                    for r in rows:
                        key = tuple(sorted(r.items()))
                        if key in seen[name]:
                            continue
                        seen[name].add(key)
                        collected[name].append(r)
    (OUT / "durum.json").write_text(json.dumps(status, ensure_ascii=False, indent=1))
    if mode != "indir":
        return
    summary = {}
    for name, rows in collected.items():
        path = OUT / f"{slug(name)}.csv"
        with path.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        summary[name] = summarize(name, rows)
        print(f"✓ {name}: {len(rows)} satır → {path}")
    (OUT / "ozet.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1))
    if not collected:
        print("\nHenüz indirilecek hazır rapor yok. Apple ilk raporları 1–2 gün içinde hazırlar; o zaman tekrar çalıştırın.")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "durum"
    if mode not in ("durum", "indir"):
        raise SystemExit("Kullanım: asc_analitik.py durum|indir")
    main(mode)
