#!/usr/bin/env python3
"""python3 check.py out/<locale>.json  -> karakter sınırlarını ve kuralları denetler."""
import sys, json, re
LIM={"name":30,"subtitle":30,"keywords":100,"promo":170,"description":4000,"whats_new":4000}
ok=True
for f in sys.argv[1:]:
    d=json.load(open(f,encoding="utf-8")); print("==",f, d.get("locale"))
    for k,m in LIM.items():
        v=d.get(k)
        if not isinstance(v,str) or not v.strip(): print(f"  EKSİK: {k}"); ok=False; continue
        n=len(v); flag="" if n<=m else "  <<< AŞIYOR"
        if n>m: ok=False
        print(f"  {k:12s} {n:5d}/{m}{flag}")
    kw=d.get("keywords","")
    if " ," in kw or ", " in kw or kw.startswith(",") or kw.endswith(","): print("  UYARI: anahtar kelimelerde virgül çevresinde boşluk ya da baş/son virgül"); ok=False
    words=[w for w in kw.split(",") if w]
    dup=[w for w in set(words) if words.count(w)>1]
    if dup: print("  UYARI: tekrar eden anahtar kelime:",dup); ok=False
    vis=re.findall(r"[\w']+",(d.get("name","")+" "+d.get("subtitle","")).lower())
    rep=[w for w in words if w.lower() in vis]
    if rep: print("  UYARI: ad/alt başlıkta zaten geçen kelime anahtar kelimelerde:",rep); ok=False
    if "Hesabım" not in d.get("name",""): print("  UYARI: adda 'Hesabım' yok"); ok=False
    sc=d.get("screenshots",[])
    if len(sc)!=10: print(f"  UYARI: ekran başlığı sayısı {len(sc)} (10 olmalı)"); ok=False
    for i,s in enumerate(sc,1):
        t=(s.get("plain","")+" "+s.get("accent","")).strip()
        if len(t)>38: print(f"  UYARI: {i}. başlık uzun ({len(t)}): {t}")
    for k,m in (("iap_monthly_name",30),("iap_yearly_name",30),("iap_monthly_desc",45),("iap_yearly_desc",45),("iap_group_name",30)):
        v=d.get(k,"")
        if not v: print(f"  EKSİK: {k}"); ok=False
        elif len(v)>m: print(f"  AŞIYOR: {k} {len(v)}/{m}"); ok=False
print("SONUÇ:", "TAMAM" if ok else "DÜZELTİLECEK ŞEYLER VAR")
