import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE classes ADD COLUMN cover_id integer REFERENCES media(id) ON DELETE SET NULL`)
  await db.run(sql`CREATE INDEX classes_cover_idx ON classes (cover_id)`)
  await db.run(sql`ALTER TABLE class_series ADD COLUMN cover_id integer REFERENCES media(id) ON DELETE SET NULL`)
  await db.run(sql`CREATE INDEX class_series_cover_idx ON class_series (cover_id)`)
  await db.run(sql`ALTER TABLE recordings ADD COLUMN cover_id integer REFERENCES media(id) ON DELETE SET NULL`)
  await db.run(sql`CREATE INDEX recordings_cover_idx ON recordings (cover_id)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX recordings_cover_idx`)
  await db.run(sql`ALTER TABLE recordings DROP COLUMN cover_id`)
  await db.run(sql`DROP INDEX class_series_cover_idx`)
  await db.run(sql`ALTER TABLE class_series DROP COLUMN cover_id`)
  await db.run(sql`DROP INDEX classes_cover_idx`)
  await db.run(sql`ALTER TABLE classes DROP COLUMN cover_id`)
}
