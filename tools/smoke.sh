#!/usr/bin/env bash
# اختبار سريع من الأول للآخر. الاستخدام: bash tools/smoke.sh [base_url]
set -u
B="${1:-http://localhost:3000}"
J=$(mktemp -d)
ok() { printf 'ok   %s\n' "$1"; }
bad() { printf 'FAIL %s\n' "$1"; exit 1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(code "$B/")" = 200 ] && ok "landing" || bad "landing"
curl -s -c "$J/s.jar" -X POST --data-urlencode 'name=طالب اختبار' "$B/join" -o "$J/join.html"
grep -q 'code-box' "$J/join.html" && ok "join shows a code" || bad "join"
CODE=$(grep -oE 'CS104-[A-Z0-9]{4}-[A-Z0-9]{4}' "$J/join.html" | head -1)
[ "$(code -b "$J/s.jar" "$B/course")" = 200 ] && ok "course" || bad "course"
curl -s -b "$J/s.jar" -H 'content-type: application/json' \
  -d '{"partId":1,"position":30,"duration":100,"played":30}' "$B/api/progress" | grep -q percent && ok "progress api" || bad "progress api"
[ "$(code -X POST --data-urlencode "code=$CODE" "$B/login")" = 303 ] && ok "login by code" || bad "login by code"
[ "$(code -X POST -d 'code=CS104-ZZZZ-ZZZZ' "$B/login")" = 401 ] && ok "wrong code rejected" || bad "wrong code"
[ "$(code -b "$J/s.jar" "$B/admin/overview")" = 303 ] && ok "admin blocked for students" || bad "admin guard"
[ "$(code -b "$J/s.jar" "$B/nope")" = 404 ] && ok "404" || bad "404"
echo "الكل تمام"
rm -rf "$J"
