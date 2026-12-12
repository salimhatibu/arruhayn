import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`fatwas\` ADD \`language\` text;`)
  await db.run(sql`ALTER TABLE \`fatwas\` ADD \`import_key\` text;`)
  await db.run(sql`CREATE UNIQUE INDEX \`fatwas_import_key_idx\` ON \`fatwas\` (\`import_key\`);`)
  await db.run(sql`ALTER TABLE \`_fatwas_v\` ADD \`version_language\` text;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v\` ADD \`version_import_key\` text;`)
  await db.run(sql`CREATE INDEX \`_fatwas_v_version_version_import_key_idx\` ON \`_fatwas_v\` (\`version_import_key\`);`)
  await db.run(sql`ALTER TABLE \`topics\` ADD \`parent_id\` integer REFERENCES topics(id);`)
  await db.run(sql`CREATE INDEX \`topics_parent_idx\` ON \`topics\` (\`parent_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_topics\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`slug\` text NOT NULL,
  	\`order\` numeric DEFAULT 100,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`INSERT INTO \`__new_topics\`("id", "slug", "order", "updated_at", "created_at") SELECT "id", "slug", "order", "updated_at", "created_at" FROM \`topics\`;`)
  await db.run(sql`DROP TABLE \`topics\`;`)
  await db.run(sql`ALTER TABLE \`__new_topics\` RENAME TO \`topics\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE UNIQUE INDEX \`topics_slug_idx\` ON \`topics\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`topics_updated_at_idx\` ON \`topics\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`topics_created_at_idx\` ON \`topics\` (\`created_at\`);`)
  await db.run(sql`DROP INDEX \`fatwas_import_key_idx\`;`)
  await db.run(sql`ALTER TABLE \`fatwas\` DROP COLUMN \`language\`;`)
  await db.run(sql`ALTER TABLE \`fatwas\` DROP COLUMN \`import_key\`;`)
  await db.run(sql`DROP INDEX \`_fatwas_v_version_version_import_key_idx\`;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v\` DROP COLUMN \`version_language\`;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v\` DROP COLUMN \`version_import_key\`;`)
}
