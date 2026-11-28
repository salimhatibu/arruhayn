import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

// Readiness programme: members, their module submissions (with facilitator scores), and settings.

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`readiness_members\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`display_name\` text NOT NULL,
  	\`full_name\` text,
  	\`email\` text NOT NULL,
  	\`gender\` text,
  	\`date_of_birth\` text,
  	\`country\` text,
  	\`city\` text,
  	\`status\` text DEFAULT 'started' NOT NULL,
  	\`retake_after\` text,
  	\`decided_by_id\` integer,
  	\`decided_at\` text,
  	\`summary\` text,
  	\`flags\` text,
  	\`facilitator_note\` text,
  	\`consents\` text,
  	\`bank_version\` text,
  	\`password_hash\` text,
  	\`session_version\` numeric DEFAULT 0,
  	\`failed_logins\` numeric DEFAULT 0,
  	\`locked_until\` text,
  	\`reset_token_hash\` text,
  	\`reset_expires\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`decided_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`readiness_members_email_idx\` ON \`readiness_members\` (\`email\`);`)
  await db.run(sql`CREATE INDEX \`readiness_members_gender_idx\` ON \`readiness_members\` (\`gender\`);`)
  await db.run(sql`CREATE INDEX \`readiness_members_status_idx\` ON \`readiness_members\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`readiness_members_decided_by_idx\` ON \`readiness_members\` (\`decided_by_id\`);`)
  await db.run(sql`CREATE INDEX \`readiness_members_reset_token_hash_idx\` ON \`readiness_members\` (\`reset_token_hash\`);`)
  await db.run(sql`CREATE INDEX \`readiness_members_updated_at_idx\` ON \`readiness_members\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`readiness_members_created_at_idx\` ON \`readiness_members\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`readiness_submissions_reviews\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`item_id\` text,
  	\`question\` text,
  	\`answer\` text,
  	\`score\` text,
  	\`note\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`readiness_submissions\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`readiness_submissions_reviews_order_idx\` ON \`readiness_submissions_reviews\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_reviews_parent_id_idx\` ON \`readiness_submissions_reviews\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`readiness_submissions\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`member_id\` integer NOT NULL,
  	\`module\` text NOT NULL,
  	\`gender\` text,
  	\`status\` text DEFAULT 'draft' NOT NULL,
  	\`attempt\` numeric DEFAULT 1,
  	\`submitted_at\` text,
  	\`acknowledged_at\` text,
  	\`reviewed_by_id\` integer,
  	\`reviewed_at\` text,
  	\`flags\` text,
  	\`feedback\` text,
  	\`answers_text\` text,
  	\`answers\` text,
  	\`reanswers\` text,
  	\`history\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`member_id\`) REFERENCES \`readiness_members\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`reviewed_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`readiness_submissions_member_idx\` ON \`readiness_submissions\` (\`member_id\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_module_idx\` ON \`readiness_submissions\` (\`module\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_gender_idx\` ON \`readiness_submissions\` (\`gender\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_status_idx\` ON \`readiness_submissions\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_submitted_at_idx\` ON \`readiness_submissions\` (\`submitted_at\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_reviewed_by_idx\` ON \`readiness_submissions\` (\`reviewed_by_id\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_updated_at_idx\` ON \`readiness_submissions\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`readiness_submissions_created_at_idx\` ON \`readiness_submissions\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`readiness_settings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`signed_off_version\` text,
  	\`signed_off_by_id\` integer,
  	\`signed_off_at\` text,
  	\`open\` integer DEFAULT false,
  	\`view_r610\` text,
  	\`view_r712\` text,
  	\`view_r1002\` text DEFAULT 'required',
  	\`methodology\` text,
  	\`pass_overall\` numeric DEFAULT 85,
  	\`pass_dimension\` numeric DEFAULT 60,
  	\`pass_knowledge\` numeric DEFAULT 80,
  	\`retake_days\` numeric DEFAULT 30,
  	\`weights_aq\` numeric DEFAULT 20,
  	\`weights_fq\` numeric DEFAULT 15,
  	\`weights_ws\` numeric DEFAULT 10,
  	\`weights_sk\` numeric DEFAULT 10,
  	\`weights_cc\` numeric DEFAULT 15,
  	\`weights_re\` numeric DEFAULT 10,
  	\`weights_fa\` numeric DEFAULT 8,
  	\`weights_pf\` numeric DEFAULT 7,
  	\`weights_pr\` numeric DEFAULT 5,
  	\`terms_version\` text DEFAULT '1',
  	\`updated_at\` text,
  	\`created_at\` text,
  	FOREIGN KEY (\`signed_off_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`readiness_settings_signed_off_by_idx\` ON \`readiness_settings\` (\`signed_off_by_id\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`readiness_members_id\` integer REFERENCES readiness_members(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`readiness_submissions_id\` integer REFERENCES readiness_submissions(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_readiness_members_id_idx\` ON \`payload_locked_documents_rels\` (\`readiness_members_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_readiness_submissions_id_idx\` ON \`payload_locked_documents_rels\` (\`readiness_submissions_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`readiness_members\`;`)
  await db.run(sql`DROP TABLE \`readiness_submissions_reviews\`;`)
  await db.run(sql`DROP TABLE \`readiness_submissions\`;`)
  await db.run(sql`DROP TABLE \`readiness_settings\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`fatwas_id\` integer,
  	\`topics_id\` integer,
  	\`scholars_id\` integer,
  	\`questions_id\` integer,
  	\`newsletters_id\` integer,
  	\`news_id\` integer,
  	\`guides_id\` integer,
  	\`glossary_id\` integer,
  	\`classes_id\` integer,
  	\`recordings_id\` integer,
  	\`events_id\` integer,
  	\`hijri_months_id\` integer,
  	\`subscribers_id\` integer,
  	\`media_id\` integer,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`fatwas_id\`) REFERENCES \`fatwas\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`topics_id\`) REFERENCES \`topics\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`scholars_id\`) REFERENCES \`scholars\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`questions_id\`) REFERENCES \`questions\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`newsletters_id\`) REFERENCES \`newsletters\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`news_id\`) REFERENCES \`news\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`guides_id\`) REFERENCES \`guides\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`glossary_id\`) REFERENCES \`glossary\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`classes_id\`) REFERENCES \`classes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`recordings_id\`) REFERENCES \`recordings\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`hijri_months_id\`) REFERENCES \`hijri_months\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`subscribers_id\`) REFERENCES \`subscribers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "fatwas_id", "topics_id", "scholars_id", "questions_id", "newsletters_id", "news_id", "guides_id", "glossary_id", "classes_id", "recordings_id", "events_id", "hijri_months_id", "subscribers_id", "media_id", "users_id") SELECT "id", "order", "parent_id", "path", "fatwas_id", "topics_id", "scholars_id", "questions_id", "newsletters_id", "news_id", "guides_id", "glossary_id", "classes_id", "recordings_id", "events_id", "hijri_months_id", "subscribers_id", "media_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_fatwas_id_idx\` ON \`payload_locked_documents_rels\` (\`fatwas_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_topics_id_idx\` ON \`payload_locked_documents_rels\` (\`topics_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_scholars_id_idx\` ON \`payload_locked_documents_rels\` (\`scholars_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_questions_id_idx\` ON \`payload_locked_documents_rels\` (\`questions_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_newsletters_id_idx\` ON \`payload_locked_documents_rels\` (\`newsletters_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_news_id_idx\` ON \`payload_locked_documents_rels\` (\`news_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_guides_id_idx\` ON \`payload_locked_documents_rels\` (\`guides_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_glossary_id_idx\` ON \`payload_locked_documents_rels\` (\`glossary_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_classes_id_idx\` ON \`payload_locked_documents_rels\` (\`classes_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_recordings_id_idx\` ON \`payload_locked_documents_rels\` (\`recordings_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_hijri_months_id_idx\` ON \`payload_locked_documents_rels\` (\`hijri_months_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_subscribers_id_idx\` ON \`payload_locked_documents_rels\` (\`subscribers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
}
