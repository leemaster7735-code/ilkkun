#!/usr/bin/env bash
# Ubuntu: 필수 패키지 일괄 설치 (root 또는 sudo)
#   sudo bash deploy/bootstrap-ubuntu-packages.sh
#
# Node.js 는 이 스크립트 뒤에 NodeSource 로 별도 설치하세요 (버전 고정).

set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "root 권한이 필요합니다: sudo bash $0"
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y \
  nginx \
  postgresql \
  postgresql-contrib \
  openjdk-17-jre-headless \
  curl \
  ca-certificates \
  gnupg \
  build-essential \
  certbot \
  python3-certbot-nginx

echo ""
echo "[완료] PostgreSQL / Nginx / Java17 / Certbot 설치됨."
echo "다음: Node 20 LTS —"
echo "  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -"
echo "  apt-get install -y nodejs"
