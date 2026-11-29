import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`match_profiles_referrals\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`name\` text,
  	\`relationship\` text,
  	\`years_known\` numeric,
  	\`phone\` text,
  	\`email\` text,
  	\`country\` text,
  	\`masjid_link\` integer,
  	\`close_relative\` integer,
  	\`agreed\` integer,
  	\`outcome\` text DEFAULT 'pending',
  	\`note\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`match_profiles\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`match_profiles_referrals_order_idx\` ON \`match_profiles_referrals\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`match_profiles_referrals_parent_id_idx\` ON \`match_profiles_referrals\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`match_profiles\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`member_id\` integer NOT NULL,
  	\`gender\` text,
  	\`country\` text,
  	\`city\` text,
  	\`status\` text DEFAULT 'draft' NOT NULL,
  	\`pool_since\` text,
  	\`cooldown_until\` text,
  	\`submitted_at\` text,
  	\`verification_id_status\` text DEFAULT 'none',
  	\`verification_id_doc_type\` text,
  	\`verification_id_country\` text,
  	\`verification_id_birth_year\` numeric,
  	\`verification_id_note\` text,
  	\`verification_id_checked_at\` text,
  	\`verification_id_checked_by_id\` integer,
  	\`verification_masjid_outcome\` text DEFAULT 'pending',
  	\`verification_guardian_outcome\` text DEFAULT 'pending',
  	\`verification_masjid_note\` text,
  	\`verification_guardian_note\` text,
  	\`verification_concerns_resolved\` integer,
  	\`verification_id_key\` text,
  	\`verification_id_uploaded_at\` text,
  	\`guardian_name\` text,
  	\`guardian_relationship\` text,
  	\`guardian_route\` text,
  	\`guardian_phone\` text,
  	\`guardian_email\` text,
  	\`guardian_country\` text,
  	\`guardian_agreed\` integer,
  	\`masjid_contact_name\` text,
  	\`masjid_contact_role\` text,
  	\`masjid_contact_phone\` text,
  	\`answers_text\` text,
  	\`flags\` text,
  	\`facilitator_note\` text,
  	\`answers\` text,
  	\`consents\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`member_id\`) REFERENCES \`readiness_members\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`verification_id_checked_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`match_profiles_member_idx\` ON \`match_profiles\` (\`member_id\`);`)
  await db.run(sql`CREATE INDEX \`match_profiles_gender_idx\` ON \`match_profiles\` (\`gender\`);`)
  await db.run(sql`CREATE INDEX \`match_profiles_status_idx\` ON \`match_profiles\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`match_profiles_verification_verification_id_checked_by_idx\` ON \`match_profiles\` (\`verification_id_checked_by_id\`);`)
  await db.run(sql`CREATE INDEX \`match_profiles_updated_at_idx\` ON \`match_profiles\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`match_profiles_created_at_idx\` ON \`match_profiles\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`match_suggestions\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`woman_id\` integer NOT NULL,
  	\`man_id\` integer NOT NULL,
  	\`score\` numeric,
  	\`status\` text DEFAULT 'proposed' NOT NULL,
  	\`removal_reason\` text,
  	\`woman_decision\` text DEFAULT 'pending',
  	\`man_decision\` text DEFAULT 'pending',
  	\`released_at\` text,
  	\`expires_at\` text,
  	\`details\` text,
  	\`woman_alignments\` text,
  	\`man_alignments\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`woman_id\`) REFERENCES \`match_profiles\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`man_id\`) REFERENCES \`match_profiles\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`match_suggestions_woman_idx\` ON \`match_suggestions\` (\`woman_id\`);`)
  await db.run(sql`CREATE INDEX \`match_suggestions_man_idx\` ON \`match_suggestions\` (\`man_id\`);`)
  await db.run(sql`CREATE INDEX \`match_suggestions_status_idx\` ON \`match_suggestions\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`match_suggestions_updated_at_idx\` ON \`match_suggestions\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`match_suggestions_created_at_idx\` ON \`match_suggestions\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`matches_agenda\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`meeting\` text DEFAULT '1',
  	\`text\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`matches\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`matches_agenda_order_idx\` ON \`matches_agenda\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`matches_agenda_parent_id_idx\` ON \`matches_agenda\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`matches_meetings\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`date\` text,
  	\`place\` text,
  	\`notes\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`matches\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`matches_meetings_order_idx\` ON \`matches_meetings\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`matches_meetings_parent_id_idx\` ON \`matches_meetings\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`matches\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`woman_id\` integer NOT NULL,
  	\`man_id\` integer NOT NULL,
  	\`suggestion_id\` integer,
  	\`status\` text DEFAULT 'review' NOT NULL,
  	\`wali_decision\` text DEFAULT 'pending',
  	\`started_at\` text,
  	\`ended_at\` text,
  	\`outcome_note\` text,
  	\`wali_token\` text,
  	\`rep_token\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`woman_id\`) REFERENCES \`match_profiles\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`man_id\`) REFERENCES \`match_profiles\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`suggestion_id\`) REFERENCES \`match_suggestions\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`matches_woman_idx\` ON \`matches\` (\`woman_id\`);`)
  await db.run(sql`CREATE INDEX \`matches_man_idx\` ON \`matches\` (\`man_id\`);`)
  await db.run(sql`CREATE INDEX \`matches_suggestion_idx\` ON \`matches\` (\`suggestion_id\`);`)
  await db.run(sql`CREATE INDEX \`matches_status_idx\` ON \`matches\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`matches_updated_at_idx\` ON \`matches\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`matches_created_at_idx\` ON \`matches\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`match_messages\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`match_id\` integer NOT NULL,
  	\`role\` text DEFAULT 'facilitator',
  	\`author\` text,
  	\`body\` text NOT NULL,
  	\`reported\` integer,
  	\`hidden\` integer,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`match_id\`) REFERENCES \`matches\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`match_messages_match_idx\` ON \`match_messages\` (\`match_id\`);`)
  await db.run(sql`CREATE INDEX \`match_messages_updated_at_idx\` ON \`match_messages\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`match_messages_created_at_idx\` ON \`match_messages\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`match_reports\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`status\` text DEFAULT 'open',
  	\`from\` text,
  	\`profile_id\` integer,
  	\`match_id\` integer,
  	\`message_id\` integer,
  	\`for_woman\` integer,
  	\`body\` text,
  	\`note\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`profile_id\`) REFERENCES \`match_profiles\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`match_id\`) REFERENCES \`matches\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`message_id\`) REFERENCES \`match_messages\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`match_reports_status_idx\` ON \`match_reports\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`match_reports_profile_idx\` ON \`match_reports\` (\`profile_id\`);`)
  await db.run(sql`CREATE INDEX \`match_reports_match_idx\` ON \`match_reports\` (\`match_id\`);`)
  await db.run(sql`CREATE INDEX \`match_reports_message_idx\` ON \`match_reports\` (\`message_id\`);`)
  await db.run(sql`CREATE INDEX \`match_reports_updated_at_idx\` ON \`match_reports\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`match_reports_created_at_idx\` ON \`match_reports\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`matchmaking_settings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`signed_off_version\` text,
  	\`signed_off_by_id\` integer,
  	\`signed_off_at\` text,
  	\`open\` integer DEFAULT false,
  	\`married_men_admitted\` integer DEFAULT true,
  	\`terms_version\` text DEFAULT '1',
  	\`threshold\` numeric DEFAULT 0.6,
  	\`max_suggestions\` numeric DEFAULT 5,
  	\`expiry_days\` numeric DEFAULT 7,
  	\`cooldown_days\` numeric DEFAULT 14,
  	\`weights_deen\` numeric DEFAULT 30,
  	\`weights_character\` numeric DEFAULT 20,
  	\`weights_life\` numeric DEFAULT 25,
  	\`weights_money\` numeric DEFAULT 10,
  	\`weights_family\` numeric DEFAULT 10,
  	\`weights_personal\` numeric DEFAULT 5,
  	\`rates\` text DEFAULT 'KES=0.0077
  GBP=1.27
  EUR=1.08
  SAR=0.27
  AED=0.27
  NGN=0.00065
  TZS=0.00038
  UGX=0.00027',
  	\`last_run_at\` text,
  	\`last_run_summary\` text,
  	\`updated_at\` text,
  	\`created_at\` text,
  	FOREIGN KEY (\`signed_off_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`matchmaking_settings_signed_off_by_idx\` ON \`matchmaking_settings\` (\`signed_off_by_id\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`match_profiles_id\` integer REFERENCES match_profiles(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`match_suggestions_id\` integer REFERENCES match_suggestions(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`matches_id\` integer REFERENCES matches(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`match_messages_id\` integer REFERENCES match_messages(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`match_reports_id\` integer REFERENCES match_reports(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_match_profiles_id_idx\` ON \`payload_locked_documents_rels\` (\`match_profiles_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_match_suggestions_id_idx\` ON \`payload_locked_documents_rels\` (\`match_suggestions_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_matches_id_idx\` ON \`payload_locked_documents_rels\` (\`matches_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_match_messages_id_idx\` ON \`payload_locked_documents_rels\` (\`match_messages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_match_reports_id_idx\` ON \`payload_locked_documents_rels\` (\`match_reports_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`match_profiles_referrals\`;`)
  await db.run(sql`DROP TABLE \`match_profiles\`;`)
  await db.run(sql`DROP TABLE \`match_suggestions\`;`)
  await db.run(sql`DROP TABLE \`matches_agenda\`;`)
  await db.run(sql`DROP TABLE \`matches_meetings\`;`)
  await db.run(sql`DROP TABLE \`matches\`;`)
  await db.run(sql`DROP TABLE \`match_messages\`;`)
  await db.run(sql`DROP TABLE \`match_reports\`;`)
  await db.run(sql`DROP TABLE \`matchmaking_settings\`;`)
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
  	\`readiness_members_id\` integer,
  	\`readiness_submissions_id\` integer,
  	\`class_joins_id\` integer,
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
  	FOREIGN KEY (\`readiness_members_id\`) REFERENCES \`readiness_members\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`readiness_submissions_id\`) REFERENCES \`readiness_submissions\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`class_joins_id\`) REFERENCES \`class_joins\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "fatwas_id", "topics_id", "scholars_id", "questions_id", "newsletters_id", "news_id", "guides_id", "glossary_id", "classes_id", "recordings_id", "events_id", "hijri_months_id", "subscribers_id", "readiness_members_id", "readiness_submissions_id", "class_joins_id", "media_id", "users_id") SELECT "id", "order", "parent_id", "path", "fatwas_id", "topics_id", "scholars_id", "questions_id", "newsletters_id", "news_id", "guides_id", "glossary_id", "classes_id", "recordings_id", "events_id", "hijri_months_id", "subscribers_id", "readiness_members_id", "readiness_submissions_id", "class_joins_id", "media_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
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
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_readiness_members_id_idx\` ON \`payload_locked_documents_rels\` (\`readiness_members_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_readiness_submissions_id_idx\` ON \`payload_locked_documents_rels\` (\`readiness_submissions_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_class_joins_id_idx\` ON \`payload_locked_documents_rels\` (\`class_joins_id\`);`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
}
