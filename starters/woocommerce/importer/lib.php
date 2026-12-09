<?php
/**
 * Importer library: source readers -> normalized records -> idempotent apply.
 *
 * Normalized record (array):
 *   sku, type (simple|variable|variation), parent_sku?, name, slug?, description, short_description,
 *   regular_price ("12.50"), sale_price, categories: list<list<{name, slug?}>> (paths),
 *   images: list<url>, stock: int|null, in_stock: bool, tax_class, deposit ("1.00"|""), weight,
 *   attributes: list<{name, values: list<string>, variation: bool, visible: bool}>,
 *   variation_attributes: map<attribute name, value>
 */

defined('ABSPATH') || exit;

const ECOMM_IMPORT_HASH = '_ecomm_import_hash';
const ECOMM_SOURCE_URL = '_ecomm_source_url';

/* ============================== helpers ============================== */

function ecomm_import_decimal(string $v, bool $comma): string {
    $v = trim(str_replace(["\u{00a0}", ' ', 'zł', 'PLN'], '', $v));
    if ($v === '') { return ''; }
    if ($comma) { $v = str_replace(['.', ','], ['', '.'], $v); }
    if (!is_numeric($v)) { throw new RuntimeException("niepoprawna liczba „{$v}”"); }
    return number_format((float) $v, 2, '.', '');
}

function ecomm_import_mapping(string $file): array {
    if (!file_exists($file)) { WP_CLI::error("Brak {$file} — skopiuj przykład z backend/importer/product-mapping.example.json"); }
    $m = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
    return array_merge(['delimiter' => ';', 'decimalComma' => true, 'listSeparator' => '|', 'categoryPathSeparator' => '>', 'attributes' => []], $m);
}

/* ============================== CSV reader ============================== */

function ecomm_import_read_csv(string $file, array $map): array {
    if (!is_readable($file)) { WP_CLI::error("Nie mogę czytać {$file}"); }
    $h = fopen($file, 'r');
    $header = fgetcsv($h, 0, $map['delimiter'], '"', '');
    if (!$header) { WP_CLI::error('Pusty plik CSV'); }
    $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', $header[0]); // BOM from Excel
    $header = array_map('trim', $header);
    $cols = $map['columns'] ?? [];
    foreach (['sku', 'name'] as $required) {
        if (empty($cols[$required]) || !in_array($cols[$required], $header, true)) {
            WP_CLI::error("Mapowanie: kolumna dla „{$required}” ({$cols[$required]}) nie istnieje w pliku. Nagłówki: " . implode(', ', $header));
        }
    }
    $sep = $map['listSeparator'];
    $list = fn(string $v) => array_values(array_filter(array_map('trim', explode($sep, $v)), fn($x) => $x !== ''));
    $records = [];
    $line = 1;
    while (($row = fgetcsv($h, 0, $map['delimiter'], '"', '')) !== false) {
        $line++;
        if (count(array_filter($row, fn($c) => trim((string) $c) !== '')) === 0) { continue; }
        $r = array_combine($header, array_pad(array_slice($row, 0, count($header)), count($header), ''));
        $get = fn(string $field) => isset($cols[$field], $r[$cols[$field]]) ? trim((string) $r[$cols[$field]]) : '';
        try {
            $attrs = [];
            $varAttrs = [];
            foreach ($map['attributes'] as $a) {
                $raw = trim((string) ($r[$a['column']] ?? ''));
                if ($raw === '') { continue; }
                $attrs[] = ['name' => $a['name'], 'values' => $list($raw), 'variation' => (bool) ($a['variation'] ?? false), 'visible' => (bool) ($a['visible'] ?? true)];
                if (!empty($a['variation'])) { $varAttrs[$a['name']] = $list($raw)[0]; }
            }
            $stock = $get('stock');
            $records[] = [
                'sku' => $get('sku'),
                'type' => $get('parent_sku') !== '' ? 'variation' : 'simple', // "variable" decided below
                'parent_sku' => $get('parent_sku'),
                'name' => $get('name'),
                'slug' => $get('slug'),
                'description' => $get('description'),
                'short_description' => $get('short_description'),
                'regular_price' => ecomm_import_decimal($get('regular_price'), (bool) $map['decimalComma']),
                'sale_price' => ecomm_import_decimal($get('sale_price'), (bool) $map['decimalComma']),
                'categories' => array_map(
                    fn($path) => array_map(fn($n) => ['name' => trim($n)], explode($map['categoryPathSeparator'], $path)),
                    $list($get('categories'))
                ),
                'images' => $list($get('images')),
                'stock' => $stock === '' ? null : (int) $stock,
                'in_stock' => $stock === '' || (int) $stock > 0,
                'tax_class' => $get('tax_class'),
                'deposit' => ecomm_import_decimal($get('deposit'), (bool) $map['decimalComma']),
                'weight' => $get('weight'),
                'attributes' => $attrs,
                'variation_attributes' => $get('parent_sku') !== '' ? $varAttrs : [],
                '_line' => $line,
            ];
        } catch (RuntimeException $e) {
            WP_CLI::warning("wiersz {$line}: " . $e->getMessage());
        }
    }
    fclose($h);
    $parents = array_flip(array_filter(array_column($records, 'parent_sku')));
    foreach ($records as &$rec) {
        if (isset($parents[$rec['sku']])) { $rec['type'] = 'variable'; }
    }
    return $records;
}

