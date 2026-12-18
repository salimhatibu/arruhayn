import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`fatwas_sources\` ADD \`translator\` text;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v_version_sources\` ADD \`translator\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`fatwas_sources\` DROP COLUMN \`translator\`;`)
  await db.run(sql`ALTER TABLE \`_fatwas_v_version_sources\` DROP COLUMN \`translator\`;`)
}
