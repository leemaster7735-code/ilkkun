#!/bin/sh
# openssl 만 있으면 됨 (Node 없을 때). deploy/ 또는 /tmp 에 복사 후 실행.
#   sh deploy/print-ilkkun-config-url.sh
set -e
pw=$(openssl rand -hex 16)
host="${PGHOST:-127.0.0.1}"
port="${PGPORT:-5432}"
db="${PGDATABASE:-ilkkun}"
user="${PGUSER:-ilkkun_config}"
printf '%s\n' "--- 아래를 순서대로 실행하세요 ---"
printf '%s\n' ""
printf '%s\n' "# 1) DB 비밀번호 설정:"
printf '%s\n' "sudo -u postgres psql -d ${db} -c \"ALTER ROLE ${user} WITH PASSWORD '${pw}';\""
printf '%s\n' ""
printf '%s\n' "# 2) /var/www/ilkkun-api/.env:"
printf '%s\n' "ILKKUN_DATABASE_URL=postgresql://${user}:${pw}@${host}:${port}/${db}"
printf '%s\n' ""
printf '%s\n' "# 3) 재시작:"
printf '%s\n' "sudo systemctl restart ilkkun-node"
printf '%s\n' ""
printf '%s\n' "# 연결 테스트 (선택):"
printf '%s\n' "PGPASSWORD='${pw}' psql -h ${host} -p ${port} -U ${user} -d ${db} -c \"SELECT current_user;\""
