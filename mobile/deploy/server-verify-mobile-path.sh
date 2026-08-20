# Mobile deploy path check. Run: bash server-verify-mobile-path.sh (or pipe from PC script).
# File must be LF line endings, no UTF-8 BOM (Windows: breaks bash -s on Linux).

echo "=== nginx (sites-enabled): mobile / ilkkun ==="
grep -R -n -E 'mobile|ilkkun' /etc/nginx/sites-enabled/ 2>/dev/null || echo "(no match)"

echo ""
echo "=== index.html (common layouts) ==="
for p in \
  /var/www/ilkkun-web/mobile/index.html \
  /var/www/ilkkun-web/index.html \
  /var/www/ilkkun-mobile/index.html
do
  if [ -f "$p" ]; then
    echo "$p"
    stat -c '  %y %s bytes' "$p" 2>/dev/null || ls -la "$p"
  else
    echo "$p  (missing)"
  fi
done

echo ""
echo "If nginx has: root /var/www/ilkkun-web;  location /mobile/ { try_files ... }"
echo "then zip (index.html + assets/) must extract under: /var/www/ilkkun-web/mobile/"
echo "If nginx aliases /mobile/ to /var/www/ilkkun-mobile/ (repo template), use that path instead."