/* ============================== WooCommerce REST reader ============================== */

/** OAuth 1.0a (HMAC-SHA1) query signing - WooCommerce REST requires it over plain http. */
function ecomm_import_oauth_url(string $url, string $key, string $secret): string {
    $parts = wp_parse_url($url);
    parse_str($parts['query'] ?? '', $query);
    $base = "{$parts['scheme']}://{$parts['host']}" . (isset($parts['port']) ? ":{$parts['port']}" : '') . $parts['path'];
    $params = array_merge($query, [
        'oauth_consumer_key' => $key,
        'oauth_nonce' => wp_generate_password(16, false),
        'oauth_signature_method' => 'HMAC-SHA1',
        'oauth_timestamp' => (string) time(),
    ]);
    uksort($params, 'strcmp');
    $enc = fn($v) => str_replace('%7E', '~', rawurlencode((string) $v));
    $pairs = [];
    foreach ($params as $k => $v) { $pairs[] = $enc($k) . '=' . $enc($v); }
    $baseString = 'GET&' . $enc($base) . '&' . $enc(implode('&', $pairs));
    $params['oauth_signature'] = base64_encode(hash_hmac('sha1', $baseString, $secret . '&', true));
    return $base . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
}

function ecomm_import_woo_get(string $site, string $path, array $query, string $key, string $secret): array {
    $url = rtrim($site, '/') . '/wp-json/wc/v3/' . ltrim($path, '/') . '?' . http_build_query($query);
    $args = ['timeout' => 60, 'headers' => ['Accept' => 'application/json']];
    if (str_starts_with($url, 'https://')) {
        $args['headers']['Authorization'] = 'Basic ' . base64_encode("{$key}:{$secret}");
    } else {
        $url = ecomm_import_oauth_url($url, $key, $secret);
    }
    // Local/Docker only: the signature is computed for the shop's own address, the request goes elsewhere.
    $connect = rtrim((string) getenv('CURRENT_WC_CONNECT_URL'), '/');
    if ($connect !== '') { $url = $connect . substr($url, strlen(rtrim($site, '/'))); }
    $res = wp_remote_get($url, $args);
    if (is_wp_error($res)) { WP_CLI::error('Źródło niedostępne: ' . $res->get_error_message()); }
    $code = wp_remote_retrieve_response_code($res);
    $body = json_decode(wp_remote_retrieve_body($res), true);
    if ($code !== 200 || !is_array($body)) {
        WP_CLI::error("Źródło zwróciło {$code} dla /{$path}: " . (is_array($body) ? ($body['message'] ?? '') : 'nie-JSON'));
    }
    return ['body' => $body, 'pages' => (int) (wp_remote_retrieve_header($res, 'x-wp-totalpages') ?: 1)];
}

function ecomm_import_woo_all(string $site, string $path, string $key, string $secret, array $query = []): array {
    $out = [];
    $page = 1;
    do {
        $r = ecomm_import_woo_get($site, $path, array_merge($query, ['per_page' => 100, 'page' => $page]), $key, $secret);
        $out = array_merge($out, $r['body']);
        $page++;
    } while ($page <= $r['pages']);
    return $out;
}

