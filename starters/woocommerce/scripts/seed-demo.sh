#!/usr/bin/env bash
# Demo catalogue for local development and client contract checks (idempotent by SKU).
#   docker compose run --rm wpcli /ecomm/scripts/seed-demo.sh
set -euo pipefail
cd /var/www/html
# The CLI image ships wp as a phar: raise PHP memory explicitly (WooCommerce needs more than 128M).
WP_BIN="$(command -v wp)"
wp() { php -d memory_limit=512M "$WP_BIN" "$@"; }
wp eval-file /ecomm/scripts/seed-demo.php
