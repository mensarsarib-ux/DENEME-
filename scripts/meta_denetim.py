#!/usr/bin/env python3
"""
Meta reklam hesabı denetimi için veri toplar (YALNIZCA OKUR; hiçbir ayarı değiştirmez).

  META_REKLAM_HESABI=act_XXXX python3 scripts/meta_denetim.py [gün=7]

Çıktı: kampanyalar, açık setlerin hedefleme ve teklif ayarları, reklam bazında harcama / yükleme / video izlenme
(kanca oranı), ana reklamın haftalık eğilimi, yerleşim ve yaş-cinsiyet kırılımı, özel kitleler.
Erişim: istek graph.facebook.com adresine gider; erişim anahtarı ortamın ağ katmanında eklenir, betikte yoktur.
Yorumlama adımları: .claude/skills/meta-reklam-denetimi/SKILL.md
"""
import json, os, subprocess, sys
from datetime import date, timedelta

G = "https://graph.facebook.com/v21.0/"
A = os.environ.get("META_REKLAM_HESABI", "")
if not A.startswith("act_"):
    sys.exit("META_REKLAM_HESABI=act_... ortam değişkeni gerekli")
GUN = int(sys.argv[1]) if len(sys.argv) > 1 else 7
BUGUN = date.today()
SON = json.dumps({"since": (BUGUN - timedelta(days=GUN - 1)).isoformat(), "until": BUGUN.isoformat()})
SON14 = json.dumps({"since": (BUGUN - timedelta(days=13)).isoformat(), "until": BUGUN.isoformat()})
SON28 = json.dumps({"since": (BUGUN - timedelta(days=27)).isoformat(), "until": BUGUN.isoformat()})

def get(p, **k):
    c = ["curl", "-s", "-g", "-G", G + p]
    for a_, v in k.items():
        c += ["--data-urlencode", f"{a_}={v}"]
    return json.loads(subprocess.run(c, capture_output=True, text=True).stdout)

def g(p,**k):
    try: return get(p,**k)
    except Exception as e: return {'hata':str(e)[:120]}
AKTIF=[x['id'] for x in g(A+"/adsets",fields="id",effective_status='["ACTIVE"]',limit=50).get('data',[])]
print('## kampanyalar')
for c in g(A+"/campaigns",fields="name,objective,status,effective_status,bid_strategy,daily_budget,smart_promotion_type,special_ad_categories,buying_type",limit=50).get('data',[]):
    print(' ',c.get('effective_status'),'|',c['name'][:40],'|',c.get('objective'),'|',c.get('bid_strategy'),'| kampanya bütçesi',c.get('daily_budget'),'|',c.get('smart_promotion_type'))
print('## açık setler')
for s in AKTIF:
    d=g(s,fields="name,optimization_goal,billing_event,bid_strategy,bid_amount,attribution_spec,learning_stage_info,targeting,promoted_object,destination_type,end_time,start_time,is_dynamic_creative,frequency_control_specs,daily_budget")
    t=d.get('targeting',{})
    print(' -',d.get('name'));print('   hedef:',d.get('optimization_goal'),'| teklif:',d.get('bid_strategy'),d.get('bid_amount'),'| atıf:',d.get('attribution_spec'),'| bitiş:',d.get('end_time'))
    print('   öğrenme:',d.get('learning_stage_info'))
    print('   yaş',t.get('age_min'),t.get('age_max'),'cins',t.get('genders'),'ülke',t.get('geo_locations',{}).get('countries'),'| os',t.get('user_os'),'| cihaz',t.get('user_device'),'| otomasyon',t.get('targeting_automation'),'| ilgi',[x.get('name') for f in t.get('flexible_spec',[]) for v in f.values() for x in v][:8],'| özel kitle',[x.get('name') for x in t.get('custom_audiences',[])],'| hariç',[x.get('name') for x in t.get('excluded_custom_audiences',[])],'| yerleşim',t.get('publisher_platforms'),t.get('facebook_positions'),t.get('instagram_positions'))
    print('   tanıtılan:',d.get('promoted_object'))
    for a in g(s+"/ads",fields="name,effective_status,creative{object_type,video_id,asset_feed_spec,call_to_action_type,title,body,degrees_of_freedom_spec}",limit=20).get('data',[]):
        cr=a.get('creative',{});print('   reklam:',a['effective_status'],a['name'][:36],'| tür',cr.get('object_type'),'| video',bool(cr.get('video_id')),'| CTA',cr.get('call_to_action_type'),'| A+ yaratıcı',json.dumps(cr.get('degrees_of_freedom_spec'))[:160])
