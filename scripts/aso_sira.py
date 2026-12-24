#!/usr/bin/env python3
"""
App Store arama sıralaması ölçümü (yalnızca okur).

Türkiye mağazasında (iPhone) verilen arama terimleri için ilk sonuçlarda uygulamamızın ve rakibin sırasını yazar.
Kaynak: apps.apple.com arama sayfası (gerçek mağaza araması; ilk ~12 sonuç görünür).

  python3 scripts/aso_sira.py                 -> varsayılan terim listesi
  python3 scripts/aso_sira.py "borç defteri"  -> yalnızca verilen terimler
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request

BIZ = "6826814944"
RAKIP = "880944538"  # DEFTER
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
TERIMLER = [
    "muhasebe", "veresiye", "veresiye defteri", "borç defteri", "alacak defteri", "kasa defteri", "hesap defteri",
    "cari hesap", "cari takip", "cari", "defter", "borç takip", "alacak takip", "stok takip", "gider takip",
    "gelir gider", "ön muhasebe", "muhasebe programı", "müşteri takip", "borç alacak", "tahsilat", "esnaf",
    "işletme defteri", "tedarikçi", "borç hatırlatma", "nakit akışı", "stok", "kasa",
]


def ara(terim: str) -> list[str]:
    url = "https://apps.apple.com/tr/iphone/search?" + urllib.parse.urlencode({"term": terim, "l": "tr"})
    html = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30).read().decode("utf-8", "ignore")
    ids: list[str] = []
    for m in re.finditer(r'/app/[^"/]*/?id(\d{6,})', html):
        if m.group(1) not in ids:
            ids.append(m.group(1))
    return ids


def main() -> None:
    terimler = sys.argv[1:] or TERIMLER
    sonuc = {}
    print(f"{'terim':22}{'biz':>5}{'rakip':>7}{'liste':>7}")
    for t in terimler:
        try:
            ids = ara(t)
        except Exception as e:  # ağ hatası: terim atlanır
            print(f"{t:22} HATA {str(e)[:50]}")
            time.sleep(6)
            continue
        biz = ids.index(BIZ) + 1 if BIZ in ids else None
        rakip = ids.index(RAKIP) + 1 if RAKIP in ids else None
        sonuc[t] = {"biz": biz, "rakip": rakip, "liste": len(ids)}
        print(f"{t:22}{str(biz or '-'):>5}{str(rakip or '-'):>7}{len(ids):>7}")
        time.sleep(3)
    print(json.dumps(sonuc, ensure_ascii=False))


if __name__ == "__main__":
    main()