function ecomm_import_read_woo(string $site, string $key, string $secret): array {
    if ($key === '' || $secret === '') { WP_CLI::error('Ustaw CURRENT_WC_KEY i CURRENT_WC_SECRET (klucz REST tylko do odczytu) w backend/.env'); }
    $cats = [];
    foreach (ecomm_import_woo_all($site, 'products/categories', $key, $secret) as $c) { $cats[$c['id']] = $c; }
    $path = function (int $id) use ($cats): array {
        $p = [];
        while ($id && isset($cats[$id])) { array_unshift($p, ['name' => $cats[$id]['name'], 'slug' => $cats[$id]['slug']]); $id = (int) $cats[$id]['parent']; }
        return $p;
    };
    $records = [];
    foreach (ecomm_import_woo_all($site, 'products', $key, $secret, ['status' => 'publish', 'orderby' => 'id', 'order' => 'asc']) as $p) {
        if (!in_array($p['type'], ['simple', 'variable'], true)) { WP_CLI::warning("pomijam {$p['sku']} — typ {$p['type']} nieobsługiwany"); continue; }
        $sku = $p['sku'] !== '' ? $p['sku'] : 'WC-' . $p['id'];
        $deposit = '';
        foreach ($p['meta_data'] ?? [] as $m) { if (($m['key'] ?? '') === '_ecomm_deposit') { $deposit = (string) $m['value']; } }
        $records[] = [
            'sku' => $sku,
            'type' => $p['type'],
            'parent_sku' => '',
            'name' => $p['name'],
            'slug' => $p['slug'],
            'description' => $p['description'],
            'short_description' => $p['short_description'],
            'regular_price' => $p['regular_price'] === '' ? '' : number_format((float) $p['regular_price'], 2, '.', ''),
            'sale_price' => $p['sale_price'] === '' ? '' : number_format((float) $p['sale_price'], 2, '.', ''),
            'categories' => array_map(fn($c) => $path((int) $c['id']), $p['categories']),
            'images' => array_map(fn($i) => $i['src'], $p['images']),
            'stock' => $p['manage_stock'] ? (int) $p['stock_quantity'] : null,
            'in_stock' => $p['stock_status'] !== 'outofstock',
            'tax_class' => $p['tax_class'],
            'deposit' => $deposit,
            'weight' => $p['weight'],
            'attributes' => array_map(fn($a) => ['name' => $a['name'], 'values' => $a['options'], 'variation' => (bool) $a['variation'], 'visible' => (bool) $a['visible']], $p['attributes']),
            'variation_attributes' => [],
        ];
        if ($p['type'] !== 'variable') { continue; }
        foreach (ecomm_import_woo_all($site, "products/{$p['id']}/variations", $key, $secret, ['orderby' => 'id', 'order' => 'asc']) as $v) {
            $va = [];
            foreach ($v['attributes'] as $a) { $va[$a['name']] = $a['option']; }
            $records[] = [
                'sku' => $v['sku'] !== '' ? $v['sku'] : "{$sku}-{$v['id']}",
                'type' => 'variation',
                'parent_sku' => $sku,
                'name' => $p['name'],
                'slug' => '',
                'description' => $v['description'],
                'short_description' => '',
                'regular_price' => $v['regular_price'] === '' ? '' : number_format((float) $v['regular_price'], 2, '.', ''),
                'sale_price' => $v['sale_price'] === '' ? '' : number_format((float) $v['sale_price'], 2, '.', ''),
                'categories' => [],
                'images' => isset($v['image']['src']) ? [$v['image']['src']] : [],
                'stock' => $v['manage_stock'] === true ? (int) $v['stock_quantity'] : null,
                'in_stock' => $v['stock_status'] !== 'outofstock',
                'tax_class' => $v['tax_class'] === 'parent' ? $p['tax_class'] : $v['tax_class'],
                'deposit' => '',
                'weight' => $v['weight'],
                'attributes' => [],
                'variation_attributes' => $va,
            ];
        }
    }
    return $records;
}

/* ============================== apply ============================== */

