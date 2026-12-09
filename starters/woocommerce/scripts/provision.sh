#!/usr/bin/env bash
# Idempotent provisioning (PRD-006 FR-006-01/02). Runs inside the wpcli container:
#   docker compose run --rm wpcli /ecomm/scripts/provision.sh
# Second run changes nothing.
set -euo pipefail
cd /var/www/html
# The CLI image ships wp as a phar: raise PHP memory explicitly (WooCommerce needs more than 128M).
WP_BIN="$(command -v wp)"
wp() { php -d memory_limit=512M "$WP_BIN" "$@"; }

echo "== waiting for WordPress files"
for i in $(seq 1 60); do [ -f wp-config.php ] && break; sleep 2; done
if [ ! -f wp-config.php ]; then
  echo "BŁĄD: brak wp-config.php — kontener wordpress nie wystartował (docker compose ps / logs wordpress)." >&2
  exit 1
fi

if ! wp core is-installed 2>/dev/null; then
  echo "== installing WordPress"
  wp core install --url="$WP_URL" --title="$WP_TITLE" --admin_user="$WP_ADMIN_USER" \
    --admin_password="$WP_ADMIN_PASSWORD" --admin_email="$WP_ADMIN_EMAIL" --skip-email
fi

echo "== language pl_PL"
wp language core is-installed pl_PL || wp language core install pl_PL
[ "$(wp option get WPLANG 2>/dev/null || true)" = "pl_PL" ] || wp site switch-language pl_PL

echo "== permalinks"
[ "$(wp option get permalink_structure)" = "/%postname%/" ] || wp rewrite structure '/%postname%/' --hard

echo "== plugins (config/plugins.json, pinned)"
php -r '$c=json_decode(file_get_contents("/ecomm/config/plugins.json"),true); foreach($c["plugins"] as $p) echo $p["slug"]," ",$p["version"],"\n";' |
while read -r slug version; do
  # Read the header from disk (does not boot WordPress, so it is stable right after a fresh install).
  current="$(php -r '$d = @file_get_contents($argv[1]); if ($d && preg_match("/^[ 	\/*#@]*Version:\s*(\S+)/mi", $d, $m)) echo $m[1];' "wp-content/plugins/$slug/$slug.php" < /dev/null)"
  if [ "$current" != "$version" ]; then
    wp plugin install "$slug" --version="$version" --force < /dev/null
  fi
  wp plugin is-active "$slug" < /dev/null || wp plugin activate "$slug" < /dev/null
done
wp language plugin install woocommerce pl_PL >/dev/null 2>&1 || true

echo "== store settings (config/store.json + config/shipping.json)"
wp eval-file /ecomm/scripts/apply-store-config.php /ecomm/config/store.json /ecomm/config/shipping.json

echo "== done"
