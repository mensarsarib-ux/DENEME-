#!/bin/bash
# kullanım: ig.sh stok|gider  -> Hesabım Muhasebe Instagram'ında Reels yayınlar
set -u; N=$1; D=$(dirname "$0")
B=https://graph.facebook.com/v21.0; IG=17841480264599348
R=https://raw.githubusercontent.com/mensarsarib-ux/DENEME-/claude/reklam-videolari/reklam-videolari
case $N in stok) V=hesabim-stok_v12_9x16.mp4;; gider) V=hesabim-gider_v5_9x16.mp4;; *) exit 2;; esac
U=$(curl -sG -m 30 "$B/$IG" --data-urlencode "fields=username" | python3 -c "import json,sys;print(json.load(sys.stdin).get('username',''))")
[ "$U" = hesabimmuhasebe ] || { echo "HESAP DOGRULANAMADI: $U"; exit 1; }
C=$(curl -s -m 120 -X POST "$B/$IG/media" --form-string "media_type=REELS" --form-string "video_url=${VURL:-$R/$V}" --form-string "cover_url=$R/hesabim-${N}_kapak.jpg" --form-string "share_to_feed=true" --form-string "caption=$(cat $D/$N.txt)")
echo "container: $C"; CID=$(echo "$C" | python3 -c "import json,sys;print(json.load(sys.stdin).get('id',''))")
[ -n "$CID" ] || exit 1
for i in $(seq 40); do S=$(curl -sG -m 30 "$B/$CID" --data-urlencode "fields=status_code,status"); echo "$S" | grep -q FINISHED && break; echo "$S" | grep -q ERROR && { echo "$S"; exit 1; }; sleep 10; done
echo "$S" | grep -q FINISHED || { echo "ZAMAN ASIMI $S"; exit 1; }
P=$(curl -s -m 120 -X POST "$B/$IG/media_publish" --form-string "creation_id=$CID"); echo "publish: $P"
M=$(echo "$P" | python3 -c "import json,sys;print(json.load(sys.stdin).get('id',''))"); [ -n "$M" ] && curl -sG -m 30 "$B/$M" --data-urlencode "fields=permalink,username"