function ecomm_import_attribute_taxonomy(string $name): string {
    $slug = wc_sanitize_taxonomy_name(sanitize_title($name));
    $slug = substr($slug, 0, 27); // wc limit: 28 chars incl. pa_
    $taxonomy = wc_attribute_taxonomy_name($slug);
    if (!wc_attribute_taxonomy_id_by_name($taxonomy)) {
        $id = wc_create_attribute(['name' => $name, 'slug' => $slug, 'type' => 'select', 'order_by' => 'menu_order']);
        if (is_wp_error($id)) { throw new RuntimeException("atrybut {$name}: " . $id->get_error_message()); }
    }
    if (!taxonomy_exists($taxonomy)) { register_taxonomy($taxonomy, ['product', 'product_variation'], ['hierarchical' => false]); }
    return $taxonomy;
}

function ecomm_import_term(string $taxonomy, string $name, string $slug = '', int $parent = 0): int {
    $slug = $slug !== '' ? $slug : sanitize_title($name);
    $t = get_term_by('slug', $slug, $taxonomy);
    if ($t) { return (int) $t->term_id; }
    $r = wp_insert_term($name, $taxonomy, ['slug' => $slug, 'parent' => $parent]);
    if (is_wp_error($r)) {
        if ($r->get_error_code() === 'term_exists') { return (int) $r->get_error_data(); }
        throw new RuntimeException("{$taxonomy} „{$name}”: " . $r->get_error_message());
    }
    return (int) $r['term_id'];
}

function ecomm_import_categories(array $paths): array {
    $ids = [];
    foreach ($paths as $path) {
        $parent = 0;
        foreach ($path as $node) { $parent = ecomm_import_term('product_cat', $node['name'], $node['slug'] ?? '', $parent); }
        if ($parent) { $ids[] = $parent; }
    }
    return array_values(array_unique($ids));
}

function ecomm_import_image(string $url, int $productId): int {
    $existing = get_posts(['post_type' => 'attachment', 'meta_key' => ECOMM_SOURCE_URL, 'meta_value' => $url, 'fields' => 'ids', 'numberposts' => 1]);
    if ($existing) { return (int) $existing[0]; }
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';
    $id = media_sideload_image($url, $productId, null, 'id');
    if (is_wp_error($id)) { throw new RuntimeException("zdjęcie {$url}: " . $id->get_error_message()); }
    update_post_meta($id, ECOMM_SOURCE_URL, $url);
    return (int) $id;
}

/** Union of variation values per attribute from the children, so the parent offers exactly what exists. */
function ecomm_import_parent_attributes(array $parent, array $children): array {
    $byName = [];
    foreach ($parent['attributes'] as $a) { $byName[$a['name']] = $a; }
    foreach ($children as $c) {
        foreach ($c['variation_attributes'] as $name => $value) {
            $byName[$name] ??= ['name' => $name, 'values' => [], 'variation' => true, 'visible' => true];
            $byName[$name]['variation'] = true;
            if (!in_array($value, $byName[$name]['values'], true)) { $byName[$name]['values'][] = $value; }
        }
    }
    return array_values($byName);
}

function ecomm_import_product_attributes(array $attrs): array {
    $out = [];
    foreach ($attrs as $i => $a) {
        $tax = ecomm_import_attribute_taxonomy($a['name']);
        $termIds = array_map(fn($v) => ecomm_import_term($tax, $v), $a['values']);
        $pa = new WC_Product_Attribute();
        $pa->set_id(wc_attribute_taxonomy_id_by_name($tax));
        $pa->set_name($tax);
        $pa->set_options($termIds);
        $pa->set_position($i);
        $pa->set_visible($a['visible']);
        $pa->set_variation($a['variation']);
        $out[$tax] = $pa;
    }
    return $out;
}

