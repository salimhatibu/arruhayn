import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`fatwas_books\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`link\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`fatwas\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`fatwas_books_order_idx\` ON \`fatwas_books\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`fatwas_books_parent_id_idx\` ON \`fatwas_books\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`fatwas_books_locales\` (
  	\`note\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`fatwas_books\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`fatwas_books_locales_locale_parent_id_unique\` ON \`fatwas_books_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`fatwas_books_locales_parent_id_idx\` ON \`fatwas_books_locales\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_fatwas_v_version_books\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`link\` text NOT NULL,
  	\`_uuid\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_fatwas_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_books_order_idx\` ON \`_fatwas_v_version_books\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_books_parent_id_idx\` ON \`_fatwas_v_version_books\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_fatwas_v_version_books_locales\` (
  	\`note\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_fatwas_v_version_books\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`_fatwas_v_version_books_locales_locale_parent_id_unique\` ON \`_fatwas_v_version_books_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_books_locales_parent_id_idx\` ON \`_fatwas_v_version_books_locales\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`guides_books\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`link\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`guides\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`guides_books_order_idx\` ON \`guides_books\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`guides_books_parent_id_idx\` ON \`guides_books\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`guides_books_locales\` (
  	\`note\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`guides_books\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`guides_books_locales_locale_parent_id_unique\` ON \`guides_books_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`guides_books_locales_parent_id_idx\` ON \`guides_books_locales\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`site_settings_readiness_books\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`link\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`site_settings\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`site_settings_readiness_books_order_idx\` ON \`site_settings_readiness_books\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`site_settings_readiness_books_parent_id_idx\` ON \`site_settings_readiness_books\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`site_settings_readiness_books_locales\` (
  	\`note\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`site_settings_readiness_books\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`site_settings_readiness_books_locales_locale_parent_id_uniqu\` ON \`site_settings_readiness_books_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`site_settings_readiness_books_locales_parent_id_idx\` ON \`site_settings_readiness_books_locales\` (\`_parent_id\`);`)
  await db.run(sql`ALTER TABLE \`fatwas\` ADD \`last_reviewed_at\` text;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v\` ADD \`version_last_reviewed_at\` text;`)
  await db.run(sql`ALTER TABLE \`scholars_locales\` ADD \`honorific\` text;`)
  await db.run(sql`ALTER TABLE \`scholars_locales\` ADD \`qualifications\` text;`)
  await db.run(sql`ALTER TABLE \`questions\` ADD \`tracking_id\` text;`)
  await db.run(sql`ALTER TABLE \`questions\` ADD \`answer_emailed_at\` text;`)
  await db.run(sql`CREATE UNIQUE INDEX \`questions_tracking_id_idx\` ON \`questions\` (\`tracking_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`fatwas_books\`;`)
  await db.run(sql`DROP TABLE \`fatwas_books_locales\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_version_books\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_version_books_locales\`;`)
  await db.run(sql`DROP TABLE \`guides_books\`;`)
  await db.run(sql`DROP TABLE \`guides_books_locales\`;`)
  await db.run(sql`DROP TABLE \`site_settings_readiness_books\`;`)
  await db.run(sql`DROP TABLE \`site_settings_readiness_books_locales\`;`)
  await db.run(sql`DROP INDEX \`questions_tracking_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`questions\` DROP COLUMN \`tracking_id\`;`)
  await db.run(sql`ALTER TABLE \`questions\` DROP COLUMN \`answer_emailed_at\`;`)
  await db.run(sql`ALTER TABLE \`fatwas\` DROP COLUMN \`last_reviewed_at\`;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v\` DROP COLUMN \`version_last_reviewed_at\`;`)
  await db.run(sql`ALTER TABLE \`scholars_locales\` DROP COLUMN \`honorific\`;`)
  await db.run(sql`ALTER TABLE \`scholars_locales\` DROP COLUMN \`qualifications\`;`)
}
