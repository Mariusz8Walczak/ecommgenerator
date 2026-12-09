<?php
/** Idempotent demo seed: categories, a simple product on sale (Omnibus), a variable product, a product with deposit. */
function ecomm_cat(string $slug, string $name): int {
    $t = get_term_by('slug', $slug, 'product_cat');
    if ($t) { return (int) $t->term_id; }
    $r = wp_insert_term($name, 'product_cat', ['slug' => $slug]);
    return (int) $r['term_id'];
}
function ecomm_by_sku(string $sku): ?WC_Product {
    $id = wc_get_product_id_by_sku($sku);
    return $id ? wc_get_product($id) : null;
}
$stoly = ecomm_cat('stoly', 'Stoły');
$krzesla = ecomm_cat('krzesla', 'Krzesła');
$napoje = ecomm_cat('napoje', 'Napoje');

if (!ecomm_by_sku('DEMO-STOL')) {
    $p = new WC_Product_Simple();
    $p->set_name('Stół Pień okrągły');
    $p->set_slug('stol-pien-okragly');
    $p->set_sku('DEMO-STOL');
    $p->set_regular_price('2490');
    $p->set_category_ids([$stoly]);
    $p->set_short_description('Okrągły stół z litego dębu.');
    $p->set_manage_stock(false);
    $p->save();
    // Price history for Omnibus: 30-day low 2290, then sale 1990.
    $p->set_regular_price('2290'); $p->save();
    $p->set_regular_price('2490'); $p->save();
    $p->set_sale_price('1990'); $p->save();
    WP_CLI::log('product DEMO-STOL');
}

if (!ecomm_by_sku('DEMO-KRZESLO')) {
    $attr = 'pa_drewno';
    if (!taxonomy_exists($attr)) {
        wc_create_attribute(['name' => 'Drewno', 'slug' => 'drewno', 'type' => 'select']);
        register_taxonomy($attr, 'product');
    }
    foreach (['Dąb' => 'dab', 'Orzech' => 'orzech'] as $n => $s) {
        if (!term_exists($s, $attr)) { wp_insert_term($n, $attr, ['slug' => $s]); }
    }
    $a = new WC_Product_Attribute();
    $a->set_id(wc_attribute_taxonomy_id_by_name($attr));
    $a->set_name($attr);
    $a->set_options(['dab', 'orzech']);
    $a->set_visible(true);
    $a->set_variation(true);
    $p = new WC_Product_Variable();
    $p->set_name('Krzesło Łuk');
    $p->set_slug('krzeslo-luk');
    $p->set_sku('DEMO-KRZESLO');
    $p->set_category_ids([$krzesla]);
    $p->set_attributes([$a]);
    $p->save();
    foreach (['dab' => '890', 'orzech' => '990'] as $term => $price) {
        $v = new WC_Product_Variation();
        $v->set_parent_id($p->get_id());
        $v->set_attributes([$attr => $term]);
        $v->set_regular_price($price);
        $v->set_sku('DEMO-KRZESLO-' . strtoupper($term));
        $v->save();
    }
    WC_Product_Variable::sync($p->get_id());
    WP_CLI::log('product DEMO-KRZESLO');
}

if (!ecomm_by_sku('DEMO-SOK')) {
    $p = new WC_Product_Simple();
    $p->set_name('Sok jabłkowy 750 ml');
    $p->set_slug('sok-jablkowy-750');
    $p->set_sku('DEMO-SOK');
    $p->set_regular_price('19');
    $p->set_tax_class('reduced-rate');
    $p->set_category_ids([$napoje]);
    $p->update_meta_data('_ecomm_deposit', '1.00');
    $p->save();
    WP_CLI::log('product DEMO-SOK');
}
if (!wc_get_coupon_id_by_code('witaj10')) {
    $c = new WC_Coupon();
    $c->set_code('WITAJ10');
    $c->set_discount_type('percent');
    $c->set_amount(10);
    $c->save();
    WP_CLI::log('coupon WITAJ10');
}
WP_CLI::success('demo seed done');