function ecomm_import_fill(WC_Product $p, array $r, bool $isVariation): void {
    if (!$isVariation) {
        $p->set_name($r['name']);
        if ($r['slug'] !== '') { $p->set_slug($r['slug']); }
        $p->set_description($r['description']);
        $p->set_short_description($r['short_description']);
        $p->set_category_ids(ecomm_import_categories($r['categories']));
        $p->set_status('publish');
    } elseif ($r['description'] !== '') {
        $p->set_description($r['description']);
    }
    $p->set_sku($r['sku']);
    if ($r['type'] !== 'variable') {
        $p->set_regular_price($r['regular_price']);
        $p->set_sale_price($r['sale_price']);
    }
    if ($r['stock'] === null) {
        $p->set_manage_stock(false);
        $p->set_stock_status($r['in_stock'] ? 'instock' : 'outofstock');
    } else {
        $p->set_manage_stock(true);
        $p->set_stock_quantity($r['stock']);
    }
    $p->set_tax_class($r['tax_class']);
    if ($r['weight'] !== '') { $p->set_weight($r['weight']); }
    if ($r['deposit'] !== '' && (float) $r['deposit'] > 0) { $p->update_meta_data('_ecomm_deposit', $r['deposit']); } else { $p->delete_meta_data('_ecomm_deposit'); }
}

function ecomm_import_apply(array $records, bool $dry): array {
    $report = ['created' => 0, 'updated' => 0, 'unchanged' => 0, 'errors' => []];
    $bySku = [];
    foreach ($records as $r) {
        if ($r['sku'] === '') { $report['errors'][] = 'rekord bez SKU: ' . $r['name']; continue; }
        if (isset($bySku[$r['sku']])) { $report['errors'][] = "zduplikowane SKU {$r['sku']}"; continue; }
        $bySku[$r['sku']] = $r;
    }
    $children = [];
    foreach ($bySku as $r) { if ($r['type'] === 'variation') { $children[$r['parent_sku']][] = $r; } }
    // parents first, then variations; stable by SKU
    $ordered = array_values($bySku);
    usort($ordered, fn($a, $b) => [($a['type'] === 'variation') ? 1 : 0, $a['sku']] <=> [($b['type'] === 'variation') ? 1 : 0, $b['sku']]);

    foreach ($ordered as $r) {
        try {
            if ($r['type'] === 'variable') { $r['attributes'] = ecomm_import_parent_attributes($r, $children[$r['sku']] ?? []); }
            $fields = $r;
            unset($fields['_line']);
            $hash = hash('sha256', wp_json_encode($fields));
            $id = wc_get_product_id_by_sku($r['sku']);
            $existing = $id ? wc_get_product($id) : null;
            if ($existing && $existing->get_meta(ECOMM_IMPORT_HASH) === $hash) { $report['unchanged']++; continue; }
            if ($dry) { $report[$existing ? 'updated' : 'created']++; continue; }

            if ($r['type'] === 'variation') {
                $parentId = wc_get_product_id_by_sku($r['parent_sku']);
                if (!$parentId) { throw new RuntimeException("brak produktu nadrzędnego {$r['parent_sku']}"); }
                $p = $existing instanceof WC_Product_Variation ? $existing : new WC_Product_Variation();
                $p->set_parent_id($parentId);
                $attrs = [];
                foreach ($r['variation_attributes'] as $name => $value) {
                    $tax = ecomm_import_attribute_taxonomy($name);
                    $attrs[$tax] = get_term_by('id', ecomm_import_term($tax, $value), $tax)->slug;
                }
                $p->set_attributes($attrs);
                ecomm_import_fill($p, $r, true);
            } else {
                $class = $r['type'] === 'variable' ? WC_Product_Variable::class : WC_Product_Simple::class;
                $p = ($existing && get_class($existing) === $class) ? $existing : new $class($existing ? $existing->get_id() : 0);
                ecomm_import_fill($p, $r, false);
                $p->set_attributes(ecomm_import_product_attributes($r['attributes']));
            }
            $p->update_meta_data(ECOMM_IMPORT_HASH, $hash);
            $p->save();
            if ($r['images']) {
                $imageIds = array_map(fn($u) => ecomm_import_image($u, $p->get_id()), $r['images']);
                $p->set_image_id(array_shift($imageIds));
                if ($r['type'] !== 'variation') { $p->set_gallery_image_ids($imageIds); }
                $p->save();
            }
            if ($r['type'] === 'variation') { WC_Product_Variable::sync($p->get_parent_id()); }
            $report[$existing ? 'updated' : 'created']++;
        } catch (Throwable $e) {
            $where = isset($r['_line']) ? "wiersz {$r['_line']}, " : '';
            $report['errors'][] = "{$where}SKU {$r['sku']}: " . $e->getMessage();
        }
    }
    return $report;
}
