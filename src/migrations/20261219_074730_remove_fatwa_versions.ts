import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`_fatwas_v_version_sources_locales\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_version_sources\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_version_books_locales\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_version_books\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_locales\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v_rels\`;`)
  await db.run(sql`DROP TABLE \`_fatwas_v\`;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  // Recreates the schema only; deleted version history requires a separate backup.
  await db.run(sql`CREATE TABLE \`_fatwas_v_version_sources\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`url\` text,
  	\`translator\` text,
  	\`_uuid\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_fatwas_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_sources_order_idx\` ON \`_fatwas_v_version_sources\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_sources_parent_id_idx\` ON \`_fatwas_v_version_sources\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_fatwas_v_version_sources_locales\` (
  	\`reference\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_fatwas_v_version_sources\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`_fatwas_v_version_sources_locales_locale_parent_id_unique\` ON \`_fatwas_v_version_sources_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_sources_locales_parent_id_idx\` ON \`_fatwas_v_version_sources_locales\` (\`_parent_id\`);`)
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
  await db.run(sql`CREATE TABLE \`_fatwas_v\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`parent_id\` integer,
  	\`version_number\` numeric,
  	\`version_scholar_id\` integer,
  	\`version_language\` text,
  	\`version_import_key\` text,
  	\`version_original_url\` text,
  	\`version_published_by\` text,
  	\`version_status\` text DEFAULT 'draft' NOT NULL,
  	\`version_published_at\` text,
  	\`version_reviewed_by_id\` integer,
  	\`version_last_reviewed_at\` text,
  	\`version_from_question_id\` integer,
  	\`version_updated_at\` text,
  	\`version_created_at\` text,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`fatwas\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_scholar_id\`) REFERENCES \`scholars\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_reviewed_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_from_question_id\`) REFERENCES \`questions\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`_fatwas_v_parent_idx\` ON \`_fatwas_v\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_number_idx\` ON \`_fatwas_v\` (\`version_number\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_scholar_idx\` ON \`_fatwas_v\` (\`version_scholar_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_import_key_idx\` ON \`_fatwas_v\` (\`version_import_key\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_status_idx\` ON \`_fatwas_v\` (\`version_status\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_published_at_idx\` ON \`_fatwas_v\` (\`version_published_at\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_reviewed_by_idx\` ON \`_fatwas_v\` (\`version_reviewed_by_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_from_question_idx\` ON \`_fatwas_v\` (\`version_from_question_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_updated_at_idx\` ON \`_fatwas_v\` (\`version_updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_created_at_idx\` ON \`_fatwas_v\` (\`version_created_at\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_created_at_idx\` ON \`_fatwas_v\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_updated_at_idx\` ON \`_fatwas_v\` (\`updated_at\`);`)
  await db.run(sql`CREATE TABLE \`_fatwas_v_locales\` (
  	\`version_title\` text NOT NULL,
  	\`version_question\` text NOT NULL,
  	\`version_answer\` text,
  	\`version_translated_by\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_fatwas_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`_fatwas_v_locales_locale_parent_id_unique\` ON \`_fatwas_v_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_locales_parent_id_idx\` ON \`_fatwas_v_locales\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_fatwas_v_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`topics_id\` integer,
  	\`fatwas_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_fatwas_v\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`topics_id\`) REFERENCES \`topics\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`fatwas_id\`) REFERENCES \`fatwas\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_fatwas_v_rels_order_idx\` ON \`_fatwas_v_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_rels_parent_idx\` ON \`_fatwas_v_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_rels_path_idx\` ON \`_fatwas_v_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_rels_topics_id_idx\` ON \`_fatwas_v_rels\` (\`topics_id\`);`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_rels_fatwas_id_idx\` ON \`_fatwas_v_rels\` (\`fatwas_id\`);`)
}
