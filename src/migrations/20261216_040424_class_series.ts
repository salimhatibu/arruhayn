import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE class_series (
    id integer PRIMARY KEY NOT NULL,
    updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  )`)
  await db.run(sql`CREATE TABLE class_series_locales (
    title text NOT NULL,
    description text,
    id integer PRIMARY KEY NOT NULL,
    _locale text NOT NULL,
    _parent_id integer NOT NULL REFERENCES class_series(id) ON DELETE CASCADE
  )`)
  await db.run(sql`CREATE INDEX class_series_updated_at_idx ON class_series (updated_at)`)
  await db.run(sql`CREATE INDEX class_series_created_at_idx ON class_series (created_at)`)
  await db.run(sql`CREATE UNIQUE INDEX class_series_locales_locale_parent_id_unique ON class_series_locales (_locale, _parent_id)`)
  await db.run(sql`CREATE INDEX class_series_locales_parent_id_idx ON class_series_locales (_parent_id)`)
  await db.run(sql`ALTER TABLE classes ADD COLUMN series_id integer REFERENCES class_series(id) ON DELETE SET NULL`)
  await db.run(sql`ALTER TABLE classes ADD COLUMN episode_number numeric`)
  await db.run(sql`CREATE INDEX classes_series_idx ON classes (series_id)`)
  await db.run(sql`ALTER TABLE recordings ADD COLUMN series_id integer REFERENCES class_series(id) ON DELETE SET NULL`)
  await db.run(sql`ALTER TABLE recordings ADD COLUMN episode_number numeric`)
  await db.run(sql`CREATE INDEX recordings_series_idx ON recordings (series_id)`)
  await db.run(sql`ALTER TABLE payload_locked_documents_rels ADD COLUMN class_series_id integer REFERENCES class_series(id) ON DELETE CASCADE`)
  await db.run(sql`CREATE INDEX payload_locked_documents_rels_class_series_id_idx ON payload_locked_documents_rels (class_series_id)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX payload_locked_documents_rels_class_series_id_idx`)
  await db.run(sql`ALTER TABLE payload_locked_documents_rels DROP COLUMN class_series_id`)
  await db.run(sql`DROP INDEX recordings_series_idx`)
  await db.run(sql`ALTER TABLE recordings DROP COLUMN series_id`)
  await db.run(sql`ALTER TABLE recordings DROP COLUMN episode_number`)
  await db.run(sql`DROP INDEX classes_series_idx`)
  await db.run(sql`ALTER TABLE classes DROP COLUMN series_id`)
  await db.run(sql`ALTER TABLE classes DROP COLUMN episode_number`)
  await db.run(sql`DROP TABLE class_series_locales`)
  await db.run(sql`DROP TABLE class_series`)
}
