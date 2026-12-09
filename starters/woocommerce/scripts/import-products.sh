#!/usr/bin/env bash
# Import produktów (idempotentny po SKU). Uruchamiaj w kontenerze wpcli:
#   MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh csv /ecomm/data/produkty.csv [--dry-run]
#   MSYS_NO_PATHCONV=1 docker compose run --rm wpcli /ecomm/scripts/import-products.sh woo https://obecny-sklep.pl [--dry-run]
# Pliki CSV kładź w backend/data/ (katalog poza repo - dane klienta nie trafiają do gita).
set -euo pipefail
cd /var/www/html
WP_BIN="$(command -v wp)"
# WP-CLI treats --flags after eval-file as its own; pass them as plain words.
args=()
for a in "$@"; do args+=("${a#--}"); done
php -d memory_limit=1024M "$WP_BIN" eval-file /ecomm/importer/import.php "${args[@]}"
