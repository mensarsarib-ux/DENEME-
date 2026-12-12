# -*- coding: utf-8 -*-
"""
IndexNow: site yayına girdikten sonra Bing ve Yandex'e değişen adresleri bildirir (Google bu yöntemi kullanmaz;
Google için Search Console'da site haritası gönderilir). Anahtar dosyası public/6ba449b501f50f6cb0b96b5036bce3ac.txt olarak yayınlanır.
Kullanım (yayından sonra): python3 scripts/site/indexnow.py
"""
import json
import os
import re
import urllib.request

KEY = "6ba449b501f50f6cb0b96b5036bce3ac"
HOST = "hesabimmuhasebe.com"

def main():
    # Adresler depodaki site haritasından okunur (canlı site, betiklerin isteklerini bot koruması nedeniyle reddedebilir)
    harita = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "sitemap.xml")
    urls = re.findall(r"<loc>([^<]+)</loc>", open(harita, encoding="utf-8").read())
    body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt", "urlList": urls}).encode("utf-8")
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "hesabim-site/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        print(r.status, len(urls), "adres bildirildi")

if __name__ == "__main__":
    main()
