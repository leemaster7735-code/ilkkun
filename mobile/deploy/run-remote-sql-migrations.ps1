#requires -Version 5.1
<#
  원격 서버 PostgreSQL — server/migrations/*.sql 적용 (SSH + psql)

  사용:
    cd C:\ilkkun\mobile
    npm run deploy:db
    npm run deploy:db -- -Target root@175.126.82.222 -ErrandOnly

  환경 변수 (원격 /var/www/ilkkun-mobile/.env):
    ILKKUN_DATABASE_URL=postgresql://user:pass@127.0.0.1:5432/ilkkun
#>
param(
  [string]$Target = "",
  [string]$AppRoot = "/var/www/ilkkun-mobile",
  [switch]$ErrandOnly,
  [switch]$AllMigrations,
  [switch]$SkipUpload
)

$ErrorActionPreference = "Stop"
. (Join-Path (Split-Path $PSScriptRoot -Parent) "scripts\ps-console-utf8.ps1")
Initialize-IlkkunConsoleUtf8

$mobileRoot = Split-Path $PSScriptRoot -Parent
$migrationsDir = Join-Path $mobileRoot "server\migrations"

. (Join-Path $mobileRoot "scripts\resolve-deploy-target.ps1")
$Target = Get-IlkkunDeployTarget -ExplicitTarget $Target

function Assert-Exit {
  param([string]$Step)
  if ($LASTEXITCODE -ne 0) {
    Write-Host "FAILED: $Step (exit $LASTEXITCODE)" -ForegroundColor Red
    exit $LASTEXITCODE
  }
}

if (-not (Test-Path $migrationsDir)) {
  Write-Error "Migrations dir not found: $migrationsDir"
}

$files = @(
  Get-ChildItem -LiteralPath $migrationsDir -Filter "*.sql" |
    Sort-Object Name |
    ForEach-Object { $_.FullName }
)

if ($ErrandOnly -or (-not $AllMigrations)) {
  $files = @($files | Where-Object {
    $_ -match '\\01[234]_errand|\\024_errand_jobs_geo|\\025_errand_match|\\026_member_sessions|\\027_recruit_jobs|\\028_search_jobs|\\029_daily_jobs|\\030_alba_jobs|\\031_store_transfer|\\032_closeout|\\033_community|\\034_trade_chat|\\035_ad_inquiries|\\036_messages_v2|\\037_errand_match_read_perf|\\038_fee_charges'
  })
}

if ($files.Count -eq 0) {
  Write-Host "No migration files matched." -ForegroundColor Yellow
  exit 0
}

$remoteMigDir = "/tmp/ilkkun-migrations-$(Get-Date -Format 'yyyyMMddHHmmss')"
ssh $Target "mkdir -p '$remoteMigDir'"
Assert-Exit "ssh mkdir migrations"

if (-not $SkipUpload) {
  Write-Host ">>> scp $($files.Count) migration(s) -> ${Target}:${remoteMigDir}/" -ForegroundColor Cyan
  foreach ($f in $files) {
    Write-Host ("    - {0}" -f (Split-Path -Leaf $f)) -ForegroundColor DarkGray
    scp $f "${Target}:${remoteMigDir}/"
    Assert-Exit ("scp $(Split-Path -Leaf $f)")
  }
}

$bash = @"
set -euo pipefail
APP_ROOT='$AppRoot'
MIG_DIR='$remoteMigDir'
ENV_FILE="`$APP_ROOT/.env"
DB_URL=""
if [ -f "`$ENV_FILE" ]; then
  DB_URL="`$(grep -E '^ILKKUN_DATABASE_URL=' "`$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' || true)"
fi
if [ -z "`$DB_URL" ] && [ -f "`$ENV_FILE" ]; then
  DB_URL="`$(grep -E '^DATABASE_URL=' "`$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '\r' || true)"
fi
if [ -z "`$DB_URL" ]; then
  echo "ILKKUN_FAIL missing ILKKUN_DATABASE_URL in `$ENV_FILE"
  exit 20
fi
if ! command -v psql >/dev/null 2>&1; then
  echo "ILKKUN_FAIL psql not found on server"
  exit 21
fi

align_public_schema_ownership() {
  local label="`$1"
  if [ -z "`$APP_DB_USER" ] || [ -z "`$APP_DB_NAME" ] || ! command -v sudo >/dev/null 2>&1 || ! id postgres >/dev/null 2>&1; then
    echo "WARN: skip schema ownership align (`$label)"
    return 0
  fi
  echo ">>> align public schema ownership (`$label) -> `$APP_DB_USER"
  sudo -u postgres psql -d "`$APP_DB_NAME" -v ON_ERROR_STOP=0 <<EOSQL || echo "WARN: schema ownership fix partial (`$label)"
DO \$\$
DECLARE
  app_user text := '`$APP_DB_USER';
  r record;
BEGIN
  IF app_user IS NULL OR length(trim(app_user)) = 0 THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT c.relkind, c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'S', 'v', 'm')
      AND pg_get_userbyid(c.relowner) IS DISTINCT FROM app_user
  LOOP
    EXECUTE format(
      'ALTER %s public.%I OWNER TO %I',
      CASE r.relkind
        WHEN 'S' THEN 'SEQUENCE'
        WHEN 'v' THEN 'VIEW'
        WHEN 'm' THEN 'MATERIALIZED VIEW'
        ELSE 'TABLE'
      END,
      r.relname,
      app_user
    );
  END LOOP;
END \$\$;
EOSQL
}

# PostGIS preflight (012 migration needs CREATE EXTENSION postgis)
NEEDS_POSTGIS=0
for f in "`$MIG_DIR"/*.sql; do
  [ -f "`$f" ] || continue
  if grep -qiE 'postgis|CREATE EXTENSION.*postgis' "`$f" 2>/dev/null; then
    NEEDS_POSTGIS=1
    break
  fi
done
if [ "`$NEEDS_POSTGIS" -eq 1 ]; then
  PG_MAJOR="`$(psql "`$DB_URL" -Atqc "show server_version_num;" 2>/dev/null | tr -d '\r\n' | cut -c1-2)"
  if [ -z "`$PG_MAJOR" ]; then PG_MAJOR=14; fi
  if [ ! -f "/usr/share/postgresql/`${PG_MAJOR}/extension/postgis.control" ]; then
    echo "ILKKUN_FAIL PostGIS not installed for PostgreSQL `$PG_MAJOR"
    echo "Fix on server:"
    echo "  sudo apt update"
    echo "  sudo apt install -y postgresql-`${PG_MAJOR}-postgis-3 postgresql-`${PG_MAJOR}-postgis-3-scripts"
    echo "Or from PC: cd C:\\ilkkun\\mobile && npm run deploy:postgis"
    exit 22
  fi
fi

APP_DB_USER="`$(psql "`$DB_URL" -Atqc "select current_user;" 2>/dev/null | tr -d '\r\n')"
APP_DB_NAME="`$(psql "`$DB_URL" -Atqc "select current_database();" 2>/dev/null | tr -d '\r\n')"
align_public_schema_ownership "pre-migrate"

echo ">>> DB: `$APP_DB_NAME (user: `$APP_DB_USER)"

run_migration_sql() {
  local f="`$1"
  local base="`$(basename "`$f")"
  local as_postgres=0
  if [ "`$base" = "002_ilkkun_config_app_role.sql" ]; then
    as_postgres=1
  elif grep -qiE 'CREATE[[:space:]]+EXTENSION' "`$f" 2>/dev/null; then
    as_postgres=1
  fi
  if [ "`$as_postgres" -eq 1 ] \
    && command -v sudo >/dev/null 2>&1 \
    && id postgres >/dev/null 2>&1 \
    && [ -n "`$APP_DB_NAME" ]; then
    echo ">>> psql (postgres superuser) -f `$base"
    sudo -u postgres psql -d "`$APP_DB_NAME" -v ON_ERROR_STOP=1 -f "`$f"
  else
    echo ">>> psql -f `$base"
    psql "`$DB_URL" -v ON_ERROR_STOP=1 -f "`$f"
  fi
}

for f in "`$MIG_DIR"/*.sql; do
  [ -f "`$f" ] || continue
  run_migration_sql "`$f"
done
align_public_schema_ownership "post-migrate"
rm -rf "`$MIG_DIR"
echo "OK: migrations applied"
"@

$localSh = Join-Path $env:TEMP ("ilkkun-migrate-{0}.sh" -f ([Guid]::NewGuid().ToString("n")))
$utf8 = [System.Text.UTF8Encoding]::new($false)
$bashNorm = ($bash -replace "`r`n", "`n" -replace "`r", "`n").TrimEnd() + "`n"
try {
  [System.IO.File]::WriteAllText($localSh, $bashNorm, $utf8)
  scp $localSh "${Target}:/tmp/ilkkun-run-migrations.sh"
  Assert-Exit "scp migrate script"
}
finally {
  if (Test-Path $localSh) { Remove-Item $localSh -Force -ErrorAction SilentlyContinue }
}

Write-Host ">>> ssh: apply SQL migrations on remote" -ForegroundColor Cyan
ssh $Target 'chmod +x /tmp/ilkkun-run-migrations.sh && bash /tmp/ilkkun-run-migrations.sh; ec=$?; rm -f /tmp/ilkkun-run-migrations.sh; exit $ec'
Assert-Exit "remote migrations"

Write-Host "`n>>> DEPLOY_DB_OK ($($files.Count) file(s))`n" -ForegroundColor Green
