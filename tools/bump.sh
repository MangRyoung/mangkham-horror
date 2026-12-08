#!/bin/sh
# 판 번호 올리기: index.html 의 ?v= · mkh-version 과 version.json 을 같은 값(지금 시각)으로 바꾼다. push 전에 한 번.
set -e
cd "$(dirname "$0")/.."
V=$(TZ=Asia/Seoul date +%Y%m%d%H%M)
sed -i -E "s/\?v=[0-9]+/?v=$V/g; s/(name=\"mkh-version\" content=\")[0-9]+/\1$V/" index.html
printf '{ "v": "%s" }\n' "$V" > version.json
echo "$V"
