#!/usr/bin/env bash
# Ubuntu/Debian — PostgreSQL PostGIS 설치 (012_errand_dispatch_postgis.sql 선행)
#
# root SSH:
#   bash install-postgis-ubuntu.sh
# 일반 사용자:
#   sudo bash install-postgis-ubuntu.sh

set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash $0"
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo ">>> apt update"
apt-get update -qq

PG_MAJOR=""
if [ -d /etc/postgresql ]; then
  PG_MAJOR="$(ls -1 /etc/postgresql 2>/dev/null | sort -V | tail -1 || true)"
fi
if [ -z "$PG_MAJOR" ] && command -v psql >/dev/null 2>&1; then
  PG_NUM="$(psql -Atqc "show server_version_num;" 2>/dev/null | tr -d '\r\n' || true)"
  if [[ "$PG_NUM" =~ ^[0-9]{2} ]]; then
    PG_MAJOR="${PG_NUM:0:2}"
  fi
fi
if [ -z "$PG_MAJOR" ]; then
  PG_MAJOR="14"
fi

echo ">>> PostgreSQL major: $PG_MAJOR"

# Ubuntu universe 등 기본 저장소 활성화
if command -v add-apt-repository >/dev/null 2>&1; then
  add-apt-repository -y universe 2>/dev/null || true
  apt-get update -qq || true
fi

control_path="/usr/share/postgresql/${PG_MAJOR}/extension/postgis.control"
if [ -f "$control_path" ]; then
  echo "OK: PostGIS already installed ($control_path)"
  exit 0
fi

try_install() {
  local pkgs=("$@")
  echo ">>> apt install -y ${pkgs[*]}"
  if apt-get install -y "${pkgs[@]}"; then
    return 0
  fi
  return 1
}

INSTALLED=0
if try_install "postgresql-${PG_MAJOR}-postgis-3" "postgresql-${PG_MAJOR}-postgis-3-scripts"; then
  INSTALLED=1
elif try_install "postgresql-${PG_MAJOR}-postgis-3"; then
  INSTALLED=1
elif try_install "postgresql-${PG_MAJOR}-postgis" "postgresql-${PG_MAJOR}-postgis-scripts"; then
  INSTALLED=1
elif try_install "postgis" "postgresql-contrib"; then
  INSTALLED=1
else
  echo ">>> searching available postgis packages..."
  apt-cache search postgis 2>/dev/null | grep -i "postgresql-${PG_MAJOR}" | head -10 || true
  CAND="$(apt-cache search postgis 2>/dev/null | grep -iE "postgresql-${PG_MAJOR}-postgis" | awk '{print $1}' | head -1 || true)"
  if [ -n "$CAND" ] && try_install "$CAND"; then
    INSTALLED=1
  fi
fi

if [ ! -f "$control_path" ]; then
  # 일부 배포판은 major 경로가 다름 — postgis.control 검색
  FOUND="$(find /usr/share/postgresql -name postgis.control 2>/dev/null | head -1 || true)"
  if [ -n "$FOUND" ]; then
    echo "OK: PostGIS found at $FOUND"
    exit 0
  fi
  echo "ILKKUN_FAIL postgis.control missing for PG ${PG_MAJOR}"
  echo ""
  echo "수동 설치 (서버에서 root로):"
  echo "  apt update"
  echo "  apt install -y postgresql-${PG_MAJOR}-postgis-3 postgresql-${PG_MAJOR}-postgis-3-scripts"
  echo "  ls /usr/share/postgresql/${PG_MAJOR}/extension/postgis.control"
  exit 2
fi

echo "OK: $control_path"
echo "Next: npm run deploy:db"
