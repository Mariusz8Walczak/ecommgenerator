import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261209155409 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "ecomm_price_snapshot" ("id" text not null, "variant_id" text not null, "currency_code" text not null, "amount" integer not null, "recorded_at" timestamptz not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "ecomm_price_snapshot_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_ecomm_price_snapshot_deleted_at" ON "ecomm_price_snapshot" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_ecomm_price_snapshot_variant_id_currency_code_recorded_at" ON "ecomm_price_snapshot" ("variant_id", "currency_code", "recorded_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "ecomm_price_snapshot" cascade;`);
  }

}
