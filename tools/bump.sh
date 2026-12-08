#!/bin/sh
# 판 번호 올리기: index.html 의 ?v= · mkh-version 과 version.json 을 같은 값(지금 시각)으로 바꾼다. push 전에 한 번.
set -e
cd "$(dirname "$0")/.."
V=$(TZ=Asia/Seoul date +%Y%m%d%H%M)
# 같은 분에 두 번 올리면 번호가 겹쳐 브라우저가 옛 파일을 쓴다(12-09 에 세 번 걸림) — 지금 번호보다 크지 않으면 지금 번호 + 1.
NOW=$(tr -cd '0-9' < version.json)
if [ "$V" -le "${NOW:-0}" ]; then
  V=$((NOW + 1))
fi
sed -i -E "s/\?v=[0-9]+/?v=$V/g; s/(name=\"mkh-version\" content=\")[0-9]+/\1$V/" index.html
printf '{ "v": "%s" }\n' "$V" > version.json
echo "$V"
