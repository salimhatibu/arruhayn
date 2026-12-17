import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-d1-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE visitor_presence (token TEXT PRIMARY KEY NOT NULL, last_seen INTEGER NOT NULL, beats INTEGER NOT NULL)`)
  await db.run(sql`CREATE INDEX visitor_presence_last_seen_idx ON visitor_presence (last_seen)`)
  await db.run(sql`CREATE TABLE visitor_presence_limits (ip_hash TEXT NOT NULL, window_start INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY (ip_hash, window_start))`)
  await db.run(sql`CREATE INDEX visitor_presence_limits_window_idx ON visitor_presence_limits (window_start)`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE visitor_presence_limits`)
  await db.run(sql`DROP TABLE visitor_presence`)
}