print(f'## son {GUN} gün, reklam bazında')
F="ad_name,adset_name,spend,impressions,reach,frequency,cpm,ctr,inline_link_click_ctr,cpc,actions,video_play_actions,video_thruplay_watched_actions,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p100_watched_actions,video_avg_time_watched_actions"
def a(r,k,t=None):
    for x in r.get(k,[]) or []:
        if t is None or x.get('action_type')==t: return float(x['value'])
    return 0
for r in sorted(g(A+"/insights",level="ad",time_range=SON,fields=F,limit=100).get('data',[]),key=lambda r:-float(r['spend'])):
    s=float(r['spend'])
    if s<200: continue
    imp=float(r['impressions']);y=a(r,'actions','mobile_app_install');v3=a(r,'actions','video_view');lc=a(r,'actions','link_click')
    print(f"  {r['adset_name'][:30]:30} | {r['ad_name'][:26]:26} | {s:6.0f} TL | göst {imp:7.0f} | sıklık {float(r.get('frequency',0)):.2f} | CPM {float(r.get('cpm',0)):5.1f} | tık % {float(r.get('inline_link_click_ctr',0)):.2f} | yük {y:4.0f} | yük başı {s/y if y else 0:5.1f} | tık→yük % {100*y/lc if lc else 0:4.1f} | kanca (3sn/göst) % {100*v3/imp if imp else 0:4.1f} | %25 {100*a(r,'video_p25_watched_actions')/imp:4.1f} | %100 {100*a(r,'video_p100_watched_actions')/imp:4.1f} | ort. izleme {a(r,'video_avg_time_watched_actions'):.1f}sn")
print('## haftalık eğilim (tüm hesap, son 4 hafta)')
for r in g(A+"/insights",time_increment=7,time_range=SON28,fields="spend,impressions,frequency,cpm,inline_link_click_ctr,actions",limit=20).get('data',[]):
    s=float(r['spend']);y=a(r,'actions','mobile_app_install');print(f"  {r['date_start'][5:]}→{r['date_stop'][5:]} | {s:6.0f} TL | sıklık {float(r.get('frequency',0)):.2f} | CPM {float(r.get('cpm',0)):5.1f} | tık % {float(r.get('inline_link_click_ctr',0)):.2f} | yük {y:4.0f} | yük başı {s/y if y else 0:5.1f}")
for bd,ad in [('publisher_platform,platform_position','yerleşim'),('age,gender','yaş-cinsiyet'),('impression_device','cihaz')]:
    print('## kırılım:',ad,'(son 14 gün, tüm hesap)')
    rows=g(A+"/insights",breakdowns=bd,time_range=SON14,fields="spend,impressions,cpm,inline_link_click_ctr,actions",limit=200).get('data',[])
    tot=sum(float(r['spend']) for r in rows) or 1
    for r in sorted(rows,key=lambda r:-float(r['spend']))[:9]:
        s=float(r['spend']);y=a(r,'actions','mobile_app_install');print(f"  {' / '.join(str(r.get(k)) for k in bd.split(',')):38} | pay %{100*s/tot:4.1f} | {s:6.0f} TL | CPM {float(r.get('cpm',0)):5.1f} | tık % {float(r.get('inline_link_click_ctr',0)):.2f} | yük {y:4.0f} | yük başı {s/y if y else 0:5.1f}")
print('## özel kitleler');
for x in g(A+"/customaudiences",fields="name,subtype,approximate_count_lower_bound,time_updated,operation_status,lookalike_spec",limit=30).get('data',[]):print('  ',x.get('subtype'),'|',x['name'][:50],'| ~',x.get('approximate_count_lower_bound'),'|',(x.get('operation_status') or {}).get('description','')[:40])
